import { expect, test } from '@playwright/test';
import { view } from './player';

test.describe('sponsor slots and skins shop', () => {
  test('placeholder sponsor slots show on the start screen and the second screen', async ({ page, context }) => {
    const errs: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await page.goto('./?test=1&mute=1');
    await expect(page.getByTestId('ad-attract')).toBeVisible();
    await expect(page.getByTestId('ad-attract')).toHaveAttribute('data-placeholder', '1');
    await expect(page.getByTestId('ad-attract')).toContainText(/your brand here/i);
    const board = await context.newPage();
    await board.goto('./board.html');
    await expect(board.getByTestId('ad-board')).toBeVisible();
    const box = (await board.getByTestId('ad-board').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(board.viewportSize()!.height);
    expect(errs).toEqual([]);
  });

  test('the shop lists every unlockable skin, says payments are off, and never starts a run', async ({ page }) => {
    await page.goto('./?test=1&mute=1');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId('shop-open').click();
    await expect(page.getByTestId('shop')).toBeVisible();
    for (const id of ['dusk', 'neon', 'ink', 'gold']) await expect(page.getByTestId(`buy-${id}`)).toBeEnabled();
    await page.getByTestId('buy-gold').click();
    await expect(page.getByTestId('shop-note')).toContainText(/aren’t switched on/);
    await page.mouse.click(30, 30); // backdrop: closes, does not start a run
    await expect(page.getByTestId('shop')).toBeHidden();
    expect((await view(page)).phase).toBe('attract');
    await expect(page.getByTestId('skin-gold')).toBeDisabled();
  });
});
