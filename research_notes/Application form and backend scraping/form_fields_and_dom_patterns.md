# Job Application Form Fields and DOM Patterns

Research date: 2026-12-01. Scope: job detail pages, application forms, wizard markers, and field-detection signals.

**Coverage caveat (read first):** The brief asked for at least 10 live careers sites with DOM inspection of detail and apply pages. This was not achieved. Live pages were read for only 4 sites, and only at the job-list level. No live application form was read for any site. Most field-level findings below come from public ATS API schemas and the HTML autocomplete spec, not from live DOM. Treat the DOM-level claims as inferences until verified in a browser. Sites that could not be checked are listed in the Gaps section of each question.

---

## Q1. Which fields appear on almost every application form?

### Takeaway
ATS public schemas show name, email, and a resume upload as the minimum shared core. Phone, LinkedIn/URLs, location, and custom questions are common but vary per employer. Work authorization, sponsorship, education, and years of experience are employer-configured custom questions, not a fixed core; no source confirmed them as universal.

### Cited Findings
- Lever's postings API documents the application POST with name and email as required, and phone, org (current company), urls, and comments as optional; resume is accepted only as a file in multipart form — [Lever postings-api](https://github.com/lever/postings-api)
- Greenhouse's Job Board API returns application questions as `questions[]`, each with `label`, `required`, and `fields[]` (each with `name` and `type`). Field types include `input_text`, `textarea`, `input_file`, `input_hidden`, `multi_value_single_select`, and `multi_value_multi_select`. Resume may be a file upload or resume text, and at least one must be filled when required — [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html) (fetched via redirect from developers.greenhouse.io)
- Greenhouse also returns `location_questions` (with hidden latitude/longitude inputs) when location is optional or required — [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- Greenhouse's API does not validate required fields on submission, so clients must validate — [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- Kombo's unified Workday connector accepts name, email, phone, a generic social-links URL (LinkedIn not named), location (city, country, street, ZIP), and attachments. It does not list work authorization, sponsorship, or education as standard fields — [Kombo Workday connector](https://docs.kombo.dev/ats/connectors/workday.md)
- Ashby's public posting API documents job fields only (title, location, department, employmentType, description, applyUrl, isListed). It does not document an application form schema — [Ashby public job posting API](https://developers.ashbyhq.com/docs/public-job-posting-api)

### Inferences
- The reliable shared core is: first/last name (or full name), email, phone, resume upload. Lever's required pair (name, email) matches this.
- LinkedIn, website, and location are common but are probably configured per employer. Greenhouse's `questions[]` mechanism suggests custom questions are the norm for work authorization, sponsorship, and years of experience.
- Education is often a repeatable section (school, degree, dates) in Workday-style forms; no source here confirmed the exact structure.

### Gaps
- Live Greenhouse, Lever, Ashby, Workday, SmartRecruiters, and iCIMS application forms were not read. Prevalence of each field across real forms is therefore unmeasured.
- Greenhouse's live `boards.greenhouse.io` pages were not reached directly; a fetch of stripe.com's board returned a redirect to stripe.com/jobs/search, which is a company-hosted page, not a Greenhouse form.
- The Lever netflix board (jobs.lever.co/netflix) returned HTTP 404 at fetch time. Netflix's own jobs.netflix.com/search also returned 404 (wrong path or blocked).

---

## Q2. Which fields are sensitive or demographic, and must never be auto-filled or stored?

### Takeaway
Greenhouse separates demographic and EEOC/compliance questions into their own structures (`demographic_questions`, `compliance`), which marks them as optional and distinct from core fields. Treat gender, race/ethnicity, veteran status, disability, date of birth, and government IDs as never auto-filled and never stored by the extension.

### Cited Findings
- Greenhouse returns `demographic_questions` only for organizations using Greenhouse Inclusion. Its questions are optional for the candidate, with `answer_options[]` including a free-form option — [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- Greenhouse returns a separate `compliance` array for government-contractor posts with EEOC questions enabled — [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- Kombo states EEO questions are added only to US jobs and only when enabled by the customer; jobs without a country get none — [Kombo Workday connector](https://docs.kombo.dev/ats/connectors/workday.md)
- The HTML spec says `autocomplete="off"` is meant for sensitive data and single-use values; user agents should not remember or offer past values for such controls — [WHATWG HTML, autofill](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html)

### Inferences
- Demographic and EEOC blocks should be detected by container/label and skipped, not filled from stored profile data.
- SSN, passport, bank, and date-of-birth fields (where present) fall under the same rule. The HTML spec lists `bday` and `sex` as autofill tokens, which means browsers may fill them; the extension should override this.

### Gaps
- The exact EEO category labels in live forms (gender, race, veteran, disability) were not extracted from a live page. The categories are taken from the research brief, not from a fetched schema.
- No source tested whether Workday or iCIMS demographic blocks use distinct DOM markers.

---

## Q3. What DOM patterns identify each field reliably?

### Takeaway
The stable signals are the HTML `autocomplete` token (defined by spec), `type` (email, tel, file), and the visible `<label for>` text. ATS vendors add their own attributes (Workday `data-automation-id`, and `aria-label`), but no source here documented their values, so they should be treated as fragile. Required markers were not confirmed on any live page.

### Cited Findings
- The HTML autofill spec defines field-name tokens such as `name`, `given-name`, `family-name`, `email`, `tel` (with sub-tokens like `tel-national`), `street-address`, `address-line1`, `postal-code`, `country`, `url`, `bday`, and `sex`. Optional section and shipping/billing prefixes are allowed; `on` and `off` are standalone values — [WHATWG HTML, autofill](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html)
- Workday's controls carry `data-automation-id`, `data-uxi-element-id`, and `data-uxi-widget-type` attributes, and `aria-label` and `role` may also be used. No official list of Workday application field IDs was found; a search returned only tooling guides — [Nexthink Workday element selectors](https://docs.nexthink.com/platform/user-guide/adopt/guide-creation-and-management-from-nexthink-applications/configuring-adoption-settings/use-case-element-selectors-for-workday)
- iCIMS states that each question on a talent-network sign-up form keeps the field type of its matching Add Candidate field, and that standard labels are translated while custom labels are not — [iCIMS community: talent network forms](https://community.icims.com/articles/Knowledge/Adding-Talent-Network-Sign-Up-Forms-to-Your-Career-Site-Using-iCIMS-Candidate-Relationship-Management). Apply workflows are described as question sets organized into stages — same source family (iCIMS developer docs, not fetched directly).
- A vendor guide (JobWizard) says iCIMS autofill extensions struggle with unusual labels and layout differences, so label-based matching alone is unreliable. This is a vendor claim with no independent verification — [JobWizard iCIMS guide](https://jobwizard.ai/blog/icims-autofill-guide-every-field-answered-faster)
- Greenhouse and Lever API field `name` values are the POST keys, which is useful for matching only if the extension sees the same name attributes on the live form — [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html), [Lever postings-api](https://github.com/lever/postings-api)

### Inferences (recommended detector signal priority)
1. `autocomplete` token (most reliable when present)
2. `input type` (email, tel, file, hidden)
3. `<label for>` or `aria-labelledby` text, normalized and matched against a label dictionary
4. ATS-specific attributes (`data-automation-id`, `name` patterns like Greenhouse `question_<id>`, Lever `name`/`email`/`phone`/`resume`), used only when the host is a known ATS
5. Required markers: `required`, `aria-required="true"`, or a visible asterisk. Not verified on live pages.

### Gaps
- No live DOM sample was checked, so the attribute patterns and required markers above are not confirmed in production HTML.
- Whether ATS-embedded forms use iframes or shadow DOM was not verified. The brief asked for this; no source answered it.

---

## Q4. How do multi-step applications mark their stages?

### Takeaway
No live multi-step wizard was inspected. The only documented stage concepts are iCIMS apply workflows (question sets in stages) and Kombo's note that Workday stage moves follow a business process. Step counters, progress bars, and URL changes remain unverified.

### Cited Findings
- iCIMS apply workflows are sets of questions organized into stages, with labels by locale — [iCIMS developer docs, via iCIMS community family](https://community.icims.com/articles/Knowledge/Adding-Talent-Network-Sign-Up-Forms-to-Your-Career-Site-Using-iCIMS-Candidate-Relationship-Management) (stage concept only)
- Workday stage moves follow Workday's business process; invalid stages return the list of valid options — [Kombo Workday connector](https://docs.kombo.dev/ats/connectors/workday.md)
- The Visa SmartRecruiters board fetched showed an empty state with no application form, so its wizard markers could not be assessed — [SmartRecruiters, Visa](https://careers.smartrecruiters.com/Visa/)

### Inferences
- Detect multi-step flows by combining: a "step X of Y" text or numbered list, a progressbar role or element, Next/Back/Continue/Review buttons, and a final review page with an Edit link per section. These are standard patterns but not confirmed on the ATS sites in scope.
- Track stage changes with DOM mutation observers on the form container plus URL changes (ATS apply URLs often include `/apply` or `/application` paths).

### Gaps
- No live wizard (Workday, iCIMS, Greenhouse multi-page, or Lever) was inspected. Step-counter markup, progress components, and URL-per-stage behavior are unverified.

---

## Q5. How do ATS-embedded forms (iframes, shadow DOM, JS-rendered forms) differ from native forms?

### Takeaway
No source here verified iframe, shadow DOM, or JS-rendering behavior for specific ATSs. The Visa SmartRecruiters and Google Careers pages returned partial or empty static content, which suggests JS rendering on those sites, but this was not proven.

### Cited Findings
- Visa's SmartRecruiters board returned navigation, search, and an empty-state message ("No job postings are currently available") with no listings in static text — [SmartRecruiters, Visa](https://careers.smartrecruiters.com/Visa/). Whether listings load client-side was not confirmed.
- Google's careers results page returned only header and navigation text, with icon-font ligature labels, so the job list is probably client-rendered — [Google Careers](https://www.google.com/about/careers/applications/jobs/results/) (inference only)
- Apple's search page is a repeated job-card list with "Submit Resume" text and no visible apply URL — [Apple Jobs search](https://jobs.apple.com/en-us/search). Whether this is server-rendered was not confirmed.

### Inferences
- Plan for both: static HTML first, and a MutationObserver fallback for JS-rendered forms.
- Form detection should not assume a single `<form>` element; ATS forms may be split or inside iframes. Test each target on a live page.

### Gaps
- Not verified: iframe embedding for Greenhouse, Lever, or Ashby hosted forms; shadow DOM use by any ATS; Workday's rendering model.

---

## Q6. Which elements mark the job description, responsibilities, requirements, location, employment type, and job id on detail pages?

### Takeaway
The ATS public APIs give the cleanest field names: Greenhouse (`title`, `location.name`, `content`, `departments`, `offices`, `id`, `absolute_url`), Lever (`text`, `categories.location/team/commitment`, `lists[]` for requirement/benefit sections, `descriptionPlain`, `hostedUrl`, `applyUrl`), and Ashby (`title`, `location`, `department`, `employmentType`, `descriptionPlain`, `applyUrl`). Live page DOM markers were not verified.

### Cited Findings
- Greenhouse job object: `id`, `internal_job_id`, `title`, `requisition_id`, `location.name`, `absolute_url`, plus `content`, `departments`, `offices` with `content=true` — [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- Lever posting: `id`, `text`, `categories` (location, commitment, team, department, allLocations), `description`/`descriptionPlain`, `lists` (named sections such as requirements or benefits, each with HTML content), `hostedUrl`, `applyUrl` — [Lever postings-api](https://github.com/lever/postings-api)
- Ashby posting: `title`, `location`, `secondaryLocations`, `department`, `employmentType` (FullTime, PartTime, Intern, Contract, Temporary), `descriptionPlain`, `descriptionHtml`, `applyUrl`, `publishedAt`, `isListed` — [Ashby public job posting API](https://developers.ashbyhq.com/docs/public-job-posting-api)
- Apple job cards include a team and date line, a "Location" label, "Role Number" (job id), and a link to `/en-us/details/{id}/{slug}` — [Apple Jobs search](https://jobs.apple.com/en-us/search)
- Stripe job cards link to `/careers/listing/{slug}/{job-id}` and show title, team, and location; the same title and ID repeat per location — [Stripe careers search](https://stripe.com/jobs/search)

### Inferences
- Job id: the URL segment (Stripe, Apple) or an explicit "Role Number" label (Apple) is the most reliable extraction point; API IDs are better where an API exists.
- Requirements and responsibilities are usually separate headed sections or Lever `lists[]` entries. Match by heading text rather than by fixed class names.

### Gaps
- Live detail pages were not read for any site. Stripe, Apple, and Google were read only at search/list level.

---

## Sites checked and status

| Site | Type | Outcome |
|---|---|---|
| Greenhouse API docs | ATS vendor docs | Read (docs.greenhouse.io, after 301) |
| Lever postings API | ATS vendor docs | Read (GitHub repo) |
| Ashby public API | ATS vendor docs | Read; no form schema documented |
| Kombo Workday connector | Unified ATS docs | Read; Workday field list at unified level |
| Stripe careers | Company-hosted | Read at list level (stripe.com/jobs/search); apply flow not confirmed |
| Apple jobs | Company-hosted | Read at list level; detail not confirmed |
| Google careers | Company-hosted | Partial read (header/nav only); job list not visible |
| Visa (SmartRecruiters) | ATS-hosted | Read; empty state, no listings in static text |
| Netflix (jobs.netflix.com/search, jobs.lever.co/netflix) | Company + Lever | HTTP 404 at fetch time |
| Amazon (amazon.jobs job 2900000) | Company-hosted | HTTP 404 (URL probably stale) |
| Microsoft (careers.microsoft.com v2 search) | Company-hosted | 404 page |
| TCS (tcs.com/careers/india) | Company-hosted | HTTP 403 (blocked) |
| Infosys (infosys.com/careers.html) | Company-hosted | HTTP 403 (blocked) |
| SAP, Salesforce, Netflix detail, Ashby board, Workday tenant, iCIMS tenant | Various | Not fetched; no live tenant URL was verified |

Net result: 4 careers sites read at list level, 0 application forms read live. The 10-site live-DOM requirement was not met.

---

## Recommended next steps for the team
1. Open 10 live boards in a browser (not WebFetch) on the detail and apply pages, and record `autocomplete`, `type`, `name`, `label[for]`, `aria-*`, `data-automation-id`, and `required` per field. Use at least 3 Greenhouse, 2 Lever, 2 Ashby, 2 Workday, and 1 iCIMS tenant.
2. Build the label dictionary from the Greenhouse and Lever API schemas (these are the only verified field-name lists here), then validate it against those live pages.
3. Hard-exclude demographic/EEOC blocks, IDs, and any field with `autocomplete="off"` from fill and storage.
4. Confirm multi-step markers (step counter, progressbar, Next/Back, review page) on at least one Workday and one iCIMS flow before writing stage detection.

## Sources
- [WHATWG HTML: autofill / form control infrastructure](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html)
- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- [Lever postings API](https://github.com/lever/postings-api)
- [Ashby public job posting API](https://developers.ashbyhq.com/docs/public-job-posting-api)
- [Kombo Workday connector](https://docs.kombo.dev/ats/connectors/workday.md)
- [Nexthink Workday element selectors](https://docs.nexthink.com/platform/user-guide/adopt/guide-creation-and-management-from-nexthink-applications/configuring-adoption-settings/use-case-element-selectors-for-workday)
- [iCIMS community: talent network forms](https://community.icims.com/articles/Knowledge/Adding-Talent-Network-Sign-Up-Forms-to-Your-Career-Site-Using-iCIMS-Candidate-Relationship-Management)
- [JobWizard iCIMS guide (vendor claims, low weight)](https://jobwizard.ai/blog/icims-autofill-guide-every-field-answered-faster)
- [Stripe careers search](https://stripe.com/jobs/search)
- [Apple Jobs search](https://jobs.apple.com/en-us/search)
- [Google Careers results (partial)](https://www.google.com/about/careers/applications/jobs/results/)
- [SmartRecruiters, Visa board](https://careers.smartrecruiters.com/Visa/)
