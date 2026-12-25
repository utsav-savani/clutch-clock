import { expect, test } from '@playwright/test';
import { view } from './player';

const Q = '?test=1&quick=1&mute=1';

async function seedBest(page: import('@playwright/test').Page, best: number | null) {
  await page.goto(`./${Q}`);
  await page.evaluate((b) => {
    localStorage.clear();
    if (b === null) return;
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    localStorage.setItem(`cc:board:${d}`, JSON.stringify({ day: d, entries: [{ id: 'seed', initials: 'ACE', score: b, at: Date.now() }] }));
  }, best);
  await page.goto(`./${Q}`);
  await expect(page.getByTestId('attract')).toBeVisible();
}

test.describe('skins', () => {
  test('a fresh booth has only the default skin; the rest show what unlocks them', async ({ page }) => {
    await seedBest(page, null);
    await expect(page.getByTestId('skin-sky')).toBeEnabled();
    await expect(page.getByTestId('skin-sky')).toHaveAttribute('aria-pressed', 'true');
    for (const id of ['dusk', 'neon', 'ink', 'gold']) await expect(page.getByTestId(`skin-${id}`)).toBeDisabled();
    await expect(page.getByTestId('skin-neon')).toContainText('Unlocks at 550');
  });

  test("today's best score unlocks skins for everyone, and picking one restyles the game without starting a run", async ({ page }) => {
    await seedBest(page, 600);
    await expect(page.getByTestId('skin-dusk')).toBeEnabled();
    await expect(page.getByTestId('skin-neon')).toBeEnabled();
    await expect(page.getByTestId('skin-ink')).toBeDisabled();
    await page.getByTestId('skin-neon').click();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'neon');
    await expect(page.getByTestId('skin-neon')).toHaveAttribute('aria-pressed', 'true');
    expect((await view(page)).phase).toBe('attract');
    // The choice stays on this machine.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'neon');
  });

  test('a locked choice falls back to the default (e.g. after the staff reset the day)', async ({ page }) => {
    await seedBest(page, 950);
    await page.getByTestId('skin-gold').click();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'gold');
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('cc:board:')) localStorage.removeItem(k);
    });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'sky');
  });
});
