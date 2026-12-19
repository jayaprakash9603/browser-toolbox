# Selector Studio — LetXPath license inventory

Upstream: [ortoniKC/LetXPath](https://github.com/ortoniKC/LetXPath). The pinned snapshot lives in `vendor/letxpath.lock.json`. Refresh it only with `npm run letxpath:sync -- --ref <ref>`.

| Component | Path | License | Notes |
|-----------|------|---------|-------|
| LetXPath core (locator logic, XPath and CSS builders, Cypress builder, POM templates, attribute priority) | `vendor/letxpath/**` | BSD-3-Clause, Copyright © 2020 Koushik Chatterjee | `vendor/letxpath/LICENSE` governs. Upstream `package.json` says `ISC`; treat that as upstream metadata drift |
| Playwright-derived selector code | `vendor/letxpath/app/src/playwright/{locatorGenerators,cssParser,selectorParser,stringUtils}.ts` | Apache-2.0, Microsoft Corporation | File headers kept verbatim in the vendored copy |
| CSS tokenizer | `vendor/letxpath/app/src/playwright/cssTokenizer.ts` | CC0 (tabatkins parse-css) | File header kept verbatim |
| Studio host glue and snippet ports | `src/letxpath-host/**` (overlay) | BSD-3-Clause, adapted from upstream | Each adapted file keeps the upstream notice in its header |
| Upstream branding | `vendor/letxpath/public/assets/*.png`, `vendor/letxpath/public/app/styles/*` | Upstream | Not used by the studio. Do not ship Ortoni logos in product UI |
| Upstream recorder, email testing, popup and option UI | `vendor/letxpath/app/src/record.ts`, `app/service_worker.ts`, `app/devtools/**`, `panel/**`, `option/**` | BSD-3-Clause | Out of scope for the core. Never imported by the studio |

## Not copied into the vendor snapshot

`.git`, `node_modules`, and the upstream `.gitignore`. The ignore file would hide vendored `.github` and `.vscode` files from this repo.

## Refresh checklist

1. `npm run letxpath:sync -- --ref master` (or a tag or commit SHA).
2. Review the `vendor/letxpath/**` diff and `vendor/letxpath.lock.json`. Confirm the Apache-2.0 and CC0 headers are still present.
3. `npm run letxpath:frozen`, then `npm run typecheck`.
4. Add a line to the changelog with the new `commit` from the lock file.
