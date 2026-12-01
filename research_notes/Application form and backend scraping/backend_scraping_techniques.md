# Server-Side Techniques for Job Detail and Application Form Extraction

Scope: a FastAPI backend that receives either a page URL or a DOM payload from the browser extension that has already detected a job page. It fetches and parses the page in stages, extracts job fields and application form fields, handles multi-stage application flows, and stores results.

Research date context: the current date is 2026-12-01. Sources were checked with one search pass plus targeted fetches. Items marked **Design proposal** are recommendations, not sourced facts. Items marked **Gap** could not be verified in this pass.

---

## 1. When is a server-side HTTP fetch enough?

### Takeaway
A plain server-side fetch is sufficient for public ATS boards that expose JSON APIs (Greenhouse, Lever, Ashby) and for pages whose job data is in server-rendered HTML or JSON-LD. Client-rendered SPAs, iframes, login walls, and multi-step application UIs need the browser-supplied DOM or a headless renderer. Workday-style portals were not verified in this pass.

### Cited Findings
- Greenhouse public read endpoints need no auth: `GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs` lists published jobs; `GET .../jobs/{job_id}` returns one job. The list endpoint accepts `content=true` to include `content`, `departments`, and `offices`. Only the application POST requires Basic Auth. Greenhouse docs say "Requests may be rate limited for security and traffic reasons" and say nothing about caching. The developer page moved to `docs.greenhouse.io/job-board.html` (301 from `developers.greenhouse.io`). — [Greenhouse Job Board docs](https://docs.greenhouse.io/job-board.html)
- Greenhouse single-job response includes `id`, `title`, `location`, `content`, `absolute_url`, `internal_job_id`, `company_name`, `first_published`, `application_deadline`; an optional `questions` parameter adds application form fields. — [Greenhouse Job Board docs](https://docs.greenhouse.io/job-board.html)
- Lever public postings: `GET https://api.lever.co/v0/postings/{site}` lists published postings; `GET .../{site}/{POSTING-ID}` returns one posting; `mode=json` forces JSON. EU accounts use `https://api.eu.lever.co/v0/postings/`. The docs say POST application submissions require an API key; they do not state auth for GET. Application POSTs are limited to 2 per second (HTTP 429 on excess). — [Lever postings-api repo](https://github.com/lever/postings-api)
- Lever third-party guides claim Data API limits of 10 req/s with bursts to 20. This is not from Lever's own docs and is unverified. — [100hires Lever API guide](https://100hires.com/lever-api.html) (third-party)
- Ashby public job board: `GET https://api.ashbyhq.com/posting-api/job-board/{JOB_BOARD_NAME}`, with optional `includeCompensation=true`. Single JSON body with a `jobs[]` array; no pagination mentioned. Per-job fields include `title`, `location`, `secondaryLocations`, `department`, `team`, `employmentType` (FullTime, PartTime, Intern, Contract, Temporary), `workplaceType` (OnSite, Remote, Hybrid), `isRemote`, `descriptionHtml`, `descriptionPlain`, `publishedAt`, `address.postalAddress`, `jobUrl`, `applyUrl`, `isListed`. — [Ashby public job posting API](https://developers.ashbyhq.com/docs/public-job-posting-api)
- The Ashby page does not state whether auth is required, does not list a per-job `id`, and does not state rate limits. — same source
- Google's guidance says structured data must appear on the same page as the job description readable in the browser; "all information in the markup must be visible on the job page." — [Google JobPosting docs](https://developers.google.com/search/docs/appearance/structured-data/job-posting)

### Inferences
- Greenhouse, Lever, and Ashby can each be handled by a board-token/site-slug adapter that calls a JSON endpoint, so no HTML parsing is needed for those hosts. The slug can usually be derived from the job URL (for example `boards.greenhouse.io/{token}/jobs/{id}`, `jobs.lever.co/{site}/{id}`, `jobs.ashbyhq.com/{name}/{id}`). Derivation patterns were not verified against the docs in this pass.
- Because the list endpoints return many jobs, the adapter should filter by job id from the URL rather than storing the whole board.

### Gaps
- Client-rendered SPA behavior, iframe-hosted application forms, login walls, and Workday-specific access were not researched in this pass. Treat as unknown until verified.
- Whether Greenhouse, Lever, and Ashby GET endpoints have any published rate limits beyond the generic statement above.
- Whether Ashby exposes a stable per-job id usable for lookup (the docs fetched do not list one).

---

## 2. Parsing approach: priority order and failure modes

### Takeaway
A defensible order is: (1) ATS JSON API when the host is a known ATS, (2) JSON-LD `JobPosting` from the page, (3) semantic HTML with headings and labelled sections, (4) a browser-supplied DOM payload or a text-only fallback. Each tier has known failure modes below.

### Cited Findings
- Google's required `JobPosting` properties are `datePosted`, `description`, `hiringOrganization`, `jobLocation`, and `title`. Recommended: `applicantLocationRequirements`, `baseSalary`, `directApply`, `employmentType`, `identifier`, `jobLocationType`, `validThrough`. Beta: `educationRequirements`, `experienceRequirements`, `experienceInPlaceOfEducation`. — [Google JobPosting docs](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Google says the `description` must be HTML, must be a complete job representation, must not equal `title`, and is recognized with `<p>`, `<ul>`, `<li>`; header and character tags are ignored (harmless). — same source
- Google advises placing markup on the most detailed leaf page for the job, not on a listing page. — [Google JobPosting docs](https://developers.google.com/search/docs/data-types/job-posting)
- `extruct` (version 0.18.0, released Nov 8, 2024, Python 3.8+) extracts Microdata, JSON-LD, Microformats (mf2py), Open Graph, RDFa (experimental), and Dublin Core. The PyPI page does not state an active-maintenance policy; last release was about two years before this research date. — [extruct on PyPI](https://pypi.org/project/extruct/)
- Lever posting fields include `id`, `text`, `categories` (location, commitment, team, department, allLocations), `descriptionPlain`, `description` (HTML), `lists` (named sections such as requirements), `additional`, `applyUrl`, `hostedUrl`, `workplaceType`, `salaryRange`. — [Lever postings-api repo](https://github.com/lever/postings-api)

### Inferences
- **JSON-LD first (generic sites):** Failure modes: `JobPosting` missing or incomplete (many sites emit only title and location); `description` may be truncated or be a teaser; multiple `JobPosting` blocks on list pages; JSON-LD may be injected client-side (not present in server HTML); `@graph` nesting and `@type` as an array must be handled.
- **ATS API:** Failure modes: slug mismatch or custom domains that proxy the ATS; API changes or removal (a third-party source warns the Greenhouse endpoint may change); board list cached stale; `content` absent unless requested.
- **Semantic HTML:** Failure modes: heading text varies by language and template ("Requirements", "Qualifications", "What you'll bring"); label/value pairs are rendered in divs without semantic markup; boilerplate (cookie banners, nav, footer) mixed into the description. Use headings and section boundaries, not CSS class names, which change often.
- **Fallback:** Use the browser's `innerText` (not raw HTML) for the description when no structure exists, and mark `extraction_method` so downstream code knows confidence.
- **Design proposal:** Record `extraction_method` (`ats_api`, `json_ld`, `semantic_html`, `dom_payload`, `text_fallback`) and a per-field confidence on every stored record, plus the list of tiers that were tried.
- **Design proposal:** Compare JSON-LD title and location against the browser-detected values; disagreement should lower confidence rather than silently override.

### Gaps
- No benchmark data was found on JSON-LD coverage across job sites. Coverage claims are unverified.
- Robust per-field selector strategies for common application forms (labels, `aria-*`, `name`, `autocomplete`) were not researched in this pass and should be validated on sample pages.

---

## 3. DOM payload sanitization, validation, and SSRF protection

### Takeaway
Treat any browser payload as untrusted. Enforce size limits and a strict schema, strip scripts, forms, and input values, and sanitize HTML with an allowlist. When the server fetches a URL, use an allowlist and validate resolved IPs, disable redirects or re-validate them, and restrict schemes and hosts.

### Cited Findings
- OWASP's SSRF guidance: allowlist destinations where possible; construct the outbound request yourself from a fixed scheme, port, and path; reject ambiguous hosts parsed differently by different parsers; validate every A and AAAA record against permitted networks; connect to the validated IP while keeping the hostname for Host/SNI/certificate checks; re-apply the policy to retries and fallbacks; block loopback, RFC1918, link-local (169.254.0.0/16), fc00::/7, fe80::/10, multicast, and cloud metadata addresses when allowlisting is impossible; unmap IPv4-mapped and NAT64 addresses before range checks; disable redirect following; restrict schemes to HTTP and HTTPS; apply egress firewall rules. — [OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
- The OWASP page does not cover port restrictions, response size limits, or timeouts. — same source
- OWASP Proactive Controls C10 warns about Unicode and character transformations in input validation and says to configure XML parsers securely (XXE can trigger SSRF). — [OWASP Top Ten Proactive Controls C10](https://owasp.org/www-project-proactive-controls/v4/en/c10-stop-server-side-request-forgery)
- `nh3` (version 0.3.8, released Nov 17, 2026, Python 3.9+) is a Python binding to the Ammonia Rust HTML sanitizer. Its PyPI page calls the `bleach` package deprecated and reports nh3 as about 20 times faster. — [nh3 on PyPI](https://pypi.org/project/nh3/)

### Inferences
- **Design proposal, payload limits:** reject payloads above a fixed byte cap (for example 1–2 MB, to be set from observed page sizes); enforce a JSON schema with a maximum node count and maximum depth; reject unknown top-level keys.
- **Design proposal, sanitization:** remove `script`, `style`, `iframe`, `object`, `embed`, `form` elements; remove all `input`, `select`, `textarea` values and any `value` attributes; remove event-handler attributes (`on*`) and `javascript:` URLs; use an allowlist of tags (for example `p`, `ul`, `ol`, `li`, `br`, `h1`–`h4`, `strong`, `em`, `a` with `href` restricted to http/https) and pass the result through nh3. Store the sanitized HTML and a plain-text version.
- **Design proposal, form data:** store field definitions (label, type, required, options, name) only, never the values the candidate typed.
- **Design proposal, URL fetch:** accept only `https`; resolve DNS once, validate all returned addresses against the blocklist above, connect to that IP, disable redirects (or follow at most a small number while re-validating each hop), enforce connect and read timeouts, and cap response size during streaming. Restrict ports to 80 and 443.
- **Design proposal, parsing:** use a parser that does not resolve external entities; disable DTD processing when parsing XML-like content.

### Gaps
- Specific timeout, redirect-count, and response-size values were not sourced; the numbers above are proposals.
- Python-specific SSRF libraries or FastAPI middleware for egress validation were not evaluated.
- Whether Python's standard `ipaddress` module covers all special-use ranges needed was not verified.

---

## 4. Multi-stage application capture

### Takeaway
Capture one snapshot per stage with a stage key, keep a field inventory per stage (names, types, required flags, options), and upsert idempotently on (application session, stage). No source in this pass prescribed a schema, so the structure below is a design proposal.

### Cited Findings
- Greenhouse's single-job endpoint can return application form fields via the `questions` parameter. — [Greenhouse Job Board docs](https://docs.greenhouse.io/job-board.html)
- Lever's application POST is a separate API-key-protected write, not a read path. — [Lever postings-api repo](https://github.com/lever/postings-api)

### Inferences
- **Design proposal, identifiers:** `session_id` generated by the extension; `stage_key` derived from a normalized stage signature (sorted field-name set plus page heading hash), not from the URL alone; `job_key` from ATS host and job id when available.
- **Design proposal, upsert:** `INSERT ... ON CONFLICT (session_id, stage_key) DO UPDATE` with a payload hash so replays are no-ops; keep a monotonic `captured_at` and ignore older replays.
- **Design proposal, field inventory:** store `{name, label, type, required, options_count, options_hash}` per stage. Do not store option text that could reveal demographic answers in unusual configurations without review (see section 6).
- **Design proposal, stage transitions:** record `prev_stage_key` so the stage graph can be reconstructed; cap the number of stages per session.

### Gaps
- No source on how real ATS multi-step forms (Workday, iCIMS, Taleo) expose stages was reviewed in this pass.

---

## 5. robots.txt, terms of service, and rate limits

### Takeaway
RFC 9309 is the standard for robots.txt handling. It defines error behavior (unreachable robots.txt means complete disallow), redirect limits, and default-allow when no rule matches. Terms of service were not reviewed per host. Rate limits must be respected per host.

### Cited Findings
- RFC 9309 says robots rules are not access control. If robots.txt is unreachable due to server or network errors, the crawler MUST assume complete disallow. Crawlers should follow up to five redirects; more than five consecutive redirects means the file may be treated as unavailable. If no rule matches the user agent, the URI is allowed. — [RFC 9309](https://datatracker.ietf.org/doc/html/rfc9309) (summarized from search results; full text not fetched)
- Lever states that POST application submissions are limited to 2 per second and that integrators must retry or queue on 429. — [Lever postings-api repo](https://github.com/lever/postings-api)
- Greenhouse states that requests may be rate limited. — [Greenhouse Job Board docs](https://docs.greenhouse.io/job-board.html)

### Inferences
- **Design proposal:** fetch and cache robots.txt per host (honor its cache directives; a fixed TTL of about 24 hours is common practice but was not verified in RFC 9309 in this pass); apply a per-host token bucket (for example 1 request per few seconds for generic sites, lower for unknown hosts); cache page responses for a short TTL (minutes) keyed on URL; use a generic, identifiable user agent with no personal information; back off on 429 and 503 with jitter.
- **Design proposal:** Do not fetch URLs the candidate has not opened in their browser, and do not crawl beyond the job page and its direct application stages. This keeps the backend from acting as a general crawler.
- **Design proposal:** Do not automate application submission. The backend should record field inventories and store results, not submit applications, unless the ATS offers an explicit, documented submission API used with the candidate's own credentials.

### Gaps
- Terms of service for each target ATS were not reviewed. ATS terms commonly restrict automated access; this must be checked per platform before production use.
- Exact caching directives (such as the 24-hour default) were not verified against RFC 9309 text.
- Third-party claim of Lever Data API limits (10 req/s, burst 20) is unverified.

---

## 6. Privacy constraints

### Takeaway
The backend must not store candidate-entered values, passwords, or demographic answers. It can store job content, field definitions, and sanitized page text, subject to the job posting's own content policies.

### Cited Findings
- Google requires that markup match content visible to users on the job page. — [Google JobPosting docs](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Lever application POSTs use API keys that are generated by an admin; candidate data is submitted to the ATS, not the scraper. — [Lever postings-api repo](https://github.com/lever/postings-api)

### Inferences
- **Design proposal, never store:** input values, typed text, file uploads, passwords, tokens, cookies, session identifiers from the ATS, and any demographic answer values (for example gender, race, veteran, disability fields). Store only field labels and types for those.
- **Design proposal, may store:** job title, company, location, employment type, posted date, job id, description (sanitized), requirements sections, apply URL, and field definitions (name, label, type, required, option text for non-demographic fields).
- **Design proposal, retention:** define a retention window for captured DOM payloads and raw HTML; keep only the sanitized, minimized version after parsing.
- **Design proposal, transport:** never place candidate data or session identifiers in URL query strings; send them in request bodies.
- **Design proposal, logging:** redact payload bodies from application logs.

### Gaps
- No legal review of which fields qualify as sensitive under applicable privacy law was performed. This is outside the research scope and should be checked with counsel.

---

## 7. Libraries for a Python FastAPI backend

### Takeaway
Candidates include `selectolax` for fast HTML parsing, `extruct` for structured-data extraction, and `nh3` for sanitization. `bleach` is deprecated per its own package listing. Versions below were read from PyPI on the fetch date; maintenance status was checked only where the page stated it.

### Cited Findings
- `selectolax` (latest seen: 1.0.2, released Oct 22, 2026; Python 3.9–3.15): a fast HTML5 parser with CSS selectors, written in Cython on the Lexbor engine. — [selectolax on PyPI](https://pypi.org/project/selectolax/)
- `nh3` (latest seen: 0.3.8, released Nov 17, 2026; Python 3.9+): Python binding to the Ammonia Rust sanitizer; the PyPI page calls `bleach` deprecated. — [nh3 on PyPI](https://pypi.org/project/nh3/)
- `extruct` (latest seen: 0.18.0, released Nov 8, 2024; Python 3.8–3.12 classifiers): JSON-LD, Microdata, RDFa, Open Graph, Microformats, Dublin Core. — [extruct on PyPI](https://pypi.org/project/extruct/)

### Inferences
- **Design proposal:** `httpx` for fetching (with timeouts and no redirects by default, see section 3), `selectolax` for DOM parsing and semantic section extraction, `extruct` for JSON-LD (or a small custom `json.loads` on `<script type="application/ld+json">` to avoid a dependency with a stale release date), `nh3` for sanitization. Pin versions in the lock file and test on sample pages before upgrading.
- **Design proposal:** `extruct` is last released about two years before this research date. Treat it as a dependency to re-evaluate; a direct JSON-LD parse may be simpler and more controllable.

### Gaps
- `lxml`, `BeautifulSoup`, and `httpx` versions and maintenance status were not checked in this pass.
- Python SSRF-specific libraries were not evaluated.
- Compatibility of these versions with the project's Python runtime was not checked.

---

## Summary of verified vs proposed

- Verified (with sources above): Greenhouse, Lever, and Ashby public endpoint shapes; Google JobPosting required/recommended properties and visibility rules; OWASP SSRF controls; RFC 9309 error and redirect rules (from search summary); library versions and descriptions from PyPI.
- Not verified: Workday and other multi-step portal behavior; ToS of each ATS; Lever Data API rate limits; Ashby auth and rate limits; RFC 9309 caching TTL; timeout and size values; coverage of JSON-LD across real job sites.
- Proposed (not sourced): payload size caps, stage key design, upsert schema, storage policy, per-host rate-limit values, extraction_method and confidence fields.
