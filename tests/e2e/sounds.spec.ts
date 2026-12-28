import { expect, test } from '@playwright/test';
import { playUntil } from './player';

// The demo video renders game sound offline from this log, so it must record what a run plays, in order.
test('test mode logs the sounds a run plays', async ({ page }) => {
  await page.goto('./?test=1&mute=1&quick=1');
  await page.mouse.click(300, 300);
  await playUntil(page, 'flick');
  await playUntil(page, 'track');
  const log = await page.evaluate(() => (window as unknown as { __cc: { sounds: () => { t: number; s: string }[] } }).__cc.sounds());
  const names = log.map((x) => x.s);
  expect(names).toContain('hit');
  expect(names).toContain('go');
  expect(log.every((x, i) => i === 0 || x.t >= log[i - 1]!.t)).toBe(true);
});
