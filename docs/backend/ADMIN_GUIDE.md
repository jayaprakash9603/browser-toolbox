# Administrator guide

## Bootstrap the first admin

Never commit credentials. Use the CLI once per deployment:

```bash
cd server
uv run python -m app.cli admin bootstrap --email you@example.com
# or: BT_BOOTSTRAP_ADMIN_EMAIL + BT_BOOTSTRAP_ADMIN_TOKEN in the environment
```

Sign in, complete any forced password change, then call `POST /api/v1/auth/step-up` before
destructive admin actions.

## Console surfaces

- **HTTP:** `/api/v1/admin/*` (users, modules, feature flags, runtime config, platform health,
  audit log). Permission names are documented on each route (`users.manage`, `audit.read`, …).
- **Extension (Phase 2):** `/admin` in the side panel mirrors the same capabilities when the backend
  module `admin` is enabled.

## Safe operations

- The service refuses to suspend or demote the last active administrator.
- Suspension and deletion revoke all sessions immediately.
- Runtime config patches are versioned; roll back to a known revision if a change misbehaves.