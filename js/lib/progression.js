// Progression rules: turn an exercise's history into today's target (spec §8.5).

import { snapDown, stepUp, dropTen, epley } from './weights.js';

/** @typedef {import('./types.js').Entry} Entry */
/** @typedef {import('./types.js').Item} Item */
/** @typedef {import('./types.js').Target} Target */

const DEFAULT_REP_MIN = 6;
const DEFAULT_REP_MAX = 10;
const DEFAULT_SETS = 3;
const DEFAULT_SECONDS = 30;
const TIME_STEP_S = 5;

const doneSets = (entry) => entry.sets.filter((s) => s.done);
const fill = (n, v) => Array.from({ length: n }, () => v);

/** Entries for one exercise from finished workouts, most recent first. */
export function historyFor(exerciseId, workouts) {
  return workouts
    .filter((w) => w.finishedAt)
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .flatMap((w) => w.entries.filter((e) => e.exerciseId === exerciseId && doneSets(e).length > 0));
}

/** The weight used on the most done sets (ties go heavier), snapped down to the grid. */
export function workingWeight(entry, eq) {
  const counts = new Map();
  for (const s of doneSets(entry)) {
    if (typeof s.weight !== 'number' || s.weight <= 0) continue;
    const w = snapDown(s.weight, eq);
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  let best = null;
  for (const [w, n] of counts) {
    if (best === null || n > counts.get(best) || (n === counts.get(best) && w > best)) best = w;
  }
  return best;
}

function setsAtWorkingWeight(entry, eq) {
  const ww = workingWeight(entry, eq);
  const done = doneSets(entry);
  return ww === null ? done : done.filter((s) => typeof s.weight === 'number' && snapDown(s.weight, eq) === ww);
}

/** 'hit' | 'miss' | 'neutral' for one past session against the prescription. */
export function classify(entry, item, eq) {
  const done = doneSets(entry);
  if (item.seconds !== undefined) {
    const enough = done.filter((s) => (s.seconds || 0) >= item.seconds).length >= item.sets;
    return enough ? 'hit' : 'miss';
  }
  const atWW = setsAtWorkingWeight(entry, eq);
  if (atWW.filter((s) => (s.reps || 0) >= item.repMax).length >= item.sets) return 'hit';
  if (done.length < item.sets || atWW.some((s) => (s.reps || 0) < item.repMin)) return 'miss';
  return 'neutral';
}

/** Judge a past session on the sets prescribed then, so a light week doesn't count as a miss. */
function itemThen(entry, item) {
  return entry.item && entry.item.sets < item.sets ? { ...item, sets: entry.item.sets } : item;
}

function target(kind, weight, reps, seconds = null, flag = null) {
  return { kind, weight, reps, seconds, flag };
}

/** Today's target for one template item. */
export function computeTarget(item, exercise, history, eq) {
  if (history.length === 0) return target('none', null, null);
  const last = history[0];

  if (exercise.measure === 'time' || item.seconds !== undefined) {
    const secs = doneSets(last).map((s) => s.seconds || 0);
    const base = Math.max(item.seconds ?? 0, Math.min(...secs));
    const hit = !item.hold && classify(last, itemThen(last, item), eq) === 'hit';
    return target(hit ? 'up' : 'hold', null, null, fill(item.sets, hit ? base + TIME_STEP_S : base));
  }

  if (exercise.load === 'bodyweight') {
    const best = Math.max(...doneSets(last).map((s) => s.reps || 0));
    return item.hold ? target('hold', null, fill(item.sets, best)) : target('up', null, fill(item.sets, best + 1));
  }

  const ww = workingWeight(last, eq);
  // A recovery week (item.hold) repeats the last weight and reps whatever happened.
  const verdict = item.hold ? 'neutral' : classify(last, itemThen(last, item), eq);
  const prev = history[1];
  if (prev && verdict === 'miss' && ww !== null && workingWeight(prev, eq) === ww && classify(prev, itemThen(prev, item), eq) === 'miss') {
    return target('drop', dropTen(ww, eq), fill(item.sets, item.repMin));
  }
  if (verdict === 'hit' && ww === eq.max) {
    return target('maxed', ww, fill(item.sets + 1, item.repMax), null, 'maxed');
  }
  if (verdict === 'hit' && exercise.load === 'band') {
    return target('up', null, fill(item.sets, item.repMin), null, 'band');
  }
  if (verdict === 'hit' && ww !== null) {
    return target('up', stepUp(ww, eq), fill(item.sets, item.repMin));
  }
  const lastReps = setsAtWorkingWeight(last, eq).map((s) => s.reps || 0);
  const reps = Array.from({ length: item.sets }, (_, i) => lastReps[i] ?? item.repMin);
  const firstShort = reps.findIndex((r) => r < item.repMax);
  if (firstShort >= 0 && !item.hold) reps[firstShort] += 1;
  return target('hold', ww, reps);
}

/** A prescription for an exercise logged outside a program. */
export function itemForFreeWorkout(exercise, history) {
  const last = history[0];
  const sets = last ? doneSets(last).length || DEFAULT_SETS : DEFAULT_SETS;
  if (exercise.measure === 'time') {
    const seconds = last ? Math.max(...doneSets(last).map((s) => s.seconds || 0)) || DEFAULT_SECONDS : DEFAULT_SECONDS;
    return { exerciseId: exercise.id, sets, seconds };
  }
  return { exerciseId: exercise.id, sets, repMin: DEFAULT_REP_MIN, repMax: DEFAULT_REP_MAX };
}

/**
 * Chart data for one exercise, oldest first. Reps exercises: heaviest done set and best
 * estimated 1RM per session. Time exercises: longest hold per session (e1rm empty).
 * Bodyweight and band exercises chart most reps in a set.
 */
export function progressSeries(exercise, workouts) {
  const top = [];
  const e1rm = [];
  const sessions = workouts
    .filter((w) => w.finishedAt)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  for (const w of sessions) {
    const x = Date.parse(w.finishedAt);
    const done = w.entries.filter((e) => e.exerciseId === exercise.id).flatMap(doneSets);
    if (!done.length) continue;
    if (exercise.measure === 'time') {
      top.push({ x, y: Math.max(...done.map((s) => s.seconds || 0)) });
    } else if (exercise.load !== 'dumbbell') {
      top.push({ x, y: Math.max(...done.map((s) => s.reps || 0)) });
    } else {
      const weights = done.map((s) => s.weight).filter((v) => typeof v === 'number' && v > 0);
      if (weights.length) top.push({ x, y: Math.max(...weights) });
      const best = done.map((s) => epley(s.weight, s.reps)).filter((v) => v !== null);
      if (best.length) e1rm.push({ x, y: Math.max(...best) });
    }
  }
  return { top, e1rm };
}
