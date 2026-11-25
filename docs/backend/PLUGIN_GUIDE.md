# Feature modules

A backend feature is a module in `server/app/modules/<id>/` plus, when it has UI, a contribution in
the extension. Both halves start dormant and can be removed by deleting their folders.

## Scaffold one

```bash
npm run new-feature -- interview_prep --name "Interview Prep"
# options: --category <extension category> --prefix ip_ --api interview-prep
#          --backend-only | --extension-only | --dry-run
```

The generator copies the reference module (`server/app/modules/example`) and its tests, adds
`modules.<id>.enabled: false` to `server/config/settings.yaml`, and creates
`src/features/<id>/{contribution.ts,Tool.tsx,i18n.ts}`. Enable the backend module with
`BT__MODULES__<ID>__ENABLED=true`; the extension tool appears only when the backend advertises the
module in its capability manifest.

## Backend module anatomy

```
app/modules/<id>/
  plugin.py        MODULE = <Name>Module(): metadata, settings model, register/start/stop
  api.py           the only thing other modules may import (service keys, public types)
  domain/          pure rules and entities: stdlib only
  application/     use cases and ports (Protocols); no adapters, no web or database frameworks
  adapters/        HTTP routers, persistence, external services
```

`ModuleInfo` declares:

| Field | Meaning |
| --- | --- |
| `id` | snake_case module id; also the config key and, by default, the manifest key |
| `requires` / `optional` | hard / soft dependencies by module id |
| `api_prefix` | routes mount at `/api/v1/<api_prefix>` |
| `table_prefix` | prefix for every table the module owns (`ja_`), with its own Alembic branch |
| `manifest_key` | capability manifest key when it differs from the id |
| `core` | platform modules that are always on |

Lifecycle: the loader discovers in-tree modules and installed packages (entry point group
`browser_toolbox.modules`), validates each enabled module's settings with its `settings_model`,
resolves the dependency graph and fails with every problem listed rather than starting a partial
set. `register` runs in dependency order, then `start`; `stop` runs in reverse. Installed but
disabled modules only contribute metadata, so keep heavy imports inside `register`.

Modules share functionality through:

- **Service keys** in `api.py` (`ServiceKey[Port]("<id>.thing")`) provided on the container.
- **Extension points** (`ExtensionPoint[T]`) owned by a platform module, e.g. AI tasks or chat
  tools; other modules call `ctx.contribute(point, item)`.

## Boundaries (checked by tests)

`server/tests/architecture/test_boundaries.py`:

- `app.core` never imports `app.modules`.
- `domain` imports no frameworks (FastAPI, SQLAlchemy, httpx, pydantic) and nothing from its
  module's `application`, `adapters`, `plugin` or `api`.
- `application` imports no frameworks and no adapters.
- A module imports another module only through `app.modules.<other>.api`, and only when `<other>`
  is in its `requires` or `optional`.
- No relative imports.

`tests/architecture-boundaries.test.ts` (extension):

- `src/core` does not import features, tools, app or modules (nine older imports are frozen in an
  allowlist that may only shrink).
- Availability, contributions and the backend transport are framework-free.
- Generic backend plumbing (`core/backend`, `core/features`, `features/backend`,
  `features/backend-sync`, `features/feature-host`, `features/ai-chat`) never imports a tool.
- Nothing outside a folder that ships `contribution.ts` imports from it.
- Content scripts never import backend credentials code.

## Extension contribution

`contribution.ts` is discovered by `src/modules/contributions.ts`; no other file references it.

```ts
export default defineFeature({
  id: 'interview_prep',
  version: '1',
  requires: { backend: true, auth: 'authenticated', featureFlag: 'interview_prep' },
  tools:
    import.meta.env.VITE_FEATURE_INTERVIEW_PREP === 'false'
      ? []
      : [defineTool({ /* ... */ loader: () => import('./Tool') })],
})
```

`defineFeature` rejects contributions without backend requirements and copies them onto every
tool, so nothing in a contribution can be visible without a connected backend that advertises the
module. Setting `VITE_FEATURE_<ID>=false` at build time removes the tool and its chunk.

## Removing a feature

1. Delete `server/app/modules/<id>/`, `server/tests/modules/<id>/` and its `modules.<id>` block.
2. Delete `src/features/<id>/` (or `src/tools/<category>/<tool>/`).
3. Nothing else references them; lint, typecheck and both test suites stay green.
