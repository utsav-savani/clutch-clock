import { expect, test } from '@playwright/test';
import { FEEDBACK } from '../../src/ui/skins/cvd';

const Q = '?test=1&quick=1&mute=1';
const cssGood = (p: import('@playwright/test').Page) =>
  p.evaluate(() => getComputedStyle(document.body).getPropertyValue('--good').trim().toUpperCase());

test.describe('colour-blind colours (staff menu)', () => {
  test('staff can switch hit/miss colours to a colour-blind pair; it sticks after a reload and reaches the second screen', async ({ page, context }) => {
    await page.goto(`./${Q}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    expect(await cssGood(page)).toBe(FEEDBACK.standard.good);

    await page.keyboard.press('Control+Shift+KeyS');
    const btn = page.getByTestId('staff-cvd');
    await expect(btn).toHaveText(/off/i);
    await btn.click();
    await expect(btn).toHaveText(/on/i);
    expect(await cssGood(page)).toBe(FEEDBACK.cvd.good);
    expect(await page.evaluate(() => (window as unknown as { __cc: { feedback(): { good: string } } }).__cc.feedback().good)).toBe(FEEDBACK.cvd.good);

    await page.reload();
    expect(await cssGood(page)).toBe(FEEDBACK.cvd.good);

    const board = await context.newPage();
    await board.goto('./board.html');
    expect(await cssGood(board)).toBe(FEEDBACK.cvd.good);

    await page.keyboard.press('Control+Shift+KeyS');
    await page.getByTestId('staff-cvd').click();
    expect(await cssGood(page)).toBe(FEEDBACK.standard.good);
    // Switching it off does not start a run
    expect(await page.evaluate(() => (window as unknown as { __cc: { view(): { phase: string } } }).__cc.view().phase)).toBe('attract');
  });
});
