# Careers / Job-List Page Detection: Scoring Model and Anti-Spoofing Design

Research date: as of late 2026. Sources are mostly blogs, vendor docs, and search-snippet summaries; few primary peer-reviewed sources on this exact problem exist. Items marked **[design proposal]** are my recommendations, not established facts.

## 1. Defensible scoring model and why

### Takeaway
No published careers-page detector with a validated threshold was found. Adjacent work (phishing detection, spam filtering) supports two practices: combine signals in layers or fusion stages, and choose the threshold on a validation split against a stated false-positive budget, not a default cutoff. A family-capped model is a sound design choice, but the specific weights below are my proposal.

### Cited Findings
- A 2025-era structural-feature phishing study reports that a validation-tuned threshold raised recall to 97.65% but raised the legitimate false-positive rate to 4.79%, so threshold moves trade recall against FPR directly — [IIETA, risk-aware phishing framework](https://www.iieta.org/node/24288)
- DeltaPhish reports detection at a fixed false-positive rate (for example, above 80% detection at 1% FP) so that classifiers are comparable — [DeltaPhish, arXiv:1707.00317](https://arxiv.org/pdf/1707.00317) (figure taken from a search-result summary; not opened in full)
- A 2026 arXiv paper on a "calibrated multi-channel fusion stage" for phishing is titled as combining independently validated URL and NLP engines. I could not read its body (PDF text stream failed to decode), so I cannot report its fusion method or numbers — [arXiv:2606.21690](https://arxiv.org/pdf/2606.21690)
- Guo et al. (ICML 2017) find modern neural networks are poorly calibrated, and temperature scaling (a one-parameter Platt-style variant) is "surprisingly effective" on most datasets tested — [arXiv:1706.04599](https://arxiv.org/abs/1706.04599)
- Platt scaling (sigmoid fit on classifier scores) and isotonic regression (non-parametric, monotonic) are the two standard post-hoc calibration methods; isotonic can overfit on small samples — [scikit-learn calibration docs](https://scikit-learn.org/0.22/modules/calibration.html); [calibration survey, Machine Learning 2023](https://link.springer.com/content/pdf/10.1007/s10994-023-06336-7.pdf) (summary from search, not fully read)
- Google's JobPosting guidance requires that markup reflect visible content and that JobPosting be used only on pages with a single job posting, not on search or list pages — [Google Search, JobPosting structured data](https://developers.google.com/search/docs/appearance/structured-data/job-posting)

### Inferences
- A weighted sum treats correlated signals (hostname and URL path both say "careers") as independent evidence and can reach a display threshold from redundant signals. Noisy-OR has the same problem because it assumes independence. Grouping signals into evidence families, then capping each family's contribution, limits the damage from correlation. **[design proposal]**
- Recommended model: each family contributes at most its family weight; total score = sum of family contributions, capped at 1.0; display gate requires at least two families whose individual contributions are each above a minimum. **[design proposal]**

### Proposed scoring model (design proposal, not sourced)

Families and caps (weights sum to 1.00 as a ceiling):

| Family | Max contribution | Notes |
|---|---|---|
| A. URL path (exact, e.g. /careers, /jobs, /join-us, /openings, /open-positions) | 0.20 | Path segment match only, not query string |
| B. Hostname (careers.<co>, jobs.<co>, subdomain) | 0.15 | Hostname alone is capped (see section 3) |
| C. ATS vendor fingerprint (known host patterns, embed script, or ATS DOM markers) | 0.25 | Separate family from A/B; ATS host on a jobs path is strong |
| D. Structured data (JobPosting on single-job page; ItemList of JobPosting on list page) | 0.25 | JSON-LD must match visible text |
| E. Repeated job cards (3 or more visible blocks each with title-like text plus a link) | 0.25 | Count only visible, deduplicated by href |
| F. Application form (resume upload, apply or submit control, multi-field form) | 0.15 | Email-only forms do not count (see section 4) |
| G. Title and headings ("Careers", "Open positions", "Jobs" in title or h1) | 0.10 | Weak; corroborates only |

Gate rules (design proposal):
- Display threshold T_display = 0.60 on the calibrated score, plus the family gate below. The 0.60 value is a starting point; it should be set by calibration (section 6), not assumed.
- Family gate: the score may display only if at least two families each contribute at least 0.10.
- Single-family cap: if only one family is present, the score is capped at 0.45, below T_display.
- Hostname-only cap: if the only present family is B, the score is capped at 0.15, and it can never reach T_display on its own.
- Strong-family exception (optional): a single family D (JobPosting on a single-job page, which Google says is the intended use) may reach 0.60 alone if its JSON-LD is verified against visible text. This is a judgment call, and I would keep it off by default.

Scores should be shown as levels (low, medium, high), not as percentages, until calibration is done. A percentage implies a calibrated probability that the design has not earned.

### Gaps
- Could not verify the fusion method or numbers of arXiv:2606.21690 (PDF did not decode).
- Simplify's own job-tracker detection logic was not found in public docs. The Simplify Copilot listing says only that it has an automatic tracker ([Chrome Web Store listing](https://chrome.google.com/webstore/detail/simplify-copilot-autofill/pbanhockgagggenencehbnadejlgchfc)). JobTrack says it detects Apply clicks ([listing](https://chromewebstore.google.com/detail/oegnhpgbnoghoolgdcmlknmgpibcbmcm)), which is a click-based trigger, not a page classifier.
- No public documentation of LinkedIn job-tracking detection was found.
- No primary source on the weights above; all numbers are design proposals.

## 2. Evidence families and independence

### Takeaway
Use families whose evidence comes from different parts of the page or different generating processes: URL, hostname, vendor fingerprint, structured data, DOM repetition, forms, and text. Keep hostname and URL path in separate families only if you accept some correlation; the safer option is to treat them as one family.

### Cited Findings
- The Greenhouse, Lever, Ashby, and Workday host patterns are documented only by third-party scraper vendors: `boards.greenhouse.io/{token}` and `job-boards.greenhouse.io/{token}`; `jobs.lever.co/{slug}` (EU: `jobs.eu.lever.co`); `jobs.ashbyhq.com/{org}`; `{tenant}.wdN.myworkdayjobs.com/{site}` — [Apify ATS scraper docs](https://apify.com/dataloft/ats-jobs-scraper.md). These are community-observed, not from the vendors.
- Keyword matching on careers terms ("hiring", "careers", "apply now") is used by at least one job-tracking extension, which scans hidden as well as visible text — [JobSpotter listing](https://chromewebstore.google.com/detail/jobspotter/nhnhjbkciedjaibofbfconalocnaiean). This is a known false-positive source (nav menus, footers) and should not be copied.
- A developer building a ghost-job detector reports that per-posting heuristics were noisy and that a company-level signal worked better first — [DEV post](https://dev.to/ktg0215/ghost-jobs-are-wasting-your-time-i-built-a-chrome-extension-to-detect-them-1pm6) (single practitioner report).
- Dynamically loaded job cards need a MutationObserver or rescan on user action; a scan on document-ready misses them — same DEV source.

### Inferences
- Independent families: (1) URL path, (2) hostname, (3) ATS vendor fingerprint, (4) structured data, (5) repeated DOM job cards, (6) form controls, (7) title and headings. Path and hostname are correlated, and title and path often agree, so the family cap is needed.
- The ATS fingerprint is the most independent family because it depends on a third-party host, not on the company's own wording.

### Gaps
- No peer-reviewed comparison of these families' independence was found.

## 3. Subdomain match (careers.<company>) vs exact path match

### Takeaway
An exact path match such as `/careers` on the company domain is stronger than a hostname match such as `careers.<company>`, because the subdomain is often a redirect or a marketing site. A hostname match alone should never reach the display threshold.

### Cited Findings
- Vendor-hosted career boards (Greenhouse, Lever, Ashby, Workday) use their own hosts, so the host itself identifies the board; the company slug is the first path segment after the host — [Apify ATS docs](https://apify.com/dataloft/ats-jobs-scraper.md).
- Workday site IDs may not appear in the URL and are sometimes guessed from naming patterns, so host-only detection is incomplete for Workday — same source.

### Inferences
- **[design proposal]** Exact path match (family A) at 0.20, subdomain (family B) at 0.15, ATS host (family C) at 0.25. Hostname-only is capped at 0.15 regardless of how strong the subdomain looks. A careers subdomain that also serves a page with repeated job cards is a strong combination.
- A careers subdomain that serves a non-job page (a corporate landing page, a press page) should be capped by the family gate, not by hostname alone.
- An ATS host with a path that is not a job list (for example, a vendor marketing page) should be capped to family C only.

### Gaps
- No empirical data on how often careers subdomains are non-job pages.

## 4. Negative evidence

### Takeaway
Negative evidence should be explicit and should subtract from the score or cap it. Newsletter-only forms, marketing copy, and single CTA pages with no result list are the main cases. I found no published weights for these; the values below are proposals.

### Cited Findings
- Honeypot and bot-trap guidance treats hidden fields as one layer and says they catch naive automation only — [WorkOS, honeypots](https://workos.com/blog/stop-bots-with-honeypots); [OpenReplay, honeypot fields](https://blog.openreplay.com/honeypot-fields-stop-bots/) (practitioner blogs, no benchmarks).
- Google's guidance that list pages must not carry single-posting markup suggests list and single-job pages have different structures and should be scored differently — [Google JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting).

### Inferences
- **[design proposal]** Negative adjustments:
  - Email-only signup form (one email input, no resume or apply control): family F contributes 0; subtract 0.15 from the total.
  - "Subscribe to job alerts" or newsletter block with no result cards: subtract 0.10.
  - Single "Apply now" or "We're hiring" CTA with no repeated cards and no JSON-LD: cap the total at 0.45 (single-family rule already applies).
  - Dense marketing copy (for example, about-us or culture pages with many "join our mission" phrases and no job titles): subtract 0.10. This is a weak signal and should be the lowest priority.
  - Job-seeker advice articles ("how to write a resume", "interview tips") that link to job boards: cap at 0.45 unless family C or D is present.
- Blog posts or news about hiring should be excluded by a page-type check (article schema or long prose ratio), not by keywords.

### Gaps
- No labeled data or published weights for these negatives.

## 5. Resistance to hidden or off-screen field stuffing

### Takeaway
Count only elements that a human could see and interact with. Hidden inputs, aria-hidden subtrees, display:none, zero-size and off-screen elements should contribute nothing. Practitioner sources agree that display:none alone is easy to spot and that off-screen positioning is common, so checks should combine several properties.

### Cited Findings
- Honeypot fields are typically hidden with display:none, off-screen positioning (position:absolute; left:-9999px), or opacity:0, and accessibility guidance suggests aria-hidden and tabindex=-1 alongside hiding — [OpenReplay](https://blog.openreplay.com/honeypot-fields-stop-bots/); [WorkOS](https://workos.com/blog/stop-bots-with-honeypots).
- Sources disagree on whether headless browsers render display:none fields as invisible; treat this as unsettled — same sources.
- Password managers can autofill hidden honeypot fields — [Auth0 honeypot article](https://auth0.com/blog/honeypots-simple-bot-trap/) (cited as an example of the issue raised in the search results; not fully read).

### Inferences
- **[design proposal]** Visibility checks for every element that contributes to a family score:
  1. Not inside an ancestor with `aria-hidden="true"`, `hidden` attribute, `inert`, or `<template>`/`<noscript>`.
  2. `getComputedStyle`: display not `none`, visibility not `hidden` or `collapse`, opacity above 0.05 (up to the ancestor chain), no `clip`/`clip-path` that hides it.
  3. `getBoundingClientRect`: width and height at least 4 px; not positioned far outside the viewport (for example, left or top below -1000 px or beyond document width) unless it is in the scrolled document flow.
  4. Interactivity: for forms, at least one visible, enabled, non-readonly input with a visible label or placeholder; for links, a non-empty href and text of at least 3 characters.
  5. Text labels: use innerText (rendered text), not textContent, for title and heading evidence.
  6. Repetition: deduplicate cards by href and by normalized title; cap counted cards at a fixed number (for example, 50) to avoid template stuffing.
  7. Structured data: verify that the title, location, and (if present) salary in JSON-LD match visible text on the page; if not, ignore the JSON-LD family and log it.
  8. Re-run checks on DOM mutation (debounced MutationObserver), since spoofed content can be injected after load.
- Consider an additional check that a form submit control is reachable (not disabled, not inside a hidden modal).

### Gaps
- No controlled benchmark for which hiding techniques evade detection. The above is standard DOM practice (MDN APIs: getComputedStyle, getBoundingClientRect, MutationObserver); I did not fetch MDN sources in this run, so treat the API details as from general knowledge.

## 6. Calibrating a threshold with labeled examples

### Takeaway
Do not pick 60% by intuition. Label a stratified set of pages, fit a calibration map on a validation split, choose the threshold that meets a stated false-positive budget, and report precision, recall, and a reliability diagram on a held-out test split.

### Cited Findings
- The phishing structural-feature study tuned its threshold on validation and reported test results, showing the recall-FPR trade-off explicitly — [IIETA](https://www.iieta.org/node/24288).
- DeltaPhish reports results at a fixed FP rate — [arXiv:1707.00317](https://arxiv.org/pdf/1707.00317).
- PhreshPhish argues that mislabeled samples distort false-positive rates, so label quality must be measured — [arXiv:2507.10854](https://arxiv.org/html/2507.10854v2).
- Reliability diagrams (DeGroot and Fienberg, 1983) compare predicted probability with empirical frequency per bin — cited via search summary, primary source not fetched. Gap: no URL verified.
- Guo et al. 2017 recommend temperature scaling as a simple first calibration step for neural networks — [arXiv:1706.04599](https://arxiv.org/abs/1706.04599).

### Inferences
- **[design proposal]** Procedure:
  1. Build a labeled set of at least 1,000 pages: positives (careers index pages, job-list pages, single-job pages) and hard negatives (company about pages, press pages, job-seeker advice, job-board aggregator homepages, SaaS pages with "careers" link, pages with only a newsletter form). Target at least 300 hard negatives.
  2. Split into train or validation and test (for example 50/50 stratified). Freeze the scoring rules before fitting.
  3. Fit Platt scaling (two parameters) on the validation split; use isotonic only if you have several thousand examples.
  4. Choose the threshold on validation at a false-positive budget, for example FPR at most 1%. With 300 negatives and zero errors, the 95% upper bound on FPR is about 1% (rule of three: 3/n). With fewer negatives, the budget cannot be shown reliably.
  5. Report on the test split: precision, recall, FPR, a reliability diagram with 10 equal-width bins, and expected calibration error (ECE, the binned gap between confidence and accuracy). ECE definition is from general knowledge; Guo et al. page fetched did not include the definition.
  6. Repeat with bootstrap confidence intervals and stratify by page type, portal (Greenhouse, Workday, custom), and language, since failures cluster.
  7. Re-check after every rule change and sample new pages from production logs monthly, because the false-positive rate drifts as sites change.
- Expect that a score tuned to 60% on one corpus will not match another corpus; treat the threshold as a corpus-specific calibration output.

### Gaps
- No published calibration numbers for careers-page detection were found.
- No primary source on hard-negative mining for this domain.

## Summary of design proposals (all unverified numbers)
- Families: path 0.20, hostname 0.15, ATS fingerprint 0.25, structured data 0.25, repeated cards 0.25, forms 0.15, title 0.10.
- Single-family cap 0.45; hostname-only cap 0.15; display needs at least two families each contributing at least 0.10.
- Display threshold starts at 0.60 on a calibrated score; calibrate with at least 1,000 labeled pages, FPR budget 1%, report precision, recall, and reliability.
- Visibility checks: aria-hidden, hidden, display, visibility, opacity, size, off-screen position, visible labels, innerText, dedupe and cap cards, JSON-LD must match visible text.

## Overall gaps
- Could not verify any published careers-page classifier with calibrated thresholds.
- Could not read the 2026 phishing fusion paper (arXiv:2606.21690).
- Simplify and LinkedIn detection mechanisms are not publicly documented.
- ATS host patterns come from third-party scraper docs only.
- Visibility and anti-spoof guidance is mostly practitioner blogs; no controlled benchmarks.
- The patent lead (US 20220253486, [Justia inventor page](https://patents.justia.com/inventor/parshu-kulkarni)) describes crawling and extracting job-listing URLs, not classifying a page's confidence; not reviewed in full.
