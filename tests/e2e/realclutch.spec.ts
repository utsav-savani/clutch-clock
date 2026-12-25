import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { view } from './player';

// Real Clutch only exists in builds made with the local GRID excerpt (it is never committed).
type Rc = { id: string; view: { phase: string; enemies: { id: number; state: string; ageMs: number; pos: { x: number; y: number } }[] }; result: { outcome: string } | null } | null;
const rc = (page: Page) => page.evaluate(() => (window as unknown as { __cc: { realClutch(): Rc } }).__cc.realClutch());
const count = (page: Page) => page.evaluate(() => (window as unknown as { __cc: { proClutches(): number } }).__cc.proClutches());

async function open(page: Page) {
  await page.goto('./?test=1&mute=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('./?test=1&mute=1');
  await expect(page.getByTestId('attract')).toBeVisible();
}

async function playRound(page: Page, shoot: boolean) {
  const done = new Set<number>();
  for (let i = 0; i < 1500; i++) {
    const s = await rc(page);
    if (!s || s.view.phase === 'done') return;
    if (shoot && s.view.phase === 'live')
      for (const e of s.view.enemies) {
        if (e.state !== 'up' || done.has(e.id) || e.ageMs < 120) continue;
        done.add(e.id);
        const p = await page.evaluate((q) => (window as unknown as { __cc: { toScreen(p: { x: number; y: number }): { x: number; y: number } } }).__cc.toScreen(q), e.pos);
        await page.mouse.click(p.x, p.y);
      }
    await page.waitForTimeout(15);
  }
}

test.describe('real clutch', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    test.skip((await count(page)) === 0, 'this build has no GRID excerpt (run tools/grid/extract_clutches.py)');
  });

  test("today's pro clutch is on the start screen and plays without starting a normal run", async ({ page }) => {
    await expect(page.getByTestId('pro-card')).toBeVisible();
    await expect(page.getByTestId('pro-card')).toContainText(/Can you match .+'s 1v\d/);
    await page.getByTestId('pro-play').click();
    await expect(page.getByTestId('real-clutch')).toBeVisible();
    await expect(page.getByTestId('rc-who')).toContainText(/1v\d/);
    expect((await rc(page))!.view.phase).toBe('ready');
    expect((await view(page)).phase).toBe('attract');
  });

  test('taking every duel quickly wins the round and shows the pro comparison', async ({ page }) => {
    await page.getByTestId('pro-play').click();
    await playRound(page, true);
    await expect(page.getByTestId('rc-result')).toBeVisible();
    expect(['outclutched', 'clutched']).toContain((await rc(page))!.result!.outcome);
    await expect(page.getByTestId('rc-headline')).toContainText(/out-clutched|won the 1v/i);
    await page.getByTestId('rc-back').click();
    await expect(page.getByTestId('attract')).toBeVisible();
    expect(await rc(page)).toBeNull();
  });

  test('doing nothing loses the round to the other team', async ({ page }) => {
    await page.getByTestId('pro-play').click();
    await playRound(page, false);
    expect((await rc(page))!.result!.outcome).toBe('lost');
    await expect(page.getByTestId('rc-headline')).toContainText(/took the round/i);
    await page.getByTestId('rc-another').click();
    expect((await rc(page))!.view.phase).toBe('ready');
  });
});
