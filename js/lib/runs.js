// The run log: times, pace, and saving. Distances are miles.

import { fmtClock } from './timing.js';

/** @typedef {import('./types.js').Run} Run */

/** "31:20" or "1:05:09" -> seconds; anything else -> null. */
export function parseTime(text) {
  const m = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/.exec(String(text ?? '').trim());
  return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

export function fmtPace(seconds, miles) {
  return seconds && miles ? `${fmtClock(Math.round(seconds / miles) * 1000)} /mi` : null;
}

/** Add a run, or replace the one with the same id. */
export function saveRun(state, run) {
  const exists = state.runs.some((r) => r.id === run.id);
  return { ...state, runs: exists ? state.runs.map((r) => (r.id === run.id ? run : r)) : [...state.runs, run] };
}

export function deleteRun(state, id) {
  return { ...state, runs: state.runs.filter((r) => r.id !== id) };
}

/** "4 mi in 40:00 (10:00 /mi), avg HR 142, effort 3/10" */
export function describeRun(r) {
  const time = r.seconds ? ` in ${fmtClock(r.seconds * 1000)} (${fmtPace(r.seconds, r.miles)})` : '';
  return [
    `${r.miles} mi${time}`,
    r.avgHr && `avg HR ${r.avgHr}`,
    r.calories && `${r.calories} kcal`,
    r.effort && `effort ${r.effort}/10`,
    r.note && `"${r.note}"`,
  ].filter(Boolean).join(', ');
}
