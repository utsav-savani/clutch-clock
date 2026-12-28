# Devpost submission pack: Clutch Clock

Deadline: **Jan 12, 2027, 11:00 AM PT = Wed Jan 13, 2027, 12:30 AM IST.** Aim to submit by Jan 11.
Category: **Category 3: Event Mini Game.**

## 1. Project name and tagline
**Clutch Clock** — a 90-second booth aim trainer that tells you *how* you miss.

## 2. Text description (features and functionality)

Clutch Clock is a mouse-only mini game built for Cloud9 and JetBrains booths. One session is three 30-second drills, then a results screen, about two minutes in total, so the line keeps moving.

- **Real Clutch, from official GRID pro match data:** the booth features a real clutch round by a Cloud9 player each day, such as a 1v4 won in a real VCT Americas match. Raiders appear in the pro's real kill order and rhythm, standing where the pro's enemies stood. A ring around each one runs down to the moment the pro got that kill, and the results compare every kill with the pro's. No other booth game can tell you that you beat a real pro's pace.
- **A cast of original characters:** Zap the storm imp (Flick), Swift the bird-drone (Track), helmeted Raiders who lean out from cover (Hold the Angle), Nimbus the friendly first target, and Wisp, the ghost of today's #1. They blink, watch your mouse and react to their timers, and each body sits inside its hit area.
- **Skins the whole booth unlocks together:** five complete looks (Clear Sky, Sunset Storm, Neon Night, Ink Sketch, Cloudbreaker Gold). Each opens for every player once anyone reaches that tier's score today, so one great run rewards the whole line.
- **Flick:** snap to storm imps before their ring runs out. Every click is measured against the flick direction, so the game knows whether you overshoot or stop short.
- **Track:** hold the button and stay on Swift as it dives and banks. Lag behind the target is measured along its velocity.
- **Hold the Angle:** Raiders peek from cover after a random delay, and their visor charges red before they fire. Clicking early is a false start, so players learn to pre-aim and react instead of spamming.
- **Clutch Score and one tip:** a 0–1000 score, a sky-themed tier (Drizzle to Cloudbreaker) and one plain-language coaching tip for the biggest weakness, such as "Your flicks overshoot. Ease off in the last 10% of the swipe."
- **Race today's #1 ghost:** every fan plays the same daily course, so the day's best run is recorded and replayed as a ghost cursor beside you, with a live "you lead / ghost leads" chip. The results screen says who won and by how much.
- **"How you missed" replay:** results replay your worst flick in slow motion, with your real mouse path against the ideal line and a verdict like "Stopped 7 short".
- **Crowd heatmap:** the second monitor paints where today's crowd clicks, live, with total clicks and hit rate. It is the booth's shared story of the day.
- **Live offline leaderboard on a second monitor:** today's top 10, a "now playing" panel and an announcement when someone places. It talks to the game over a BroadcastChannel and works with Wi-Fi off. Scores roll to a new board at local midnight.
- **Take-home stats card:** a QR code on the results screen opens the player's card on their phone. All the stats are packed into the link itself, so the booth needs no server and nothing is uploaded. The card saves as an image.
- **Booth-ready:** attract mode with a live bot demo, auto-reset when a player walks away, clean state for every player, a staff menu (Ctrl+Shift+S) to reset the day, end a run, show frame times, mute, export scores, quick mode and bigger targets. A service worker caches the whole game for offline use.

## 3. JetBrains tools used and what each did
*Fill this in from your own sessions; keep it honest.*
- **WebStorm:** project development, run configurations in `.run/` (all checks, dev server, unit tests), inspections and refactors, test runner.
- **Junie:** refactored the effect handling in `main.ts` into a tested `Director` class (53 new unit tests) and fixed an e2e timing race; run on GitHub from issue #1, merged as PR #2 after a full test run. See "Junie task" below.
- (Optional) **JetBrains Air:** if you use it.
- Supporting evidence: `.idea/` and `.junie/` folders committed to the repo.

## 4. Methodology write-up (approach and how it solves the brief)

The brief asks for a fast, fun booth game that needs no tutorial, resets cleanly, survives all-day use and ideally teaches a competitive skill with a local leaderboard that works without Wi-Fi.

We started from the booth's constraints, not the game: a stranger walks up, has two minutes, and leaves; staff are busy; the network is unreliable. So the whole booth loop is one deterministic state machine (attract → intro → three drills → results → attract) written test-first in plain TypeScript with no browser dependencies. Every rule a judge cares about (sessions under three minutes, idle reset, abandon mid-drill, player 2 starting with zero state) is a unit test, and a Playwright suite plays full runs with a real mouse to prove it end to end. A soak script runs the bot back to back for hours and logs frame time and memory.

Real Clutch uses the hackathon's GRID data the way a fan would want: not as stats on a screen, but as a round you can play. A small extractor finds rounds where a Cloud9 player was last alive against two or more enemies and won, keeps each kill's timing, bearing and distance, and the game turns that into a playable timeline. The data itself never enters the repo, as the GRID licence requires.

To give the booth a reason to come back, the day's course is fixed by a daily seed and every run is recorded as a compact event log. The #1 run becomes a ghost that the next player races in real time, which turns a solo drill into a rivalry the crowd can watch. The same recording powers the slow-motion worst-flick replay, and every click feeds a heatmap on the second screen.

To make it teach rather than just score, each drill records *how* you miss: landing point along the flick direction, tracking lag along the target's velocity, false starts and reaction time on peeks. A small rule set turns the weakest drill into one sentence a coach would say.

Booth readiness comes from the architecture: storage, clock and messaging are ports, so the leaderboard runs on local storage with a BroadcastChannel to the second monitor, and the stats card lives entirely in a QR link fragment. Nothing needs the internet after the first load.

## 5. Demo video script (under 3:00, public on YouTube)
Record on the booth device it was built for (a Windows or Mac PC with two monitors, Chrome).

- **0:00–0:10** Gameplay first: fast flicks, hit sparks, "×10 STREAK". Title: *Clutch Clock: a booth game that makes you better in 90 seconds.*
- **0:10–0:30** Problem: booth games bore people or need babysitting. Clutch Clock runs itself, teaches a real skill and resets for the next fan.
- **0:30–1:30** One full run racing the day's ghost: ghost cursor and lead chip during the drills, results with the verdict, the slow-motion worst-flick replay and the tip, initials, scan the QR with a phone and show the card.
- **1:30–1:55** Turn Wi-Fi off on camera. Second monitor leaderboard updates live, announces the new score, and the crowd heatmap fills in.
- **(fits in 1:30–1:55)** Real Clutch: press Play it on today's pro clutch, take the duels, show the out-clutched result and the per-kill comparison.
- **1:55–2:25** Booth proof: walk away and it resets; staff menu; frame-time overlay; soak-test chart.
- **2:25–2:50** How it was built: WebStorm with the run configurations, Junie working on a task, the test suite running green.
- **2:50–3:00** Repo and play link.

## 6. Junie task (done Dec 28, logged in BUILD_DIARY.md)
Three of the original four improvements were built and tested by Claude (logged as such in the diary): the colour-blind palette in the staff menu, the leaderboard edge-case tests, and the personal-best line. The fourth, the Director refactor, was done by Junie on GitHub (issue #1, PR #2) and merged after a full test run. How it was run:

Two ways to run it. **On GitHub (no install):** once the repo secret `OPEN_AI_KEY` is set (your own OpenAI key; the workflow notes the Gemini and JetBrains AI alternatives), open an issue and comment `@junie-agent` followed by the prompt below; the `Junie` workflow runs Junie and opens a pull request. **In WebStorm:**

1. Open the repo in WebStorm, open Junie and paste:
   > Refactor the effect handling in `src/ui/main.ts` (the `director` function and the helpers it uses) into a `Director` class in `src/ui/director.ts`. No behaviour change. Keep `main.ts` wiring only. Run the "All checks" run configuration and keep every test green.
2. Review Junie's diff in WebStorm, run `.run/All checks`, commit and push.
3. Add one line to `BUILD_DIARY.md` saying what Junie changed and what you reviewed.

## 7. Bonus: AI-Powered Workflow Story ($1,000)
Publish `BUILD_DIARY.md` plus a short write-up (repo `docs/` page or blog post) with screenshots of WebStorm/Junie sessions. Put its URL in the bonus field.

## 8. Checklist
- [ ] Public GitHub repo with source, assets, instructions; LICENSE at root (shows in the About section)
- [ ] `.idea/` and `.junie/` committed
- [ ] Judge-accessible build: GitHub Pages link (CI deploys `dist/` on push to main once Pages is enabled with source "GitHub Actions")
- [ ] Text description (section 2) and JetBrains tool breakdown (section 3)
- [ ] Methodology write-up (section 4)
- [ ] Demo video under 3 minutes, public on YouTube, filmed on the booth device
- [ ] Category 3 selected
- [ ] Bonus link (optional)
- [ ] Decide on the Real Clutch excerpt in the demo build: set the repo variable `GRID_EXCERPT=1` to include it. The GRID licence allows only small excerpts needed to show the project, never committed; keep `VITE_ADS_LIVE` off while it is in
- [ ] Submitted before Wed Jan 13, 2027, 12:30 AM IST
