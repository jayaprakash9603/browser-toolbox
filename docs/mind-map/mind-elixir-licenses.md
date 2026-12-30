# Mind Elixir license record

The Mind Map tool vendors a trimmed snapshot of Mind Elixir Core.

| Field | Value |
| --- | --- |
| Project | Mind Elixir Core (`mind-elixir` on npm) |
| Upstream | https://github.com/SSShooter/mind-elixir-core |
| Version | 6.1.0 (tag `v6.1.0`) |
| Commit | `afdc78618b881646aaaa6cb254780db0dff4fc0e` (verified equal to the tag) |
| License | MIT |
| License file | `vendor/mind-elixir/LICENSE` (copied verbatim from upstream) |
| Lock | `vendor/mind-elixir.lock.json` (sha256 over the snapshot files) |
| Receipt | `vendor/mind-elixir/SOURCE.txt` |

## Trimmed files

Not vendored (dev-only; they import katex, marked, or example data):

- `src/dev*.ts`, `src/dev*.css`
- `src/branchTests.ts`, `src/docs.ts`
- `src/exampleData/`

Everything else under `src/` is copied unchanged, including `src/viselect/` (the runtime selection library the core imports) and `package.json` (the core imports its version).

## Dependencies

The runtime core has no external npm dependencies. Its only non-relative import is `../package.json`, which is vendored.

## Refresh

Refresh only with `npm run mindelixir:sync -- --ref <tag-or-commit>`. Review the diff, re-run `npm run mindelixir:frozen`, and update this file with the new commit and any license change.
