import { INITIALS_ALPHABET } from '../../src/domain/initials';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export interface V {
  phase: string;
  drill: string | null;
  targets: { id: number; kind: string; pos: { x: number; y: number }; ageMs: number }[];
  results: { summary: { clutch: number; tip: { text: string } }; saved: boolean; rank: number | null } | null;
}

export const view = (page: Page) => page.evaluate(() => (window as unknown as { __cc: { view(): V } }).__cc.view());
export const toScreen = (page: Page, p: { x: number; y: number }) =>
  page.evaluate((q) => (window as unknown as { __cc: { toScreen(p: { x: number; y: number }): { x: number; y: number } } }).__cc.toScreen(q), p);

/** Waits until the game reaches a phase (polling the read-only test hook). */
export async function waitPhase(page: Page, phase: string, timeout = 20000): Promise<void> {
  await page.waitForFunction((ph) => (window as unknown as { __cc: { view(): { phase: string } } }).__cc.view().phase === ph, phase, { timeout, polling: 50 });
}

/**
 * Plays like a person with a real mouse: reads where targets are, moves the
 * mouse there and clicks. `skill` 0 = never shoots (only wiggles), 1 = sharp.
 */
export async function playUntil(page: Page, stop: string, skill = 1, maxMs = 120000): Promise<void> {
  const t0 = Date.now();
  const shot = new Set<string>();
  let holding = false;
  let wiggle = 0;
  while (Date.now() - t0 < maxMs) {
    const v = await view(page);
    if (v.phase === stop) break;
    if (v.phase === 'intro' && v.targets[0]) {
      const p = await toScreen(page, v.targets[0].pos);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await page.mouse.up();
    } else if ((v.phase === 'flick' || v.phase === 'hold') && skill > 0) {
      for (const t of v.targets) {
        const key = `${v.phase}:${t.id}`;
        if (shot.has(key) || t.ageMs < 120) continue;
        shot.add(key);
        const p = await toScreen(page, t.pos);
        await page.mouse.move(p.x, p.y, { steps: 2 });
        // A drill can end while aiming; don't click a button on the next screen.
        if ((await view(page)).phase !== v.phase) break;
        await page.mouse.down();
        await page.mouse.up();
      }
    } else if (v.phase === 'track' && skill > 0 && v.targets[0]) {
      const p = await toScreen(page, v.targets[0].pos);
      await page.mouse.move(p.x, p.y);
      if (!holding) {
        await page.mouse.down();
        holding = true;
      }
    } else if (v.phase !== 'track' && holding) {
      await page.mouse.up();
      holding = false;
    }
    if (skill === 0 && ['flick', 'track', 'hold'].includes(v.phase)) {
      wiggle++;
      await page.mouse.move(30 + (wiggle % 2) * 4, 30);
    }
    await page.waitForTimeout(25);
  }
  if (holding) await page.mouse.up();
}

/** Sets the three initials the way a player would, taking the shorter way round the alphabet. */
export async function pickInitials(page: Page, word: string): Promise<void> {
  const n = INITIALS_ALPHABET.length;
  for (let i = 0; i < 3; i++) {
    const from = INITIALS_ALPHABET.indexOf((await page.getByTestId(`ch-${i}`).textContent()) ?? 'A');
    const to = INITIALS_ALPHABET.indexOf(word[i]!);
    const down = (((to - from) % n) + n) % n;
    const [button, times] = down <= n - down ? [`dn-${i}`, down] : [`up-${i}`, n - down];
    for (let k = 0; k < times; k++) await page.getByTestId(button).click();
    await expect(page.getByTestId(`ch-${i}`)).toHaveText(word[i]!);
  }
}
