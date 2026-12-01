# DOM, Form, and Spoofing Signals for Job-Listing Page Detection

Scope: page-structure signals that separate a real job-listing (or job-search) page from a page that merely mentions jobs, the signals that are weak or easy to fake, and how career-site hosting patterns (ATS iframes, client-side rendering) affect a content-script detector.

Verification note: this is as of 2026-12-01. Only the Google JobPosting guideline page, schema.org/JobPosting, the MDN search-role page, and the Greenhouse and Lever support material were read directly. Live HTML inspection of Microsoft, Google, and Amazon careers sites was NOT completed (see Gaps). Claims about those sites are unverified.

## 1. Strong combined signals (hard to fake together)

### Takeaway
No single element proves a job list. The strongest evidence is a multi-family combination: a job-title and location search form, a repeated set of job cards each linking to a distinct detail URL, and (optionally) machine-readable JobPosting data that matches the visible DOM. Single-family matches should not be sufficient.

### Cited Findings
- Google says JobPosting markup must be placed on the most detailed leaf page and "Don't add structured data to pages intended to present a list of jobs" — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting). This means a list page should normally have NO valid JobPosting JSON-LD. A list page that does carry JobPosting JSON-LD is either non-compliant or a spoof, so JSON-LD is a detail-page signal, not a list-page signal.
- Google requires that "all information in the markup must be visible on the job page" and that the markup sit on "the same page as the job description that job seekers can read in their browser" — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting). This makes JSON-LD cross-checkable against visible text (title, location, company) and is the basis of the anti-spoof check in section 4.
- Google states "The JobPosting markup must only be used on pages that contain a single job posting" — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting). Multiple JobPosting objects on one page is therefore a red flag.
- Google's current required JobPosting properties (per the fetched guideline page): `datePosted`, `description`, `hiringOrganization`, `jobLocation`, `title`. Recommended: `applicantLocationRequirements`, `baseSalary`, `directApply`, `employmentType`, `identifier`, `jobLocationType`, `validThrough` — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting). Note: one third-party search summary listed `validThrough` as required; the primary page says recommended. The primary page was used.
- schema.org defines JobPosting as "a listing that describes a job opening in a certain organization" and does not itself mark any property required — [schema.org JobPosting](https://schema.org/JobPosting). Useful properties include `title`, `hiringOrganization`, `jobLocation`, `datePosted`, `validThrough`, `employmentType`, `baseSalary`, `jobLocationType`, `directApply`, `identifier`.
- Google's 2018 guideline update asked for markup on the detail page because searchers "land on a list of jobs instead of the specific job's detail page" — [Google 2018 blog](https://developers.google.com/search/blog/2018/04/we-updated-our-job-posting-guidelines?hl=en) (content read from search snippet, not full fetch).
- MDN: the `search` landmark "identifies the part of a page, site, or collection of sites used for searching" and "An input of type `search` does not create a search landmark by itself" — [MDN ARIA search role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/search_role). So a bare `<input type="search">` is not evidence of a search feature on its own, and a `<search>` element or `role="search"` wrapper is a weak-to-moderate signal of a site search, not a job search.
- MDN recommends the `<search>` element over `role="search"` when possible — [MDN ARIA search role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/search_role). Detectors should accept both.

### Inferences
- A strong detection pattern is: (a) a visible form containing a text field whose label/placeholder/name references job title, role, keyword, or "skills" AND a second field referencing location, city, or "remote"; (b) at least 3 repeated sibling elements with the same structure, each containing a heading-like title element, a location string, and an anchor to a URL that is distinct per card and matches a job-detail URL pattern (e.g., `/jobs/<id>`, `?gh_jid=`, `/job/<slug>-<digits>`, `/requisitions/`, `/postings/<uuid>`); (c) a result-count string ("Showing 1–20 of 412 jobs"). Requiring (a)+(b) together is hard to fake with a marketing page.
- Pagination controls (next/page numbers) are strong only when paired with cards; alone they appear on blogs and news.
- Facets (department, location, employment type, remote, team) are strong when they are real controls (checkbox groups, select lists) that appear beside the results, and their labels map to job vocabulary. They are weak in isolation because e-commerce and real-estate sites use the same pattern.
- Stable job IDs in URLs or data attributes (numeric or UUID-like, unique per card) are hard to fake across many cards, because a spoofer must generate distinct, plausible detail links.

### Gaps
- No primary source on how common each pattern is across sites in 2026. Frequency claims are not made here.

## 2. Weak or easy-to-fake single signals

### Takeaway
Any one of these alone should not raise the confidence of a job-list classification: "Careers" or "Jobs" nav link, "Join our talent network" form, newsletter sign-up with an email box, a site-wide search box, "Find jobs" CTA, a `/careers` URL, the word "jobs" or "hiring" in body text, and an isolated `<input type="search">`.

### Cited Findings
- MDN notes an `<input type="search">` does not create a search landmark by itself, so a search input alone does not identify a job search — [MDN ARIA search role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/search_role).
- Google's guidance requires markup to describe a single job visible on the page, so the mere presence of job-related prose does not meet the bar for either JSON-LD or a list — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting).

### Inferences
- Site search boxes on corporate sites are routinely labeled "Search" with no job vocabulary. A form that has only one generic text input is a weak signal and should contribute nothing to the job-list family unless its label or name contains job vocabulary.
- Newsletter and "talent community" forms are email-only. A form whose only input is type=email is not a job search and should be excluded from the search-form family.
- A "Careers" nav link is present on nearly every company site, including pages that are not listings.
- A "Find jobs" button on a marketing page is weak alone. It becomes meaningful only if it submits to a results view or reveals a card list (check the destination or the adjacent DOM).

### Gaps
- No quantified false-positive rates for each signal were found in the sources.

## 3. Real career-site hosting patterns (iframe, client-side rendering)

### Takeaway
Major ATS and corporate careers hosts render job lists in several ways: an iframe-embedded board on the customer's domain (Greenhouse embeds), a JavaScript snippet that injects a list from a public API (Lever), or a fully client-rendered single-page app on the vendor or corporate domain. A content script that only reads the top-level static DOM will miss these. Iframe content is also not visible to the top-level document's DOM, and some embeds are not indexed.

### Cited Findings
- Greenhouse's embed uses an iframe: "The embed uses an iFrame to load the Greenhouse-hosted job board inside your careers page" — [Greenhouse embed help](https://support.greenhouse.io/hc/en-us/articles/46365908766875-Embed-a-Greenhouse-job-board-on-your-career-site). The embed requires a script tag near the bottom of the body that must exactly match the Dev-center embed code with the board token.
- The same Greenhouse article does not say whether iframe content is indexed or what happens without the script — [Greenhouse embed help](https://support.greenhouse.io/hc/en-us/articles/46365908766875-Embed-a-Greenhouse-job-board-on-your-career-site). Gap noted.
- Lever's help center describes a no-code option (link the careers page to a Lever-hosted jobs page) and a JavaScript snippet that pulls listings from Lever's Postings API and renders them on the company's own site with links to Lever-hosted postings — [Lever help](https://help.lever.co/hc/en-us/articles/20087346449437). The search summary did not confirm an iframe embed for Lever; that was not verified against Lever's docs.
- Third-party scraper docs state Lever boards live at `jobs.lever.co/<company-slug>` with a public JSON feed at `api.lever.co/v0/postings/<company-slug>?mode=json` — cited only from third-party pages (search results), NOT verified against Lever's official docs.
- Google's public careers site: no authoritative description of its current DOM or filters was retrieved. Mirror sites show a "Results, order, filter" region and per-country facets, but these are third-party copies and may be stale — no URL cited as authoritative. Google Cloud Talent Solution search-filter docs (e.g., [Google Cloud filters](https://docs.cloud.google.com/talent-solution/job-search/docs/search-filters)) describe a different product's API, not the public careers site.

### Inferences
- Detector must handle: (1) iframes whose `src` host matches known ATS hosts (boards.greenhouse.io, job-boards.greenhouse.io, jobs.lever.co, jobs.ashbyhq.com, myworkdayjobs.com, etc.). Such a frame is evidence of a job list even if the host page has no cards. The content script must run in the frame (manifest `all_frames`) or the detector must treat the iframe as a separate evidence source. (2) Client-rendered lists: the initial DOM may contain only an app shell. The detector should wait for a mutation or a short settle window, then re-scan. (3) Script-injected JSON-based lists (Lever-style) may produce cards only after fetch completes.
- Because Greenhouse embeds are injected by a script, the presence of the vendor script tag (`src` containing `boards.greenhouse.io/embed/job_board/js`) is an ATS hint. It is weak alone but supports the iframe family.

### Gaps
- Live DOM inspection of Microsoft, Google, and Amazon careers pages was not completed. Microsoft's careers host (`jobs.microsoft.com`) failed to resolve in fetch (ENOTFOUND for www.jobs.microsoft.com). Specific class names, iframe usage, and rendering mode for those sites are UNVERIFIED and should not be used as fixed selectors without a live check.
- Amazon jobs site structure: not checked.
- Workday, Ashby, and SmartRecruiters embed patterns: not checked.

## 4. Single-job detail page vs. job-list page (DOM differences)

### Takeaway
A detail page has one dominant job description block and one primary apply control; a list page has many repeated cards and a results container with facets or pagination. JSON-LD JobPosting is expected on detail pages only.

### Cited Findings
- Google instructs markup on the detail page and advises against it on list pages — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting).
- Google requires one job per page for JobPosting markup — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting).

### Inferences
- Detail page signals: one `h1` (or one prominent title element) matching the JSON-LD `title`; a long description block; an "Apply" control that is a link or button labeled apply; location and employment type appearing once; a URL that identifies a single posting; `datePosted` / "Posted" text.
- List page signals: N >= 3 repeated cards with distinct per-card links; a results count; facets; pagination; a search form above the results.
- A single-job detail page may contain "related jobs" carousels with repeated cards. These must not be read as a list page. Mitigation: require the repeated cards to be the primary content region (in `main`, largest share of text) and check that the page has no single dominant description block.

### Gaps
- No standard threshold for N cards was found in primary sources. The threshold of 3 is a design choice, not a sourced figure.

## 5. Spoofing techniques and mitigations

### Takeaway
A malicious or poorly built page can fake almost every single signal. Mitigations are visibility checks, cross-checks between JSON-LD and visible text, card deduplication, region restriction, and requiring independent families.

### Spoof techniques to expect
1. Hidden search form with job keyword input: `<form><input name="q" placeholder="job title"></form>` inside `display:none`, `visibility:hidden`, `aria-hidden="true"`, `hidden`, or off-screen (`left:-9999px`). Mitigation: require the form and inputs to be rendered (computed style display/visibility, nonzero bounding box, not inside an aria-hidden subtree for the primary signal).
2. "Find jobs" button on a marketing page: a button or link with job-search text that goes nowhere or to a generic page. Mitigation: check the action target (form `action`, link `href`), and whether the result region exists. Weak alone.
3. Keyword stuffing: job vocabulary repeated in body, footer, meta keywords, or alt text. Mitigation: count only visible text in structural containers (cards, title elements), not raw text frequency.
4. Injected JSON-LD JobPosting: a `<script type="application/ld+json">` JobPosting on a non-job page, or a fake listing whose `title`, `hiringOrganization`, or `jobLocation` does not appear in the visible DOM. Google's guidelines require visible correspondence — [Google JobPosting guidelines](https://developers.google.com/search/docs/appearance/structured-data/job-posting). Mitigation: cross-check the JSON-LD title and location against visible text on the page; flag mismatch; ignore JSON-LD for list-page classification.
5. Repeated card markup in a banner or footer: a "featured jobs" banner or decorative carousel with 3+ identical cards. Mitigation: restrict card detection to the main content region; require distinct hrefs; require each card's link to point to a detail URL distinct from the current page; count distinct hrefs rather than elements.
6. Duplicate cards via carousel clones: slick/swiper-style clones duplicate DOM nodes. Mitigation: dedupe by normalized href and title.
7. Fake result count text: a static "Showing 1–10 of 9999 jobs" string with no matching cards. Mitigation: treat result count as supporting only when the number of visible cards is consistent with it (or pagination present).
8. Fake facets: checkbox groups labeled "Department", "Location" that are non-functional decoration. Mitigation: count facets only when they are inputs (checkbox, radio, select) within the same region as results. Weak alone.
9. Iframe spoofing: a third-party iframe from an ATS host embedded on a non-job site, or a job-looking iframe that is an ad. Mitigation: validate the iframe `src` host against the allowlist and require it to be in a visible region.
10. Stable-ID spoofing: generated IDs in URLs like `/jobs/1`, `/jobs/2`, ... which look stable but are not real. Mitigation: accept as evidence only if IDs are not sequential placeholders across a sample; treat as weak.

### Inferences
- Visibility checks are the cheapest high-value anti-spoof step for signal 1 and should run on the form, not just the input.
- Cross-checking JSON-LD with visible text is the strongest anti-spoof step for the JSON-LD family. It also prevents a JSON-LD-only page from being scored as a list.
- Card detection must be region-scoped. Banners, headers, and footers should be excluded or down-weighted.

### Gaps
- No empirical rates for how often each spoof appears in the wild. Not found in sources.

## 6. Counting independent evidence families

### Takeaway
Score by evidence family, with a per-family cap, not by element count. One repeated pattern (e.g., 50 cards) should count as one family hit, not 50.

### Proposed families (design recommendation, not from a cited source)
- F1 Search form: visible form with a job-title/keyword input AND a location/remote input (or a facet group). Counted once.
- F2 Result region: repeated cards (>= 3 distinct detail hrefs) in the main region. Counted once regardless of card count.
- F3 Structured data: valid JobPosting JSON-LD whose title/location match visible text. Counted once. Used for detail pages, not list pages.
- F4 Result meta: result-count text and/or pagination, consistent with cards. Counted once.
- F5 Facets: real filter controls (checkbox/select) with job vocabulary in the results region. Counted once.
- F6 ATS host: iframe or script from a known ATS host. Counted once.
- F7 URL/path: careers or jobs path, or job-detail URL pattern. Counted once, weak.

Rules:
- Cap each family at 1 point; never add points for repeats within a family.
- Require at least two families for a list classification, with F2 or F6 counted as a "hard" family (one must be present).
- Weak families (F7, F5 alone, F4 alone) cannot establish classification.
- Penalize or disqualify on a conflicting family: JSON-LD JobPosting on a list page (per Google, a list page should not carry it), or card elements only in header/footer/banner.
- Detail page classification: F3 (validated) + one apply control + no F2 card region.

### Inferences
- This model is hard to game because a spoofer must satisfy at least two independent families with visible, region-scoped elements and matching data.

### Gaps
- The point weights and thresholds are not sourced. They should be calibrated against a labeled sample of real list pages, detail pages, marketing pages with job mentions, and spoofed pages before use.

## Gaps (overall)

- Live HTML of Microsoft, Google, and Amazon careers pages was NOT inspected in this session. Microsoft's host failed DNS resolution in fetch. No claims about their class names or rendering are verified.
- Google's careers-site DOM and filter set: no authoritative source retrieved.
- Greenhouse iframe indexing and no-script behavior: not stated in the article read.
- Lever iframe embed: not confirmed; Lever's public JSON API and board URL pattern come only from third-party pages.
- Frequency or precision/recall data for any signal: none found.
- The 2021 Google job-posting update and any direct-apply/editorial policy changes: read only from search snippets, not verified against the current page.
- Current (2026) status of Greenhouse custom CSS support was reported from a search snippet only and is not relevant to detection; not used.
