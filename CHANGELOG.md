# Changelog

## 0.1.0 — 2026-12-25

- Full desktop DSH frontend entry for the Nexus iPhone App: `/nexus-app` → `/?frontend=stock`.
- Client module: Nexus-only desktop viewport, dedicated-mobile→stock upgrade, `nexusDsh` native bridge, Android-compatible `__DSH_MOBILE_NATIVE__`, blob downloads via `files.save.*`.
- Read-only metadata: `/api/nexus-dsh/capabilities`, `/api/nexus-dsh/instance` (explicit `auth: 'required'`).
- Verified in isolated DSH Desktop 0.3.0-rc.4; unit/protocol tests 7/7.
