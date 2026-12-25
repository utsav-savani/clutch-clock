import type { DrillKind, RunStats } from './results';

/** Every tip has a stable numeric id (packed into the offline stats card) and one plain sentence. */
export const TIP_CODES = {
  allClutch: { id: 1, drill: null, text: 'Above pro par on every drill. Come back and beat it.' },
  flickOvershoot: { id: 2, drill: 'flick', text: 'Your flicks overshoot. Ease off in the last 10% of the swipe.' },
  flickUndershoot: { id: 3, drill: 'flick', text: 'Your flicks stop short. Commit to the full flick, then fine-tune.' },
  flickAccuracy: { id: 4, drill: 'flick', text: 'Too many misclicks. Click when you are on it, not on the way.' },
  flickSlow: { id: 5, drill: 'flick', text: 'Snap faster. Let your arm lead the flick, not your wrist.' },
  flickSteady: { id: 6, drill: 'flick', text: 'Solid flicks. Speed comes from trusting your first snap.' },
  trackLag: { id: 7, drill: 'track', text: 'You trail the target. Aim where it is going, not where it was.' },
  trackAhead: { id: 8, drill: 'track', text: 'You overcorrect while tracking. Smooth out and stay on it.' },
  trackSteady: { id: 9, drill: 'track', text: 'Hold the button and stay glued to the target the whole time.' },
  holdEarly: { id: 10, drill: 'hold', text: 'You are firing early. Wait for the peek, then click.' },
  holdPreAim: { id: 11, drill: 'hold', text: 'Pre-aim the angle where the enemy will appear.' },
  holdSteady: { id: 12, drill: 'hold', text: 'Rest your aim between the doorways so every peek is a short move.' },
} as const satisfies Record<string, { id: number; drill: DrillKind | null; text: string }>;

export type TipCode = keyof typeof TIP_CODES;

export interface Tip {
  code: TipCode;
  id: number;
  drill: DrillKind | null;
  text: string;
}

const tip = (code: TipCode): Tip => ({ code, ...TIP_CODES[code] });

export const tipById = (id: number): Tip | null => {
  const entry = Object.entries(TIP_CODES).find(([, v]) => v.id === id);
  return entry ? tip(entry[0] as TipCode) : null;
};

export const DIAGNOSIS = {
  clutchFloor: 850,
  overshootUnits: 8,
  minAccuracy: 0.6,
  slowFlickMs: 650,
  lagUnits: 12,
  falseStarts: 3,
  slowReactionMs: 330,
} as const;

/** Rule-based, offline: find the weakest drill, then the most specific reason. */
export function diagnose(s: RunStats): Tip {
  const subs: [DrillKind, number][] = [
    ['flick', s.flick.sub],
    ['track', s.track.sub],
    ['hold', s.hold.sub],
  ];
  const weakest = subs.reduce((a, b) => (b[1] < a[1] ? b : a));
  if (weakest[1] >= DIAGNOSIS.clutchFloor) return tip('allClutch');

  switch (weakest[0]) {
    case 'flick': {
      const f = s.flick;
      if (f.meanAlong > DIAGNOSIS.overshootUnits) return tip('flickOvershoot');
      if (f.meanAlong < -DIAGNOSIS.overshootUnits) return tip('flickUndershoot');
      if (f.clicks > 0 && f.accuracy < DIAGNOSIS.minAccuracy) return tip('flickAccuracy');
      if (f.meanTimeMs > DIAGNOSIS.slowFlickMs || f.hits === 0) return tip('flickSlow');
      return tip('flickSteady');
    }
    case 'track': {
      const t = s.track;
      if (t.meanSignedLag < -DIAGNOSIS.lagUnits) return tip('trackLag');
      if (t.meanSignedLag > DIAGNOSIS.lagUnits) return tip('trackAhead');
      return tip('trackSteady');
    }
    case 'hold': {
      const h = s.hold;
      if (h.falseStarts >= DIAGNOSIS.falseStarts) return tip('holdEarly');
      if (h.meanReactionMs > DIAGNOSIS.slowReactionMs) return tip('holdPreAim');
      return tip('holdSteady');
    }
  }
}
