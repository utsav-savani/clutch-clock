# Clutch Clock

**A 90-second booth aim trainer that tells you *how* you miss.**
Three drills (Flick, Track, Hold the Angle), a Clutch Score out of 1000, one plain-language coaching tip, a live offline leaderboard on a second monitor, and a QR stats card fans keep on their phone. No Wi-Fi needed.

It has a cast, not dots. Every character is original and drawn in code, so it stays sharp on any booth screen:
- **Zap**, a cross storm imp with lightning horns, pops up in Flick and panics as its timer runs out.
- **Swift**, an orange bird-drone, dives and banks through Track and beats its wings faster as it speeds up.
- **Raiders**, helmeted rivals, lean out from cover in Hold the Angle; their visor charges red before they fire.
- **Nimbus**, a friendly cloud, is the very first thing you click.
- **Wisp** is the ghost of today's #1: a sheet ghost that swoops to each target, reaching for its aim.

Characters blink and watch your mouse. Each one's body fits inside its hit area, so what you see is what you can hit.

![The cast](docs/screens/cast.png)

**Skins the whole booth unlocks together.** Five complete looks (Clear Sky, Sunset Storm, Neon Night, Ink Sketch, Cloudbreaker Gold) restyle the sky, every character and the HUD. Each opens for everyone once anyone at the booth reaches that tier's score today, so a strong run gives the next people in line something new to wear. Players pick one on the start screen.

Three things that make it more than a reaction test:
- **Race today's #1 ghost.** Everyone plays the same daily course, so the #1 run is recorded and replayed as a ghost cursor you race live, with a lead/behind chip on the HUD.
- **"How you missed" replay.** Results replay your worst flick in slow motion: your mouse path, the ideal line, and whether you stopped short or overshot, in pixels.
- **Crowd heatmap.** The second monitor paints where today's crowd clicks, live, and keeps it through reloads.

Built for **Cloud9 x JetBrains: Sky's The Limit 2026, Category 3 (Event Mini Game)**.

| | |
|---|---|
| Session length | 90 s of play + drill cards + results ≈ 2 min |
| Controls | Mouse only. Move, click, hold. The first target *is* the tutorial |
| Teaches | Flick shots (snap and stop), smooth tracking, pre-aim and reaction time |
| Booth-ready | Auto-reset on idle, clean state between players, staff menu, daily leaderboard roll at local midnight, works offline |

## Real Clutch: play a real pro's clutch

Real Clutch rebuilds real clutch rounds from the **official GRID match data** that the hackathon provides: rounds where a Cloud9 player was the last one alive against two or more enemies, killed every one of them and won.

- Enemies come in the pro's real kill order and rhythm, and stand where the pro's enemies stood: the real bearing from the pro sets left or right, the real distance sets height and size.
- Each raider has a ring that runs down to the moment the pro got that kill. Beat every one and you out-clutch the pro; let one live too long and the other team takes the round.
- Waits longer than 2.5 s in the real round are shortened, and near-instant kills get a 0.55 s floor, so the beat stays the pro's but stays playable. The results screen says so.

**The data stays out of this repo.** GRID's data is licensed only for building this hackathon project: no redistribution, no commercial use, never committed. So:

```bash
# 1. Clone the official data next to this project (Cloud9's VCT Americas matches are enough)
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git ../stl-hackathon-2026-grid-starter
cd ../stl-hackathon-2026-grid-starter
git sparse-checkout set --no-cone /val/series.csv
git sparse-checkout add --no-cone $(grep "Cloud9" val/series.csv | grep -v "Cloud9 GC" | cut -d, -f6 | sed 's|^|/|')
cd -
# 2. Extract a small excerpt into the git-ignored local-data/
pip install zstandard
STL_DATA_DIR=../stl-hackathon-2026-grid-starter python3 -I tools/grid/extract_clutches.py
```

A build without `local-data/clutches.json` simply has no Real Clutch card. CI builds it only when the repo variable `GRID_EXCERPT` is `1`. After the hackathon the licence ends, so remove the excerpt and rebuild.

## Sponsor slots and skins shop

There is room for money, switched off by default:

- **Sponsor slots** on the start screen (320×50), the results screen (728×90) and the second screen (300×250). They show sponsors from `public/monetize.json`, rotating every 8 s, or a clearly marked "Your brand here" placeholder. Images must be files the game serves itself, and nothing is clickable, so a kiosk never navigates away.
- **Skins shop** on the start screen. Owning a skin keeps it open every day. Buying goes through a `Store` port (`src/app/monetize.ts`); the default `NoStore` says purchases aren't switched on, and a real provider would implement `buy()` and call `grant()`.
- **GRID data and ads don't mix.** Setting `VITE_ADS_LIVE=1` (real ads) also turns Real Clutch off, because the GRID data may not be used commercially, advertising included.

## Play it

```bash
npm ci
npm run dev            # http://localhost:5173
```

Production build (what runs at the booth):

```bash
npm run build
npx vite preview --port 4173    # http://localhost:4173
```

## Booth setup (two monitors, no network)

1. Open the game once while online (or serve `dist/` from the booth PC). The service worker caches everything, so after that it runs with the network unplugged.
2. Game screen: `chrome --kiosk --app=http://localhost:4173/`
3. Leaderboard screen (second monitor): `chrome --new-window --window-position=1920,0 --kiosk --app=http://localhost:4173/board.html`
   Or press **Ctrl + Shift + S** in the game and choose *Open leaderboard window*.
4. Fans scan the QR code on the results screen. Their stats are packed into the link itself (the `#fragment`), so the booth needs no server and nothing is uploaded.

Set `VITE_CARD_URL` at build time to the public address of `card.html` (for example your GitHub Pages URL) so QR codes open on phones:

```bash
VITE_CARD_URL=https://<you>.github.io/clutch-clock/card.html npm run build
```

### Staff menu (Ctrl + Shift + S)

Open the leaderboard window, reset today's board (two clicks, archived first), end the current run, frame-time overlay, mute, export today's scores as JSON, quick mode (6-second drills), bigger targets.

Fullscreen toggle: **Ctrl + Shift + F**. URL switches: `?quick=1`, `?big=1`, `?mute=1`, `?seed=123`.

## How it works

```
src/
  domain/   Pure game rules. No DOM, no clock, no storage. 100% unit-tested.
    drills/   flick.ts, track.ts, hold.ts   one class per drill
    machine.ts   the whole booth loop as a deterministic state machine
    scoring.ts, diagnosis.ts, leaderboard.ts, statsCard.ts, initials.ts
  app/      Wires the domain to ports (storage, clock, message bus)
    controller.ts, leaderboardService.ts, autoplay.ts, viewport.ts
  infra/    Browser adapters: localStorage, BroadcastChannel, WebAudio synth, QR
  ui/       Rendering only: WebGL sky, Canvas 2D arena + characters, DOM screens
tests/
  unit/     Vitest, written before the code they cover
  e2e/      Playwright: real mouse plays full runs in a real browser
tools/soak/ Long-running bot that plays back-to-back runs and logs frame time + memory
```

- **Deterministic core.** `GameMachine` receives `tick`, `move`, `down`, `up` events and returns `Effect`s (`phase`, `fx`, `saveEntry`…). Given a seed, a run replays exactly. Input events are applied at their real timestamps, so reaction times are not rounded to frames.
- **Same course for everyone.** `dailySeed(day)` seeds each drill separately and flick targets chain from the previous target, not the cursor, so a recorded run (`replay.ts`, thinned to one move per 16 ms) replays exactly against the next player. `GhostRunner` feeds the recording through a second copy of the drills in lockstep with the live run.
- **Skins.** `domain/skins.ts` holds the unlock rules (pure and tested); `ui/skins/palettes.ts` holds the colours. The sky shader takes its colours as uniforms and fades between skins; character sprites are baked once per skin.
- **Worst-flick replay.** `missReplay.ts` picks the flick with the biggest error and returns the mouse path relative to the target's spawn, split into along-the-flick and sideways error; the results screen draws it at 0.25× speed.
- **Diagnosis, not just a score.** For every flick we record where the first click landed relative to the flick direction (overshoot vs. stop short), tracking lag along the target's velocity, and false starts on peeks. `diagnose()` picks the weakest drill and the most specific reason, then shows one sentence.
- **Offline leaderboard.** One storage key per local day (rolls at midnight by itself), corrupt data is set aside instead of crashing, and the oldest days are pruned if storage fills. The second monitor listens on a `BroadcastChannel`.
- **Stats card.** 24 bytes, CRC-8 checked, base64url in the URL fragment. The card page decodes it client-side and can save a PNG.
- **No allocations in the hot path.** Particles come from fixed pools; character bodies are baked once into offscreen sprites and only cheap parts (eyes, wings, tails) are drawn per frame; sounds are synthesised (no audio files to decode).

## Tests

```bash
npm test            # unit tests (Vitest)
npm run e2e         # Playwright end-to-end (builds first)
npm run check       # typecheck + unit + build + e2e
npm run soak -- --minutes 480   # 8-hour booth soak (needs `npx vite preview --port 4173` running)
```

The e2e suite plays real runs with the mouse: the full loop, QR card on a phone viewport, player 2 starting from zero, idle reset, abandon mid-drill, reload persistence, the second-monitor board updating with the network off, the offline service worker, the staff reset, the frame-time overlay, the ghost race against today's #1, the animated worst-flick replay, the live crowd heatmap, skins, sponsor slots and the shop, and Real Clutch (skipped when the build has no GRID excerpt), at 1920×1080 and 2560×1080.

## JetBrains tools

Open the folder in **WebStorm** (or any JetBrains IDE with JavaScript support). Shared run configurations live in `.run/` (All checks, Dev server, Unit tests) and Junie's project rules in `.junie/guidelines.md`. See `BUILD_DIARY.md` for which tool did what.

## Licence

MIT, see [LICENSE](LICENSE). Assets and fonts: see [ASSETS.md](ASSETS.md).

### Soak results so far

`docs/soak-cloud-30min.*`: 30 minutes, 16 back-to-back bot runs in a cloud workspace with software graphics (no GPU): 0 errors, JS heap stayed between 1.6 and 2.9 MB (garbage-collected sawtooth, no growth), DOM size flat at 178 nodes once the top-5 list filled. Frame times there are capped by software rendering, so run the 8-hour soak on the real booth PC for frame-time evidence:

```bash
npm run build && npx vite preview --port 4173 &
npm run soak -- --minutes 480
```
