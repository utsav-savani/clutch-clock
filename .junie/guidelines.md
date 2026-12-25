# Junie guidelines for Clutch Clock

Clutch Clock is a 90-second booth aim trainer (Cloud9 x JetBrains hackathon, Category 3).

## Architecture rules
- `src/domain/` is pure TypeScript: no DOM, no `Date.now()`, no `Math.random()` (use `Rng`), no storage. Time comes in as `tick` events; side effects leave as `Effect` values.
- `src/app/` wires the domain to ports (`KeyValueStore`, `Clock`, `Bus`). It must stay testable with the in-memory adapters in `src/app/testing.ts`.
- `src/infra/` holds browser adapters (localStorage, BroadcastChannel, WebAudio, QR).
- `src/ui/` renders only. It reads `MachineView` and never changes game rules.

## Working agreement
- Test first: add or change a failing test in `tests/unit/` before changing `src/domain` or `src/app`.
- Keep `npm run check` green (typecheck, unit tests, build, Playwright e2e).
- The booth must work with no network: never add a runtime fetch, CDN font or analytics call.
- All assets must be original or CC0/OFL/MIT; list new ones in `ASSETS.md`.
- No personal data: initials only, never names or emails.
