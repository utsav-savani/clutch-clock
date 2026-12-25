/**
 * Loads the Real Clutch rounds if this build has them.
 *
 * They come from local-data/clutches.json, written by tools/grid/extract_clutches.py
 * from the official GRID data. That file is git-ignored (the data is licensed for
 * the hackathon only), so a build without it simply has no Real Clutch mode.
 */
import { parseClutches } from '../domain/realClutch';
import type { ProClutch } from '../domain/realClutch';

const found = import.meta.glob('../../local-data/clutches.json', { eager: true, import: 'default' });

export const PRO_CLUTCHES: readonly ProClutch[] = parseClutches(Object.values(found)[0] ?? null);
