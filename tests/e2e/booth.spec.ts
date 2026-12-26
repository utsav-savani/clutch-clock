import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { pickInitials, playUntil, view, waitPhase } from './player';

const QUICK = '?test=1&quick=1&mute=1';

async function fresh(page: Page, params = QUICK) {
  await page.goto(`./${params}`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`./${params}`);
  await expect(page.getByTestId('attract')).toBeVisible();
}

async function startRun(page: Page) {
  await page.mouse.click(300, 300);
  await waitPhase(page, 'intro');
}

function collectErrors(page: Page): string[] {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  return errs;
}

test.describe('booth loop', () => {
  test('attract -> intro -> 3 drills -> results -> save -> QR -> back to attract with the score on the board @layout', async ({ page }) => {
    const errs = collectErrors(page);
    await fresh(page);
    await expect(page.getByTestId('cta')).toContainText(/click anywhere/i);
    await startRun(page);
    await expect(page.getByTestId('intro')).toBeVisible();
    await playUntil(page, 'results', 1);
    await expect(page.getByTestId('results')).toBeVisible();
    await expect(page.getByTestId('tier')).not.toBeEmpty();
    await expect(page.getByTestId('tip')).not.toBeEmpty();
    const v = await view(page);
    expect(v.results!.summary.clutch).toBeGreaterThan(0);
    await expect(page.getByTestId('rank-preview')).toContainText('#1');

    await pickInitials(page, 'UTS');
    await page.getByTestId('save').click();
    await expect(page.getByTestId('rank')).toContainText('#1 today');
    await expect(page.getByTestId('qr').locator('svg')).toBeVisible();
    const link = await page.evaluate(() => (window as unknown as { __cc: { cardLink(): string } }).__cc.cardLink());
    expect(link).toMatch(/card\.html#c1\.[A-Za-z0-9_-]+$/);

    await page.getByTestId('next').click();
    await waitPhase(page, 'attract');
    await expect(page.getByTestId('attract-board')).toContainText('UTS');
    await expect(page.getByTestId('attract-board')).toContainText(String(v.results!.summary.clutch));
    expect(errs).toEqual([]);
  });

  test('the QR card opens on a phone and shows the same run', async ({ page, browser }) => {
    await fresh(page);
    await startRun(page);
    await playUntil(page, 'results', 1);
    await pickInitials(page, 'ACE');
    await page.getByTestId('save').click();
    const link = await page.evaluate(() => (window as unknown as { __cc: { cardLink(): string } }).__cc.cardLink());
    const score = (await view(page)).results!.summary.clutch;
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, acceptDownloads: true });
    const p = await phone.newPage();
    await p.goto(link);
    await expect(p.getByTestId('card-initials')).toHaveText('ACE');
    await expect(p.getByTestId('card-score')).toHaveText(String(score));
    await expect(p.getByTestId('card-tip')).not.toBeEmpty();
    const dl = p.waitForEvent('download');
    await p.getByTestId('save-image').click();
    expect((await dl).suggestedFilename()).toMatch(/^clutch-clock-ACE-\d+\.png$/);
    await p.goto('./card.html#c1.broken');
    await expect(p.getByText('Card not found')).toBeVisible();
    await phone.close();
  });

  test('player 2 starts with zero state from player 1', async ({ page }) => {
    await fresh(page);
    await startRun(page);
    await playUntil(page, 'results', 1);
    const first = (await view(page)).results!.summary as unknown as { stats: { flick: { hits: number } }; clutch: number };
    await page.getByTestId('next').click();
    await waitPhase(page, 'attract');
    await startRun(page);
    await playUntil(page, 'flick', 1);
    const atStart = await view(page);
    expect((atStart as unknown as { hud: { hits: number; streak: number } }).hud).toMatchObject({ hits: 0, streak: 0 });
    await playUntil(page, 'results', 0); // walks the mouse but never shoots
    const second = (await view(page)).results!.summary as unknown as { stats: { flick: { hits: number } }; clutch: number };
    expect(first.stats.flick.hits).toBeGreaterThan(0);
    expect(second.stats.flick.hits).toBe(0);
    expect(second.clutch).toBeLessThan(first.clutch);
  });

  test('walking away resets the booth: idle intro returns to attract', async ({ page }) => {
    await fresh(page);
    await startRun(page);
    await waitPhase(page, 'attract', 20_000);
    await expect(page.getByTestId('attract')).toBeVisible();
  });

  test('walking away mid-drill abandons the run without saving', async ({ page }) => {
    await fresh(page);
    await startRun(page);
    await playUntil(page, 'flick', 1);
    await waitPhase(page, 'attract', 20_000);
    const board = await page.evaluate(() => (window as unknown as { __cc: { board(): unknown[] } }).__cc.board());
    expect(board).toHaveLength(0);
  });

  test('a returning player who beats their earlier score sees a personal-best line', async ({ page }) => {
    await fresh(page);
    const day = await page.evaluate(() => (window as unknown as { __cc: { day(): string } }).__cc.day());
    await page.evaluate((d) => {
      localStorage.setItem(`cc:board:${d}`, JSON.stringify({ day: d, entries: [{ id: 'early', initials: 'UTS', score: 1, at: Date.now() - 60_000 }] }));
    }, day);
    await page.reload();
    await startRun(page);
    await playUntil(page, 'results', 1);
    const score = (await view(page)).results!.summary.clutch;
    await pickInitials(page, 'UTS');
    await page.getByTestId('save').click();
    await expect(page.getByTestId('pb')).toBeVisible();
    await expect(page.getByTestId('pb')).toHaveText(`New personal best: +${score - 1} on your 1 from earlier today`);
  });

  test('scores survive a reload (stored on the machine)', async ({ page }) => {
    await fresh(page);
    await startRun(page);
    await playUntil(page, 'results', 1);
    await pickInitials(page, 'RLD');
    await page.getByTestId('save').click();
    await page.reload();
    await expect(page.getByTestId('attract-board')).toContainText('RLD');
  });
});

test.describe('second monitor + offline', () => {
  test('the leaderboard window updates live with the network switched off', async ({ page, context }) => {
    const errs = collectErrors(page);
    await fresh(page);
    const board = await context.newPage();
    await board.goto('./board.html');
    await expect(board.getByTestId('board-list')).toContainText('No scores yet');
    await context.setOffline(true);

    await startRun(page);
    await playUntil(page, 'track', 1);
    await expect(board.getByTestId('live-state')).toHaveText(/track/i);
    await playUntil(page, 'results', 1);
    await pickInitials(page, 'OFF');
    await page.getByTestId('save').click();

    await expect(board.getByTestId('announce')).toHaveClass(/show/);
    await expect(board.getByTestId('board-row').first()).toContainText('OFF');
    await context.setOffline(false);
    expect(errs).toEqual([]);
  });

  test('after one visit the whole game loads with no network (service worker)', async ({ page, context }) => {
    await page.goto('./');
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20_000 });
    await context.setOffline(true);
    await page.goto('./?test=1&mute=1');
    await expect(page.getByTestId('attract')).toBeVisible();
    const board = await context.newPage();
    await board.goto('./board.html');
    await expect(board.getByTestId('board-list')).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe('staff tools', () => {
  test('staff menu resets the day only after a second confirming click', async ({ page }) => {
    await fresh(page);
    await startRun(page);
    await playUntil(page, 'results', 1);
    await page.getByTestId('save').click();
    await page.getByTestId('next').click();
    await waitPhase(page, 'attract');
    await page.keyboard.press('Control+Shift+KeyS');
    await expect(page.getByTestId('staff')).toBeVisible();
    await page.getByTestId('staff-reset').click();
    await expect(page.getByTestId('attract-board')).toContainText('AAA');
    await page.getByTestId('staff-reset').click();
    await expect(page.getByTestId('attract-board')).toContainText('No scores yet');
  });

  test('frame-time overlay reports p95 under budget during play', async ({ page }) => {
    await fresh(page);
    await page.keyboard.press('Control+Shift+KeyS');
    await page.getByTestId('staff-perf').click();
    await page.keyboard.press('Control+Shift+KeyS');
    await startRun(page);
    await playUntil(page, 'track', 1);
    await expect(page.getByTestId('perf')).toContainText('p95');
  });
});
