// Workout timing and the calorie estimate. Pure functions; times are read from the saved clock times.

/** @typedef {import('./types.js').Workout} Workout */

const KG_PER_LB = 0.45359237;
// Published MET values for resistance exercise run from about 3.5 to 6; 3.5–5 covers moderate sets with rests.
const MET_LOW = 3.5;
const MET_HIGH = 5;

/** Times (ms) of every ticked set, in the order they were ticked. */
function tickTimes(workout) {
  return workout.entries
    .flatMap((e) => e.sets)
    .filter((s) => s.done && s.doneAt)
    .map((s) => Date.parse(s.doneAt))
    .sort((a, b) => a - b);
}

/** When the most recent set was ticked (ms), or null. */
export function lastSetAt(workout) {
  return tickTimes(workout).pop() ?? null;
}

/** Length in ms: Start to the last ticked set. Older workouts have no set times, so Start to Finish. */
export function workoutMs(workout) {
  const end = lastSetAt(workout) ?? (workout.finishedAt ? Date.parse(workout.finishedAt) : null);
  return end === null ? null : Math.max(0, end - Date.parse(workout.startedAt));
}

/** Time in ms between each ticked set and the next. */
export function setSpacing(workout) {
  const t = tickTimes(workout);
  return t.slice(1).map((x, i) => x - t[i]);
}

/** 65000 -> "1:05", 3909000 -> "1:05:09" */
export function fmtClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const [hr, min, sec] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  const ss = String(sec).padStart(2, '0');
  return hr ? `${hr}:${String(min).padStart(2, '0')}:${ss}` : `${min}:${ss}`;
}

/** Rough calories burned, as a range (MET × kg × hours), or null without a weight and a length. */
export function calorieRange(weightKg, ms) {
  if (!weightKg || !ms) return null;
  const kcal = (met) => Math.round((met * weightKg * ms) / 3600000 / 5) * 5;
  return { low: kcal(MET_LOW), high: kcal(MET_HIGH) };
}

export const toKg = (value, units) => (units === 'lb' ? value * KG_PER_LB : value);

/** Kilograms in the given units, to one decimal. */
export const fromKg = (kg, units) => Math.round((units === 'lb' ? kg / KG_PER_LB : kg) * 10) / 10;
