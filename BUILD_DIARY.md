# Build diary

A dated log of what was built, with which tool, and what it saved. This feeds the
"Best AI-Powered Workflow Story" bonus entry, so every line says honestly who did the work.

| Date | Task | Tool | What it saved / notes |
|---|---|---|---|
| 2026-12-25 | Read the hackathon rules and Category 3 brief; chose a browser build (TypeScript + WebGL) so the game runs on any booth PC and judges can play from a link | Claude | Rules list WebStorm and Junie as qualifying JetBrains tools and set no engine |
| 2026-12-25 | Wrote 75 failing unit tests first for scoring, drills, diagnosis, leaderboard, stats card and the booth state machine, then the pure domain code to pass them | Claude | Whole game loop testable without a browser |
| 2026-12-25 | App layer: offline daily leaderboard (midnight roll, corrupt-file recovery, quota pruning), second-screen bus, controller, card builder; tests first | Claude | |
| 2026-12-25 | UI: WebGL sky shader, Canvas 2D arena with pooled particles, synthesised sound, attract-mode bot demo, drill cards, HUD, results with initials picker and QR, staff menu, second-monitor board, phone card page | Claude | |
| 2026-12-25 | Playwright e2e suite with a real mouse (full loop, reset between players, offline board, service worker) and an 8-hour soak script | Claude | Found and fixed: idle timer reset between drills; service worker cache misses caused by `Vary` headers |
| 2026-12-25 | Daily course, run recording and ghost race against today's #1; slow-motion worst-flick replay; live crowd heatmap on the second screen. Tests first (19 new unit tests), then 3 new Playwright tests | Claude | Made flick targets independent of the cursor so a recording replays on the same course |
| 2026-12-25 | Replaced plain discs and the crosshair ghost with an original cast drawn in code: Zap, Swift, Raider, Nimbus and Wisp the ghost, with blinking, mouse-watching eyes, wing beats, peeks and a smooth ghost swoop | Claude | Bodies baked to sprites once; hit areas unchanged, so all tests still apply |
| 2026-12-25 | Skins: five looks unlocked for the whole booth by today's best score; rules test-first (5 unit tests), sky shader colours as uniforms, sprites baked per skin, picker on the start screen, 3 Playwright tests | Claude | |
| 2026-12-25 | Real Clutch: extractor for clutch rounds in the official GRID feeds (data kept out of git), pure timeline and placement rules test-first (10 unit tests), raiders rising from cover, per-kill comparison with the pro, 3 Playwright tests | Claude | Found 39 clutches in Cloud9's VCT Americas series; kept Cloud9 players' own |
| 2026-12-25 | Sponsor slots (start, results, second screen) and a skins shop behind a Store port, both placeholders; real ads switch Real Clutch off (GRID data can't be used commercially); 7 unit and 2 Playwright tests | Claude | |
| 2026-12-26 | First GitHub CI run caught a real bug: on a slow machine the results window saved "???" while a player was still picking initials. Fixed test-first (picking keeps the screen open; only walking away saves "???") | Claude | Found by CI, not locally |
| 2026-12-26 | Colour-blind hit/miss colours in the staff menu (Okabe-Ito blue/orange; unit tests simulate protan, deutan and tritan vision), leaderboard edge-case tests (midnight ties, 100+ entries, odd keys), "new personal best" line on results | Claude | 13 unit tests, 2 Playwright tests |
| | *Open the project in WebStorm, run `.run/All checks`* | WebStorm | |
| 2026-12-28 | Refactored the effect handling out of `src/ui/main.ts` into a `Director` class (`src/ui/director.ts`) with its dependencies passed in, added 53 unit tests for it, and fixed a timing race in the e2e bot that could click a button on the next screen. Run on GitHub from issue #1, delivered as PR #2 | Junie (GitHub Action, OpenAI model) | Reviewed by Claude before merge: type check clean, 206 unit tests and 24 Playwright tests (incl. Real Clutch) green; no behaviour change |
| 2026-12-28 | Demo video recorded frame by frame: the browser clock is paused and stepped 1/30 s per frame, so a slow cloud machine still gives smooth 1080p at 30 fps; the game's own synth renders the sound offline from a test-mode sound log; captions and title cards are HTML (tools/video) | Claude | 2:23 cut; gameplay played by the game's test bot |
