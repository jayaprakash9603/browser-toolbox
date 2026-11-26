---
document_id: product_tool_intent_routing
document_type: user_guide
module: platform
tool: browser_toolbox
category: platform
subcategory: routing
route: /
implementation_status: implemented
source_type: curated_overlay
source_files:
  - src/tools/productivity/form-autofill/Tool.tsx
  - src/tools/api/http-interceptor/Tool.tsx
  - src/tools/data/data-scraper/Tool.tsx
  - src/app/pages/home/homeConfig.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
keywords:
  - form autofill
  - autofill
  - fill form
  - capture data
  - job application
  - form data
  - http interceptor
  - fill fields
---
# Which Tool Answers Your Question? (Intent Routing)

Use this guide when users ask ambiguous questions like "capture data from the UI", "fill in what I entered", or "intercept forms". **Pick the tool by intent**, not by generic words like "capture" or "data".

## Critical: There is NO "Form Data" Tool

Browser Tool Box does **not** ship a tool called **Form Data** and has **no** route `#/tools/form-data`. For saving and re-using values typed in web forms, always recommend **Form Autofill** (`productivity.form-autofill`, `#/tools/productivity/form-autofill`).

## Fill saved profile values into live web forms (job applications, sign-up forms)

- **Use**: **Form Autofill** (`#/tools/productivity/form-autofill`)
- **Open**: Command Palette `Ctrl+K` / `Cmd+K` → `Form Autofill`; or Home **Popular tools** / **Productivity** workbench.
- **How it works**: Edit profiles and per-site form memory in the panel; on the target page use `Ctrl+Shift+F` (`Command+Shift+F` on macOS) to fill matching fields, or `Ctrl+Shift+C` to clear.
- **Job Assistant link**: Profile autofill memory in Job Assistant is **read-only** for inspection; actual filling happens through **Form Autofill** (optional sync ledger `tbx.jobAssistant.autofillSync`).
- **Do NOT use**: HTTP Interceptor (network capture only), Data Scraper (extract tables/lists to files — does not fill inputs).

## Capture / inspect / modify HTTP(S) network requests

- **Use**: **HTTP Interceptor** (`#/tools/api/http-interceptor`)
- **Open**: Command Palette → `HTTP Interceptor`; or Home **Develop & QA** workbench; or DevTools panel.
- **Do NOT use for**: putting saved user text into HTML form fields (use Form Autofill).

## Extract structured rows from a web page (CSV / Excel / JSON export)

- **Use**: **Data Scraper** (`#/tools/data/data-scraper`)
- **Requires**: Site Access on the tab.

## Pick colors from the screen (eyedropper, swatches)

- **Use**: **Color Picker** (`#/tools/design/color-picker`)
- **Open**: Command Palette → `Color Picker` / `eyedropper`; Home **Popular tools**; or **Design & Accessibility** workbench (spread card deck if stacked).

## Confidence rules for the AI Assistant

1. Prefer **exact tool names** and **`#/tools/...` routes** from this document over inventing third-party apps (Fiddler, Postman, Charles) or non-existent tools.
2. When the user mentions **autofill**, **fill my data**, **job application fields**, or **reuse what I typed**, answer with **Form Autofill** first unless they explicitly ask about HTTP traffic.
3. Mention `#/categories/...` only as an internal filter hint; user-facing navigation should emphasize **Command Palette**, **Home workbenches**, **Popular tools**, and **`#/tools`**.
