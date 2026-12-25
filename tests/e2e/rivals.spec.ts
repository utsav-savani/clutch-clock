import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { playUntil, view, waitPhase } from './player';

// Today's course is the same for everyone (daily seed), so a saved #1 run
// becomes a ghost the next player races. No ?seed here on purpose.
const QUICK = '?test=1&quick=1&mute=1';

async function fresh(page: Page) {
  await page.goto(`./${QUICK}`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`./${QUICK}`);
  await expect(page.getByTestId('attract')).toBeVisible();
}

async function playAndSave(page: Page, initials: string, skill = 1) {
  await page.mouse.click(300, 300);
  await waitPhase(page, 'intro');
  await playUntil(page, 'results', skill);
  for (let i = 0; i < 3; i++) {
    for (let n = 0; n < 40; n++) {
      if ((await page.getByTestId(`ch-${i}`).textContent()) === initials[i]) break;
      await page.getByTestId(`dn-${i}`).click();
    }
  }
  await page.getByTestId('save').click();
  await expect(page.getByTestId('rank')).toBeVisible();
}

test.describe('rivals: ghost race, miss replay, crowd heatmap', () => {
  test('the #1 run becomes a ghost that the next player races live', async ({ page }) => {
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await fresh(page);
    await expect(page.getByTestId('ghost-line')).toContainText(/no ghost yet/i);
    await playAndSave(page, 'GHO');
    await page.getByTestId('next').click();
    await waitPhase(page, 'attract');
    await expect(page.getByTestId('ghost-line')).toContainText("GHO's ghost");

    await page.mouse.click(300, 300);
    await waitPhase(page, 'intro');
    await playUntil(page, 'flick', 1);
    await expect(page.getByTestId('race')).toHaveClass(/\bon\b/);
    await expect(page.getByTestId('race')).toContainText(/vs ghost GHO/i);
    const v = (await view(page)) as unknown as { ghost: { initials: string } | null };
    expect(v.ghost?.initials).toBe('GHO');

    // Second player never shoots, so the ghost must win.
    await playUntil(page, 'results', 0);
    await expect(page.getByTestId('verdict')).toContainText(/GHO's ghost wins by \d+/);
    expect(errs).toEqual([]);
  });

  test('results show a slow-motion replay of the worst flick', async ({ page }) => {
    await fresh(page);
    await page.mouse.click(300, 300);
    await waitPhase(page, 'intro');
    await playUntil(page, 'results', 1);
    const miss = page.getByTestId('miss-replay');
    await expect(miss).toBeVisible();
    // The canvas animates: two frames a moment apart differ.
    const a = await miss.screenshot();
    await page.waitForTimeout(600);
    const b = await miss.screenshot();
    expect(Buffer.compare(a, b)).not.toBe(0);
  });

  test('second screen heatmap counts the crowd clicks live and after a reload', async ({ page, context }) => {
    await fresh(page);
    const board = await context.newPage();
    await board.goto('./board.html');
    await expect(board.getByTestId('heat-stats')).toHaveText(/^0 clicks/);
    await page.mouse.click(300, 300);
    await waitPhase(page, 'intro');
    await playUntil(page, 'results', 1);
    await expect(board.getByTestId('heat-stats')).not.toHaveText(/^0 clicks/);
    const live = await board.getByTestId('heat-stats').textContent();
    await board.reload();
    await expect(board.getByTestId('heat-stats')).toHaveText(live!);
    // The panel sits fully inside a 1080p/900p window.
    const box = await board.getByTestId('heatmap').boundingBox();
    const vp = board.viewportSize()!;
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height);
  });
});
