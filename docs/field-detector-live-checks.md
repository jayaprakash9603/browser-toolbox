# Field detector: live checks before enabling field inventory

Status: **not run**. The feature flags in `src/core/jobDetection/featureFlags.ts` stay off
(`fieldInventory: false`, `stageCapture: false`) until every check below passes and the result
is recorded here.

The field research did not read any live application form. Netflix, Amazon and Microsoft
returned 404, and TCS and Infosys blocked the fetch. The field names and types used in the
label dictionary come from vendor API schemas (Greenhouse, Lever, Ashby) and the HTML autofill
spec. Workday and iCIMS attribute patterns are unconfirmed.

## Checks

| # | Check | Target | Pass condition |
|---|---|---|---|
| 1 | Record `autocomplete`, `type`, `name`, `label[for]`, `aria-*`, `data-automation-id`, `required` for each field | At least 3 Greenhouse, 2 Lever, 2 Ashby, 2 Workday, 1 iCIMS live apply pages | The label dictionary matches at least 90 percent of fields (proposed bar) |
| 2 | Compare live field names with the Greenhouse `questions` and Lever schemas | Greenhouse and Lever boards | Names agree; disagreements are logged as dictionary gaps |
| 3 | Confirm multi-step markers (step counter, progressbar, Next and Back, review page) | One Workday and one iCIMS flow | Stage boundaries detected in both |
| 4 | Check whether forms sit in iframes or shadow DOM | Each ATS above | Frame and shadow handling documented per ATS |
| 5 | Check whether JSON-LD appears in server HTML | ATS listing and detail pages | Documented; decides whether the server can fetch the posting |
| 6 | Visibility test in a real browser | Fixture pages with `display:none`, `aria-hidden`, off-screen fields | Hidden fields contribute zero |
| 7 | Canary leak test | Fixture forms filled with `CANARY-PW-123` | The canary appears in no outbound body and no stored row |
| 8 | Calibrate the 60 and 70 cut points | At least 1,000 labelled pages, at least 300 hard negatives | False-positive rate at or below 1 percent (see `server/scripts/calibrate_bands.py`) |

## How to run

1. Label pages in a CSV with `score` (0 to 100) and `label` (1 for a real job page, 0 otherwise).
2. From `server`, run `.venv\Scripts\python.exe scripts\calibrate_bands.py labelled.csv`.
3. The report must say `"calibrated": true` before any cut point changes.

## Result log

| Date | Check | Result | Notes |
|---|---|---|---|
| — | — | not run | — |
