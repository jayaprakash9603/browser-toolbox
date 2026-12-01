# URL and Hostname Signals for Careers and Job-List Pages

Research date context: 2026. Coverage is partial. Only about 12 company or vendor pages were checked live, and several vendor facts rest on third-party scraper docs. Unverified items are listed under Gaps.

## Key Question 1: Which hostname and path patterns are most reliable, and which are ambiguous?

### Takeaway
ATS-hosted board hostnames (boards.greenhouse.io, jobs.lever.co, jobs.ashbyhq.com, *.myworkdayjobs.com) are strong signals of a job list or posting, because the vendor's only public product is job pages. Company-owned hostnames and paths (careers., /careers, /jobs) are weak on their own: they are often landing pages that mix brand content with a search entry point.

### Cited Findings
- Google's JobPosting guidance says markup belongs on single-job pages and not on pages that list jobs, so a list URL is not a posting URL. — [Google Search Central, JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Greenhouse's API returns `absolute_url` values in the form `https://boards.greenhouse.io/{company}/jobs/{id}`. — [Greenhouse Job Board API docs](https://docs.greenhouse.io/job-board.html) (fetched; the docs redirect from developers.greenhouse.io)
- Greenhouse's public API base is `boards-api.greenhouse.io/v1/boards/{board_token}`, with `/jobs` for the list and `/jobs/{job_id}` for a single job. — [Greenhouse Job Board API docs](https://docs.greenhouse.io/job-board.html)
- Ashby's public API is `GET api.ashbyhq.com/posting-api/job-board/{JOB_BOARD_NAME}`. The board name is the last path segment of `jobs.ashbyhq.com/<name>`. — [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api)
- Ashby job objects include `jobUrl` (Ashby-hosted page), `applyUrl`, and `isListed` (false means reachable only by direct link). The docs list no job `id` field. — [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api)
- Lever-hosted boards use `jobs.lever.co/{site_slug}`, with posting pages at `jobs.lever.co/{slug}/{uuid}` and an apply page at the posting path plus `/apply`. Some EU accounts use `jobs.eu.lever.co` and `api.eu.lever.co`. These are reported by third-party scraper docs, not Lever's own docs. — [Apify Lever scraper docs (secondary)](https://apify.com/ucchiii/lever-jobs.md); [Lever public postings API (secondary, dev.to)](https://dev.to/zsevic/integration-with-lever-public-jobs-api-2mnn)
- Workday tenant sites follow `https://<tenant>.wd<N>.myworkdayjobs.com/<site>`, with an optional locale segment (for example `/en-US/`). Example from third-party docs: `salesforce.wd12.myworkdayjobs.com/External_Career_Site`. Some sites use `myworkdaysite.com/recruiting/<company>/<site>`. — [Apify Workday scraper docs (secondary)](https://apify.com/usestring/workday-jobs)
- Apple's job search is at `jobs.apple.com/en-us/search`, and posting pages are `/en-us/details/{numericId}/{title-slug}`. The search page is a results list with about 20 items per page, a "Refine by" filter panel, and a count ("600+ Results"). — [Apple Careers search](https://jobs.apple.com/en-us/search) (fetched)
- Amazon's `www.amazon.jobs/en/` is a landing page: a marketing headline, a "Learn about working at Amazon" link, and category/location browse links (`/en/job_categories`, `/en/locations`). It has no search box or listings on the fetched page. — [Amazon Jobs](https://www.amazon.jobs/en/) (fetched)
- Shopify's `shopify.com/careers` is a hybrid page: brand content plus an embedded list of 113 roles with Discipline and Location filters, "Load more" pagination, and detail pages at `/careers/{role-slug}_{uuid}`. — [Shopify Careers](https://www.shopify.com/careers) (fetched)
- Stripe's `stripe.com/jobs` is a brand landing page. Its only route to listings is an "Open roles" button to `/in/careers/search`. No job detail links appear on the landing page. — [Stripe Jobs](https://www.stripe.com/jobs) (fetched)
- Google's `careers.google.com/jobs/results/` 301-redirects to `www.google.com/about/careers/applications/jobs/results/`. The redirected page is titled "Search Jobs — Google Careers" but the extracted text showed no listings, so this is a landing page or a truncated result. — [Google Careers, Search Jobs](https://www.google.com/about/careers/applications/jobs/results/) (fetched; content truncated)
- Microsoft: `jobs.careers.microsoft.com/global/en/search` 301-redirects to `apply.careers.microsoft.com/careers`. I did not fetch the redirected page. `www.microsoft.com/en-us/careers` returned 404 at the tested URL. — [Microsoft Careers](https://apply.careers.microsoft.com/careers) (redirect seen, not read)

### Inferences
- Hostname classes, from most to least reliable for "this page is a job list or posting":
  1. ATS-owned board hosts with a company slug: `jobs.lever.co/{slug}`, `jobs.ashbyhq.com/{slug}`, `boards.greenhouse.io/{slug}`, `*.myworkdayjobs.com/{site}`, `jobs.smartrecruiters.com/{Company}` (pattern not verified live). Still need a path check, because the root of a board can be a landing page.
  2. Company-owned job-search hosts or paths with a job-detail child pattern (`/en-us/details/{id}`, `/careers/{slug}_{uuid}`, `/jobs/results/{id}`). These are reliable once a detail pattern is seen.
  3. Generic `careers.` or `jobs.` subdomain on a company domain: ambiguous. Apple and Microsoft-style hosts can be lists, while Google's and Stripe's can be brand landing pages.
  4. `/careers`, `/jobs`, `/open-positions` on the main domain: weak. These routinely hold landing pages, culture content, or a link out to an ATS.
- A careers subdomain or path alone does not separate a list from a brand page. The page body or an API call is needed.
- The same company can split across hosts, with the landing page on the company domain and the list on an ATS host (Stripe links to `/in/careers/search`; Shopify embeds its list on the same host).

### Gaps
- Only one live Microsoft host was redirected, and the target was not read. Whether `apply.careers.microsoft.com` is a list is unverified.
- Google's redirected page was truncated, so its full list-versus-landing status is not confirmed.
- Amazon's search URL pattern (`/en/search`) was not confirmed; no listing links were visible on the landing page.
- No iCIMS, SmartRecruiters, or Taleo pages were checked live. Their URL formats are in Key Question 2's gaps.

## Key Question 2: Do big ATS platforms expose stable identifiers in URL, HTML, or meta tags (JSON-LD JobPosting, og tags, job ID patterns)?

### Takeaway
Most ATS platforms expose a stable numeric or UUID job ID in the path and a public JSON API keyed by a board token or slug. Whether their HTML includes JSON-LD JobPosting is not confirmed for any vendor in this run. Google's JobPosting rules are the only verified source for that markup.

### Cited Findings
- Google's JobPosting properties include `title`, `description` (HTML, must not equal title), `datePosted`, `hiringOrganization`, `jobLocation`, and optional `identifier` and `validThrough`. Expired postings must be removed, or given a past `validThrough`, or return 404/410. — [Google Search Central, JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Schema.org defines JobPosting as a single job opening, with properties `title`, `description`, `datePosted`, `hiringOrganization`, `jobLocation`, `validThrough`, and `identifier`. The page does not say which are required. — [schema.org JobPosting](https://schema.org/JobPosting)
- Greenhouse job objects carry `id`, `internal_job_id` (null for prospect posts), `absolute_url`, `location.name`, `updated_at`, and `content` (with `?content=true`). — [Greenhouse Job Board API docs](https://docs.greenhouse.io/job-board.html)
- Ashby job objects carry `publishedAt`, `jobUrl`, `applyUrl`, `workplaceType`, `employmentType` (for example "FullTime"), `descriptionHtml`, and `isListed`. The public response has no per-job `id`. — [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api)
- Apple's detail URLs embed a numeric ID (`/details/114438158/...`) and sometimes a role-number suffix (`-0836`). — [Apple Careers search](https://jobs.apple.com/en-us/search) (fetched)
- Shopify's detail URLs end in a UUID after the slug (`/careers/{slug}_{uuid}`). — [Shopify Careers](https://www.shopify.com/careers) (fetched)

### Inferences
- Greenhouse and Ashby have clean API identifiers, so a detector can match the board host plus its API rather than scraping HTML. For Ashby, the job's own URL is the identifier because no `id` is exposed.
- A detail-page detector can look for an ID pattern in the path (numeric ID, UUID, or role-number suffix) combined with a single-job title and apply control. This is an inference from the patterns above, not a verified rule across vendors.
- JSON-LD JobPosting presence on a page is a strong single-job signal. Its absence proves nothing, since vendors may not emit it.

### Gaps
- Whether Greenhouse, Lever, Ashby, Workday, SmartRecruiters, or iCIMS emit JSON-LD JobPosting in their public HTML was not verified. Vendor docs for this were not reached. Test by viewing source on a live board.
- Open Graph and meta tag patterns per vendor were not verified.
- Workday's public JSON endpoint (`/wday/cxs/<tenant>/<site>/jobs`) comes from third-party scraper docs, which say it was not verified against a live site. Treat as unconfirmed.
- Lever's own help article was not readable (the fetch returned 404), so Lever's URL formats rest on secondary sources.
- SmartRecruiters' developer documentation was not reached (redirect and 404), so its posting API and URL patterns are unverified.

## Key Question 3: Does a careers subdomain alone ever mean a brand page rather than a job search?

### Takeaway
Yes. Careers subdomains and paths can be brand pages. Google's and Stripe's careers pages are landing pages with a single route to listings. The Microsoft case the question raises (search box and "Find jobs" plus brand content) could not be verified, since the relevant page was only seen as a redirect.

### Cited Findings
- Amazon's careers landing page has marketing copy, category and location browse links, and no listings or search form on the fetched page. — [Amazon Jobs](https://www.amazon.jobs/en/) (fetched)
- Stripe's "Jobs" page is marketing content with a single "Open roles" link to `/in/careers/search`. — [Stripe Jobs](https://www.stripe.com/jobs) (fetched)
- Google's "Search Jobs" page at `google.com/about/careers/applications/jobs/results/` showed no listings in the extracted text (truncated). — [Google Careers](https://www.google.com/about/careers/applications/jobs/results/) (fetched)
- Shopify's careers page mixes brand content with a 113-role list and filters on the same URL. — [Shopify Careers](https://www.shopify.com/careers) (fetched)

### Inferences
- A careers-hosted page with a search input or filter control plus a result count is a list. A page with a single "Open roles" link or category browse links is a landing page.
- Brand content plus an embedded list is a hybrid. Classify as list-bearing, but do not treat the whole page as a posting.
- Presence of a search box alone is weak. Many brand pages include one.

### Gaps
- Microsoft's current careers page was not read. Its claimed structure (search box, "Find jobs", brand content) is therefore not verified here.

## Key Question 4: What counts as a job-list page vs a single job-detail page vs a careers landing page?

### Takeaway
Three page types, each with a distinct structural test: a landing page has navigation and brand copy with at most one route to jobs; a list has repeated job items, filters, and pagination or a count; a detail page has one job's title, description, location, and an apply control. Google's JobPosting rules treat only the detail page as valid for JobPosting markup.

### Cited Findings
- Google says JobPosting markup belongs on the most specific page for a single job, and not on pages that list jobs or search results. — [Google Search Central, JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Apple's search list shows a result count, sort control, "Refine by" filters, and about 20 items per page, each linking to `/details/{id}`. — [Apple Careers search](https://jobs.apple.com/en-us/search) (fetched)
- Shopify's landing page embeds a filterable list with a "Load more" control. — [Shopify Careers](https://www.shopify.com/careers) (fetched)
- Greenhouse and Ashby expose list and single-job API endpoints (`/jobs` vs `/jobs/{id}`; `job-board/{name}` returns a list, with each job's `jobUrl`). — [Greenhouse docs](https://docs.greenhouse.io/job-board.html); [Ashby docs](https://developers.ashbyhq.com/docs/public-job-posting-api)

### Inferences
- Structural checklist for classifying a live page:
  - Detail: single title in the main heading, a description block, one location, an apply button or link, and optionally JSON-LD JobPosting. URL usually ends with a job ID or slug.
  - List: many repeated job-title links, a result count or pagination ("Load more", page numbers), filter controls (location, team, keyword), and a sort control.
  - Landing: navigation, marketing or culture sections, at most one link to a list ("Open roles", "View jobs"), no repeated job items.
- The URL alone can rank candidates, but the page's repeated-item count and filter controls are needed to confirm a list.

### Gaps
- No quantitative rule (for example, a threshold on repeated items) was validated across sites. The checklist above is an inference from six pages.

## Sources checked and status

| Source | Status |
|---|---|
| Google JobPosting docs | Read |
| schema.org JobPosting | Read (summary only; required fields not stated) |
| Greenhouse Job Board API | Read |
| Ashby public job posting API | Read |
| Apple Careers search | Read |
| Amazon Jobs landing | Read |
| Shopify careers | Read |
| Stripe jobs | Read |
| Google Careers (redirected) | Read, truncated |
| Lever (jobs.lever.co, API) | Third-party only; Lever help article 404 |
| Workday (myworkdayjobs.com) | Third-party only |
| SmartRecruiters | Not verified (404/redirect) |
| iCIMS | Not checked |
| Microsoft careers | Redirect seen, not read; main www page 404 |
| Netflix, Spotify, and other large non-tech employers | Not checked |

Note: The target count of 15 or more large companies across industries and countries was not reached. About 6 companies (Apple, Amazon, Google, Microsoft, Shopify, Stripe) were checked live, and the ATS vendors were checked via API docs or third-party docs.
