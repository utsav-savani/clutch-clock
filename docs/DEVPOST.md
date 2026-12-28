# Devpost answers: Clutch Clock (ready to paste)

Checked on Dec 28 against the rules at cloud9.devpost.com/rules.
- **Deadline:** Jan 12, 2027, 11:00 AM PT (Jan 13, 12:30 AM IST).
- **Category:** Category 3, Event Mini Game.
- **Still missing:** the YouTube link, which comes after the upload.

## Project name
Clutch Clock

## Elevator pitch (short tagline)
A 90-second booth aim trainer that tells you *how* you miss, races you against today's #1, and runs all day without staff or Wi-Fi.

## Category
Category 3: Event Mini Game

## Try it out (links)
- Play (no install, any browser): https://utsav-savani.github.io/clutch-clock/
- Source code (MIT): https://github.com/utsav-savani/clutch-clock

## Video demo link
(YouTube link, once it's public)

## Bonus: Best AI-Powered Workflow Story (link)
https://github.com/utsav-savani/clutch-clock/blob/main/AI_SHOWCASE.md

## Built with (tags)
typescript, webgl, canvas, vite, vitest, playwright, web-audio, github-actions, github-pages, junie, jetbrains

## JetBrains tools used
- **Junie (JetBrains' coding agent), on GitHub.** Junie took a real engineering task on the finished game: it moved all effect handling (particles, sound, screen feedback) out of `src/ui/main.ts` into a tested `Director` class. It added 53 unit tests and fixed a timing race in the end-to-end test bot. It ran from issue #1 through the Junie GitHub Action and delivered PR #2, which we reviewed and merged after a full test run.
- **Project setup for JetBrains IDEs.** The repo ships project rules for Junie in `.junie/guidelines.md` and shared WebStorm run configurations in `.run/` (All checks, Dev server, Unit tests).
- **The full story** is in AI_SHOWCASE.md and BUILD_DIARY.md.

## About the project

### Inspiration
At a booth, a stranger walks up, has two minutes, and leaves. Most booth games either bore people or need staff to babysit them. We wanted a game that pulls people in on its own, teaches a real esports skill in 90 seconds, gives the crowd something to watch, and resets itself for the next fan, even with the venue Wi-Fi down.

### What it does
One session is three 30-second mouse drills, then a results screen. The whole session takes about two minutes, so the line keeps moving.

- **Flick:** snap to storm imps before their ring runs out. Every click is measured along the flick direction, so the game knows whether you overshoot or stop short.
- **Track:** hold the button and stay on Swift the bird-drone as it dives and banks. The game measures your lag along the target's velocity.
- **Hold the Angle:** Raiders peek from cover after a random delay. Clicking early is a false start, so players learn to pre-aim and react instead of spamming.
- **Race today's #1 as a ghost:** everyone plays the same daily course. The day's best run replays beside you as Wisp the ghost, with a live "you lead / ghost leads" chip.
- **Results that coach:** a 0–1000 Clutch Score, a sky-themed tier, a slow-motion replay of your worst flick with a verdict like "Overshot by 13", and one plain-language tip for your weakest drill.
- **Second monitor:** today's top 10, an announcement when someone places, and a live heatmap of where the crowd clicks.
- **Take-home stats card:** the QR code on the results screen opens your card on your phone. The stats live inside the link itself, so there's no server, no app and no account.
- **Booth-ready:** an attract mode with a live bot demo, an auto-reset when a player walks away, and a staff menu (Ctrl+Shift+S) to reset the day, end a run, export scores, switch to quick mode or turn on bigger targets. It works offline through a service worker.
- **Skins:** five looks that the whole booth unlocks together when anyone reaches a tier's score that day.
- **Real Clutch (optional, from the hackathon's GRID data):** replay a real clutch round by a Cloud9 player, in the pro's kill order and rhythm, and compare every kill with the pro's pace. The GRID data licence keeps the data out of the public repo and build. Run `tools/grid/extract_clutches.py` on the official starter data to turn it on locally.
- **Room for sponsors:** placeholder sponsor slots and a skins shop sit behind a store port. No real payments or ads are wired in.

### How we built it
- **Booth constraints first.** We started from the booth's constraints rather than the game. The whole booth loop (attract → intro → three drills → results → attract) is one deterministic state machine in plain TypeScript with no browser dependencies, written test-first.
- **Every booth rule is a unit test.** That covers sessions under three minutes, idle reset, abandoning mid-drill and player 2 starting with zero state: 206 unit tests in total. 25 Playwright tests play whole runs with a real mouse.
- **Ports keep it offline.** Storage, clock and messaging are ports. The leaderboard runs on local storage with a BroadcastChannel to the second monitor, so nothing needs the internet after the first load.
- **Rendering and sound.** A WebGL sky shader and Canvas 2D for the characters and particles. Every sound is synthesised with Web Audio at runtime, so there are no audio files and no licences.
- **CI.** GitHub Actions runs every test on each push, then deploys the judges' link to GitHub Pages.
- **AI workflow.** Claude (Anthropic's coding agent) wrote most of the code test-first. Junie took the Director refactor as a reviewed pull request. Every step is logged in BUILD_DIARY.md.

### Challenges we ran into
- **A bug only CI could find.** On a slow CI runner, the results screen saved "???" while a player was still picking initials. We wrote a failing test first, then fixed it: picking keeps the screen open, and only walking away saves "???".
- **Getting Junie to run.** A Junie key needs an active JetBrains AI subscription. Our first bring-your-own keys had run out of balance or expired before a valid OpenAI key worked.
- **Smooth video from a slow machine.** We recorded the demo on a paused browser clock, one frame every 1/30 s, so a slow cloud machine still gives smooth 1080p. The sound is the game's own synth, rendered offline.

### Accomplishments that we're proud of
- **It teaches, not just scores.** The game knows *how* you missed and tells you in one sentence.
- **The ghost race turns a solo drill into a rivalry the crowd can watch**, with no network.
- **It runs a whole day unattended.** It resets cleanly for every player and is covered end to end by tests.

### What we learned
- **Design from the venue first.** The booth's real constraints (strangers, two minutes, no Wi-Fi, busy staff) made the best design decisions for us.
- **A strong test suite is what makes AI agents safe to use.** Junie could refactor a core file because 150+ tests defined "no behaviour change".

### What's next for Clutch Clock
- More drills, such as spray control and target switching.
- A Real Clutch mode for every booth day, with a licence for the data.
- Two-player head-to-head on one machine.
- A booth staff dashboard across several machines.

## Methodology write-up (approach and how it solves the Category 3 brief)
The brief asks for a fast, fun booth game that needs no tutorial, resets cleanly, survives all-day use and ideally teaches a competitive skill, with a local leaderboard that works without Wi-Fi.

We designed from the booth's constraints. The first screen is the tutorial ("Click the cloud"), and one run takes about two minutes. A single deterministic state machine owns the whole booth loop, so resets, idle timeouts and abandoned runs are rules with tests, not hopes. Each drill records *how* you miss: landing point along the flick direction, tracking lag along the target's velocity, and false starts and reaction time on peeks. A small rule set turns the weakest drill into one coaching tip.

A daily seed fixes the course, and every run is recorded as a compact event log. The day's #1 run becomes a ghost the next player races live. The same recording powers the worst-flick replay, and every click feeds the crowd heatmap on the second monitor. Storage, clock and messaging are ports, so the leaderboard, the second screen and the QR stats card all work with the network off.

## Notes for the form
- **Video:** the demo is 2:23 (the limit is under 3:00). It shows the build running in a desktop browser, the booth's intended device. Its captions say that the game's own test bot plays the gameplay. It shows no third-party logos and uses no music.
- **Language:** English throughout.
- **Licence:** MIT, and GitHub shows it on the repo page.
