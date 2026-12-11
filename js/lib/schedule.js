// Dated training plans. Days are 'YYYY-MM-DD' strings in the phone's own time zone; weeks run Monday–Sunday.

/** @typedef {import('./types.js').Program} Program */
/** @typedef {import('./types.js').Session} Session */
/** @typedef {import('./types.js').State} State */

const DAY_MS = 864e5;
const pad = (n) => String(n).padStart(2, '0');

/** The local calendar day of a Date. */
export const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Day arithmetic goes through UTC day numbers so clock changes can't shift a date.
const toNum = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};
const fromNum = (n) => new Date(n * DAY_MS).toISOString().slice(0, 10);
const mondayNum = (day) => {
  const n = toNum(day);
  return n - ((n + 3) % 7); // day 0 (1970-01-01) was a Thursday
};

export function isDay(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromNum(toNum(s)) === s;
}

/** '2027-03-07' -> "Sun, Mar 7" */
export function fmtDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export const hasSchedule = (program) => Boolean(program?.schedule?.length);
export const byDate = (a, b) => a.date.localeCompare(b.date);
const lastDay = (program) => program.schedule[program.schedule.length - 1].date;

/** Week 1 is the calendar week holding the plan's first date. */
export const weekOf = (program, day) => Math.floor((mondayNum(day) - mondayNum(program.schedule[0].date)) / 7) + 1;
export const totalWeeks = (program) => Math.max(program.weeks ?? 1, weekOf(program, lastDay(program)));
export const sessionsInWeek = (program, week) => program.schedule.filter((s) => weekOf(program, s.date) === week);
export const sessionsOn = (program, day) => program.schedule.filter((s) => s.date === day);
export const nextSession = (program, day) => program.schedule.find((s) => s.date > day && s.type !== 'rest') ?? null;
export const scheduleOver = (program, day) => day > lastDay(program);

/** Which program day a lift session uses; -1 if it's gone. */
export const dayIndexOf = (program, session) => program.days.findIndex((d) => d.id === session.dayId);

export function sessionName(program, session) {
  if (session.type === 'lift') return program.days[dayIndexOf(program, session)]?.name ?? session.title ?? 'Lift';
  return session.title || (session.type === 'rest' ? 'Rest day' : 'Run');
}

/** "Long run, 4 mi, Easy" */
export const sessionText = (program, session) =>
  [sessionName(program, session), session.miles && `${session.miles} mi`, session.detail].filter(Boolean).join(', ');

/** The workout or run that completed a session, or null. */
export function doneBy(session, state) {
  if (session.type === 'lift') {
    return state.workouts.find((w) => w.finishedAt
      && (w.scheduleDate ? w.scheduleDate === session.date : localDay(new Date(w.startedAt)) === session.date)) ?? null;
  }
  if (session.type === 'run') return state.runs.find((r) => (r.forDate || r.date) === session.date) ?? null;
  return null;
}

/** 'rest' | 'done' | 'today' | 'missed' | 'upcoming' */
export function sessionStatus(session, state, today) {
  if (session.type === 'rest') return 'rest';
  if (doneBy(session, state)) return 'done';
  if (session.date === today) return 'today';
  return session.date < today ? 'missed' : 'upcoming';
}

const round2 = (n) => Math.round(n * 100) / 100;

/** Miles planned and miles actually run in one week of the plan. */
export function weekMiles(program, state, week) {
  const sum = (xs) => round2(xs.reduce((n, x) => n + (x.miles || 0), 0));
  return {
    planned: sum(sessionsInWeek(program, week).filter((s) => s.type === 'run')),
    done: sum(state.runs.filter((r) => weekOf(program, r.date) === week)),
  };
}

/** A program item with a session's light-week or recovery-week changes applied. */
export function adjustItem(item, session) {
  let { sets } = item;
  if (session.maxSets) sets = Math.min(sets, session.maxSets);
  if (session.halfSets) return { ...item, sets: Math.ceil(sets / 2), hold: true };
  return sets === item.sets ? item : { ...item, sets };
}
