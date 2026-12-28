# AI-powered workflow: how Clutch Clock was built

This is the entry for the "Best AI-Powered Workflow Story" bonus. It says plainly which AI did what, including what went wrong. The dated, line-by-line record is [BUILD_DIARY.md](BUILD_DIARY.md).

## Who did what

- **Claude (Anthropic's coding agent)** wrote most of the game: the rules as failing unit tests first, then the pure domain code, the app layer, the renderer, the Playwright suite and the CI pipeline. It worked from the hackathon rules and the Category 3 brief.
- **JetBrains Junie** took one real, self-contained engineering task on the finished codebase: pulling all effect handling (particles, sound, screen feedback) out of `src/ui/main.ts` into a tested `Director` class.
- **The developer** set the direction, made the calls on scope and data, and approved every merge.

## Junie's task, end to end

1. **The task as an issue.** Issue #1 asks Junie to move the effect handling in `main.ts` into a `Director` class with no behaviour change, keep `main.ts` as wiring only, and keep every test green. Project rules for Junie live in [`.junie/guidelines.md`](.junie/guidelines.md): test first, a pure domain layer, no network at runtime, original assets only.
2. **Junie on GitHub.** The repo runs Junie as a GitHub Action ([`.github/workflows/junie.yml`](.github/workflows/junie.yml)). A comment that mentions `@junie-agent` starts it. Only the repo owner can trigger it, so strangers on a public repo can't spend the key.
3. **Getting it to run took several tries, and the Actions history shows each one.** A Junie key needs an active JetBrains AI subscription, which we didn't have yet. A Gemini key ran out of balance, and an OpenAI key had expired. Junie ran once a valid OpenAI key was in the repo secrets (model `gpt`). The free hackathon codes include JetBrains AI, so a team that already has them can skip all of this.
4. **What Junie delivered (PR #2).**
   - New `src/ui/director.ts` with its dependencies passed in, so it can be tested without a browser.
   - 53 new unit tests in `tests/unit/director.test.ts` covering every effect path: hits, misses, expiries, false starts, phase changes, streak callouts, saved-score effects and Real Clutch events.
   - `main.ts` reduced to wiring.
   - A fix for a real timing race in the e2e test bot: it could click a button on the next screen when a drill ended mid-aim. Junie found and fixed this while running the suite, and the fix doesn't weaken any assertion.
5. **Review before merge.** Before the merge we checked Junie's branch ourselves: the type check was clean, all 206 unit tests passed, and all 24 Playwright tests passed, including the three Real Clutch tests that need the licensed GRID excerpt Junie couldn't see. We also read the diff for behaviour changes. After the merge, CI ran the full suite again and deployed the judges' link.

## What worked well with Junie

- **A clear, testable task.** "Move X into a class, no behaviour change, keep tests green" suits an agent. The existing test suite was the contract, and Junie added its own tests on top.
- **Running on GitHub needed no local setup.** The PR, its summary and its verification notes became part of the record.
- **Running the e2e suite found a real bug.** The bot race was in our test helper, not the game, and Junie fixed it at the root.

## What we'd do differently

- Set up the JetBrains AI subscription (or the hackathon codes) first, so Junie can run on its own key without any bring-your-own-key detours.
- Give Junie more of the second half of the project. Booth-proofing tasks such as accessibility modes and leaderboard edge cases are just as well specified as the Director refactor.

## The rest of the workflow

- **Tests first.** Every booth rule is a unit test: sessions under three minutes, idle reset, abandoning mid-drill, player 2 starting with zero state. That gives 206 unit tests in total. 25 Playwright tests play whole runs with a real mouse.
- **CI caught a real bug.** On a slow runner, the results screen saved "???" while a player was still picking initials. It was fixed test-first.
- **The demo video is reproducible.** `tools/video` records the public build on a paused browser clock, one frame per 1/30 s, so a slow cloud machine still gives smooth 1080p. It renders the game's own synthesised sounds offline from a test-mode sound log. Captions and title cards are plain HTML.

## Files to look at

- [BUILD_DIARY.md](BUILD_DIARY.md): every step, with the tool that did it.
- [`.junie/guidelines.md`](.junie/guidelines.md) and [`.github/workflows/junie.yml`](.github/workflows/junie.yml): how Junie is set up.
- [`.run/`](.run): shared WebStorm run configurations (All checks, Dev server, Unit tests).
- PR #2: Junie's refactor, with its summary and verification notes.
