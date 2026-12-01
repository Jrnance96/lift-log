// Dumbbell weight grid helpers. Weights are per dumbbell.

/** @typedef {import('./types.js').Equipment} Equipment */

const round2 = (x) => Math.round(x * 100) / 100;
const clamp = (w, eq) => Math.min(eq.max, Math.max(eq.min, w));

/** All selectable dumbbell weights, lightest first. */
export function gridWeights(eq) {
  const out = [];
  for (let w = eq.min; w <= eq.max + 1e-9; w += eq.step) out.push(round2(w));
  return out;
}

/** Clamp to the range, then round down to the grid anchored at eq.min. */
export function snapDown(w, eq) {
  const c = clamp(w, eq);
  return round2(eq.min + Math.floor((c - eq.min) / eq.step + 1e-9) * eq.step);
}

/** Clamp to the range, then round to the nearest grid weight. */
export function snapNearest(w, eq) {
  const c = clamp(w, eq);
  return clamp(round2(eq.min + Math.round((c - eq.min) / eq.step) * eq.step), eq);
}

/** Next dumbbell up, capped at the heaviest. */
export function stepUp(w, eq) {
  return Math.min(round2(snapDown(w, eq) + eq.step), eq.max);
}

/** About 10% lighter, at least one step lighter, never below the lightest. */
export function dropTen(w, eq) {
  const base = snapDown(w, eq);
  return Math.max(eq.min, Math.min(snapNearest(base * 0.9, eq), round2(base - eq.step)));
}

/** Epley estimated 1RM, only for 1–12 reps with a weight. */
export function epley(weight, reps) {
  if (!weight || !reps || reps < 1 || reps > 12) return null;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}
