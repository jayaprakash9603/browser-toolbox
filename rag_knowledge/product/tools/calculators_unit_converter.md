---
document_id: tool_calculators_unit_converter
document_type: tool_documentation
module: calculators
tool: calculators.unit-converter
tool_name: Unit Converter
category: calculators
subcategory: calculators
route: /tools/calculators/unit-converter
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/calculators/registry.ts
  - src/tools/calculators/unit-converter/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Unit Converter (`calculators.unit-converter`)

## Tool Identity
- **Tool ID**: `calculators.unit-converter`
- **Tool Name**: Unit Converter
- **Category**: Calculators (`calculators`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/calculators/unit-converter`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/calculators/unit-converter/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Units" inside workspace `data.universal-converter` (views: Data Formats [`data.universal-converter`], Units [`calculators.unit-converter`], Number Bases [`calculators.base-converter`])
- **Search Keywords & Aliases**: unit converter, convert units, kg to lb, km to miles, celsius to fahrenheit, mb to gb, unit, convert, length, weight, temperature, data, speed, volume

## What It Does & Functionality
Convert length, weight, temperature, data, speed and more.

- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Unit Converter** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Units** tab inside the **Universal Converter** workspace (`#/tools/data/universal-converter`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Unit Converter`, `unit converter`, `convert units`, `unit`, `convert`); or the direct tool route `#/tools/calculators/unit-converter`; or **All Tools** (`#/tools`) and filter by **Calculators** (prefer this over raw category hash URLs).

## Frontend Implementation
- **Files in Tool Directory (1, ~125 LOC)**: `src/tools/calculators/unit-converter/Tool.tsx`
- **Core Dependencies**: `@/core/engines/unit`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/calculators/unit-converter`.

## Related Tools & Documents
- **Related Tools**: Universal Converter (`data.universal-converter`, `#/tools/data/universal-converter`), Number Base Converter (`calculators.base-converter`, `#/tools/calculators/base-converter`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
