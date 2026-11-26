---
document_id: tool_calculators_base_converter
document_type: tool_documentation
module: calculators
tool: calculators.base-converter
tool_name: Number Base Converter
category: calculators
subcategory: calculators
route: /tools/calculators/base-converter
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/calculators/registry.ts
  - src/tools/calculators/base-converter/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Number Base Converter (`calculators.base-converter`)

## Tool Identity
- **Tool ID**: `calculators.base-converter`
- **Tool Name**: Number Base Converter
- **Category**: Calculators (`calculators`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/calculators/base-converter`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/calculators/base-converter/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Number Bases" inside workspace `data.universal-converter` (views: Data Formats [`data.universal-converter`], Units [`calculators.unit-converter`], Number Bases [`calculators.base-converter`])
- **Search Keywords & Aliases**: base converter, binary converter, hex to decimal, decimal to binary, number base, base, binary, octal, decimal, hexadecimal, hex, bits

## What It Does & Functionality
Convert between binary, octal, decimal and hexadecimal with bit view.

- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Number Base Converter** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Number Bases** tab inside the **Universal Converter** workspace (`#/tools/data/universal-converter`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Number Base Converter`, `base converter`, `binary converter`, `base`, `binary`); or the direct tool route `#/tools/calculators/base-converter`; or **All Tools** (`#/tools`) and filter by **Calculators** (prefer this over raw category hash URLs).
3. Provide or paste your input into the available controls (e.g., "255").

## Frontend Implementation
- **Files in Tool Directory (1, ~53 LOC)**: `src/tools/calculators/base-converter/Tool.tsx`
- **Inputs / Form Controls**: 255
- **Core Dependencies**: `@/core/engines/base`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/calculators/base-converter`.

## Related Tools & Documents
- **Related Tools**: Universal Converter (`data.universal-converter`, `#/tools/data/universal-converter`), Unit Converter (`calculators.unit-converter`, `#/tools/calculators/unit-converter`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
