# Tech Stack live validation log

Fixture tests prove rule syntax and matcher wiring. They do not prove fingerprints against production sites.

## Sampling protocol

1. Pick the top five authored technologies per internal shard group.
2. Open a site known to use the technology from public documentation.
3. Run a normal scan, then **Deep scan** with cookies and site access granted.
4. Record hit name, confidence, and primary evidence channel.

## Results

| Date | Technology | URL | Normal scan | Deep scan | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-22 | Pending | — | — | — | Run samples locally; do not commit captured page payloads. |

## Licensing note

Technology names and categories in `catalog/inventory.json` were taken from an installed Wappalyzer package for inventory alignment only. Fingerprints in `catalog/shards` are synthesized or independently maintained; confirm upstream license before store submission.