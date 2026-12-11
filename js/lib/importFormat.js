// The Claude round-trip import format (spec §8.6): find the JSON block in a
// pasted reply, validate it, plan how names map to exercises, and apply it.

import { newId } from './session.js';
import { isDay, fmtDay, byDate, hasSchedule, sessionText } from './schedule.js';
import { parseTime, saveRun } from './runs.js';

/** @typedef {import('./types.js').State} State */

const NO_BLOCK = 'No import block found in the pasted text.';

/** Index of the brace closing the object that opens at `start`, string-aware; -1 if unbalanced. */
function matchBrace(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

function findBlock(t) {
  for (let i = t.indexOf('{'); i !== -1; i = t.indexOf('{', i + 1)) {
    const end = matchBrace(t, i);
    const candidate = end === -1 ? t.slice(i) : t.slice(i, end + 1);
    if (candidate.includes('"liftlog"')) return candidate;
  }
  return null;
}

/**
 * Pull the first {...} block containing "liftlog" out of free text and parse it.
 * Valid JSON is parsed as-is (so curly quotes inside names survive); only if that
 * fails are smart quotes straightened and trailing commas removed.
 */
export function extractJson(text) {
  const base = String(text)
    .replace(/[\uFEFF\u200B\u200C\u200D\u2060]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/```[a-zA-Z]*/g, '');
  const loose = base.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  let lastError = null;
  for (const t of [base, loose]) {
    const block = findBlock(t);
    if (!block) continue;
    for (const candidate of [block, block.replace(/,\s*([}\]])/g, '$1')]) {
      try {
        return { ok: true, value: JSON.parse(candidate) };
      } catch (e) {
        lastError = e;
      }
    }
  }
  if (!lastError) return { ok: false, error: NO_BLOCK };
  return { ok: false, error: `Couldn't read the import block: ${lastError.message}` };
}

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isName = (v) => typeof v === 'string' && v.trim().length > 0;

const missing = (v) => v === undefined || v === null;
const isNum = (v, lo, hi) => typeof v === 'number' && v > lo && v <= hi;
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const noDay = (name, days) => `"${name}" isn't one of the plan's days (${days.map((d) => d.name).join(', ')})`;

function checkSession(s, path, errors) {
  if (!isDay(s?.date)) errors.push(`${path}: date must be a real date like 2027-03-07`);
  if (!['lift', 'run', 'rest'].includes(s?.type)) errors.push(`${path}: type must be "lift", "run" or "rest"`);
  if (s?.type === 'lift' && !isName(s.day)) errors.push(`${path}: a lift needs "day"`);
  if (s?.type === 'run' && !isName(s.title)) errors.push(`${path}: a run needs a title`);
  if (!missing(s?.miles) && !isNum(s.miles, 0, 200)) errors.push(`${path}: miles must be a number`);
  if (!missing(s?.maxSets) && !isInt(s.maxSets, 1, 10)) errors.push(`${path}: maxSets must be 1–10`);
}

function checkRun(r, path, errors) {
  if (!isDay(r?.date)) errors.push(`${path}: date must be a real date like 2027-03-07`);
  if (!isNum(r?.miles, 0, 200)) errors.push(`${path}: miles must be a number above 0`);
  if (!missing(r?.time) && parseTime(r.time) === null) errors.push(`${path}: time must look like "31:20" or "1:05:09"`);
  if (!missing(r?.avgHr) && !isInt(r.avgHr, 30, 250)) errors.push(`${path}: avgHr must be 30–250`);
  if (!missing(r?.calories) && !isInt(r.calories, 0, 20000)) errors.push(`${path}: calories must be a whole number`);
  if (!missing(r?.effort) && !isInt(r.effort, 1, 10)) errors.push(`${path}: effort must be 1–10`);
}

/** Check an import object against format version 1. */
export function validateImport(obj) {
  const errors = [];
  const some = (v) => Array.isArray(v) && v.length > 0;
  if (!obj || obj.liftlog !== 1) errors.push('liftlog: must be 1');
  if (![obj?.programs, obj?.runs, obj?.schedule].some(some)) errors.push('programs: needs at least one program, run or schedule change');
  if (some(obj?.runs)) obj.runs.forEach((r, i) => checkRun(r, `runs[${i}]`, errors));
  if (some(obj?.schedule)) obj.schedule.forEach((x, i) => checkSession(x, `schedule[${i}]`, errors));
  (Array.isArray(obj?.programs) ? obj.programs : []).forEach((p, pi) => {
    const pp = `programs[${pi}]`;
    if (!isName(p?.name)) errors.push(`${pp}: name is required`);
    if (p?.weeks !== undefined && !isInt(p.weeks, 1, 52)) errors.push(`${pp}: weeks must be 1–52`);
    if (!Array.isArray(p?.days) || p.days.length === 0) { errors.push(`${pp}: needs at least one day`); return; }
    if (p.weekNotes !== undefined && !(Array.isArray(p.weekNotes) && p.weekNotes.every((n) => typeof n === 'string'))) errors.push(`${pp}: weekNotes must be a list of text`);
    if (p.schedule !== undefined && !Array.isArray(p.schedule)) errors.push(`${pp}: schedule must be a list`);
    (Array.isArray(p.schedule) ? p.schedule : []).forEach((x, si) => {
      const sp = `${pp}.schedule[${si}]`;
      checkSession(x, sp, errors);
      if (x?.type === 'lift' && isName(x.day) && !p.days.some((d) => isName(d?.name) && sameName(d.name, x.day))) errors.push(`${sp}: ${noDay(x.day, p.days)}`);
    });
    p.days.forEach((d, di) => {
      const dp = `${pp}.days[${di}]`;
      if (!isName(d?.name)) errors.push(`${dp}: name is required`);
      if (!Array.isArray(d?.items) || d.items.length === 0) { errors.push(`${dp}: needs at least one exercise`); return; }
      d.items.forEach((it, ii) => {
        const ip = `${dp}.items[${ii}]`;
        if (!isName(it?.exercise)) errors.push(`${ip}: exercise name is required`);
        if (!isInt(it?.sets, 1, 10)) errors.push(`${ip}: sets must be 1–10`);
        if (it?.seconds !== undefined) {
          if (!isInt(it.seconds, 1, 3600)) errors.push(`${ip}: seconds must be 1–3600`);
        } else if (!isInt(it?.repMin, 1, 100) || !isInt(it?.repMax, 1, 100) || it.repMin > it.repMax) {
          errors.push(`${ip}: needs repMin ≤ repMax (1–100) or seconds`);
        }
        if (it?.load !== undefined && !['bodyweight', 'dumbbell', 'band'].includes(it.load)) {
          errors.push(`${ip}: load must be "bodyweight", "dumbbell" or "band"`);
        }
      });
    });
  });
  return errors.length ? { ok: false, errors } : { ok: true, data: obj };
}

/** Lowercase, letters/digits only, plural "s" dropped, "DB" spelled out, so "DB Curls" matches "Dumbbell Curl". */
export function normalizeName(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/)
    .filter(Boolean).map((w) => (w === 'db' ? 'dumbbell' : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ');
}

function levenshtein(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

function isClose(a, b) {
  if (levenshtein(a, b) <= 2) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 5 && long.includes(short);
}

const allItems = (programs) => programs.flatMap((p) => p.days.flatMap((d) => d.items));

/** An imported schedule entry, pointing at a program day by id so renaming the day doesn't break it. */
function toSession(x, days) {
  const out = { date: x.date, type: x.type };
  if (x.type === 'lift') out.dayId = days.find((d) => sameName(d.name, x.day)).id;
  for (const k of ['title', 'detail', 'miles', 'maxSets']) if (!missing(x[k]) && x[k] !== '') out[k] = x[k];
  if (x.halfSets === true) out.halfSets = true;
  return out;
}

function applyRun(state, { src, existingId }, now) {
  const old = state.runs.find((r) => r.id === existingId);
  const seconds = missing(src.time) ? null : parseTime(src.time);
  return saveRun(state, {
    ...old,
    id: old?.id ?? newId(),
    date: src.date,
    miles: src.miles,
    seconds: seconds ?? old?.seconds ?? null,
    avgHr: src.avgHr ?? old?.avgHr ?? null,
    calories: src.calories ?? old?.calories ?? null,
    // How it felt is yours to say, so what you typed wins.
    effort: old?.effort ?? src.effort ?? null,
    note: old?.note || src.note || '',
    source: 'claude',
    loggedAt: old?.loggedAt ?? now.toISOString(),
  });
}

/** Decide program names and how each imported exercise name maps to the library. */
export function planImport(data, state) {
  const taken = new Set(state.programs.map((p) => p.name));
  const sources = data.programs ?? [];
  const programs = sources.map((src) => {
    let name = src.name.trim();
    for (let n = 2; taken.has(name); n++) name = `${src.name.trim()} (${n})`;
    taken.add(name);
    return { name, origName: src.name, src };
  });

  const names = [...new Set(allItems(sources).map((i) => i.exercise.trim()))];
  const matches = names.map((importName) => {
    const key = normalizeName(importName);
    const existing = state.exercises.find((e) => [e.name, ...e.aliases].some((n) => normalizeName(n) === key));
    if (existing) return { importName, status: 'existing', exerciseId: existing.id };
    const candidates = state.exercises
      .filter((e) => isClose(key, normalizeName(e.name)))
      .map((e) => ({ id: e.id, name: e.name }));
    return candidates.length ? { importName, status: 'close', candidates } : { importName, status: 'new' };
  });

  // A run already logged that day gets filled in instead of duplicated.
  const used = new Set();
  const runs = (data.runs ?? []).map((src) => {
    const existing = state.runs.find((r) => r.date === src.date && !used.has(r.id));
    if (existing) used.add(existing.id);
    return { src, existingId: existing?.id ?? null };
  });

  const errors = [];
  const active = state.programs.find((p) => p.id === state.settings.activeProgramId);
  let changes = [];
  if (data.schedule?.length) {
    if (!hasSchedule(active)) errors.push('This changes a training calendar, but your active program doesn\'t have a calendar.');
    else {
      for (const x of data.schedule) {
        if (x.type === 'lift' && !active.days.some((d) => sameName(d.name, x.day))) errors.push(`${x.date}: ${noDay(x.day, active.days)}`);
      }
      if (!errors.length) changes = data.schedule.map((x) => toSession(x, active.days));
    }
  }
  return { programs, matches, runs, changes, changeProgram: changes.length ? active : null, errors };
}

/** Add the planned programs, runs and calendar changes. Past workouts are never touched. */
export function applyImport(state, plan, choices, origin, now) {
  const exercises = state.exercises.map((e) => ({ ...e, aliases: [...e.aliases] }));
  const items = allItems(plan.programs.map((p) => p.src));
  const idFor = new Map();
  const createdByKey = new Map();

  for (const m of plan.matches) {
    const chosen = m.status === 'close' ? choices[m.importName] : undefined;
    if (m.status === 'existing') {
      idFor.set(m.importName, m.exerciseId);
    } else if (chosen && chosen !== 'new') {
      exercises.find((e) => e.id === chosen).aliases.push(m.importName);
      idFor.set(m.importName, chosen);
    } else {
      const key = normalizeName(m.importName);
      if (!createdByKey.has(key)) {
        const sample = items.find((i) => i.exercise.trim() === m.importName);
        const ex = {
          id: newId(), name: m.importName, aliases: [],
          measure: sample.seconds !== undefined ? 'time' : 'reps',
          load: sample.load || 'dumbbell',
        };
        exercises.push(ex);
        createdByKey.set(key, ex.id);
      }
      idFor.set(m.importName, createdByKey.get(key));
    }
  }

  const toItem = (i) => {
    const exerciseId = idFor.get(i.exercise.trim());
    return i.seconds !== undefined
      ? { exerciseId, sets: i.sets, seconds: i.seconds }
      : { exerciseId, sets: i.sets, repMin: i.repMin, repMax: i.repMax };
  };
  // An exercise first imported as bodyweight, before bands were an option, becomes a band exercise.
  for (const i of items) {
    const ex = exercises.find((e) => e.id === idFor.get(i.exercise.trim()));
    if (i.load === 'band' && ex.load === 'bodyweight') ex.load = 'band';
  }

  const programs = plan.programs.map(({ name, src }) => {
    const days = src.days.map((d) => ({ id: newId(), name: d.name, items: d.items.map(toItem) }));
    return {
      id: newId(), name, ...(src.source ? { source: src.source } : {}), ...(src.weeks ? { weeks: src.weeks } : {}),
      createdAt: now.toISOString(), origin, days,
      ...(src.schedule?.length ? { schedule: src.schedule.map((x) => toSession(x, days)).sort(byDate) } : {}),
      ...(src.weekNotes ? { weekNotes: src.weekNotes } : {}),
    };
  });

  const changed = new Set(plan.changes.map((c) => c.date));
  const kept = state.programs.map((p) => (p.id !== plan.changeProgram?.id ? p
    : { ...p, schedule: [...p.schedule.filter((x) => !changed.has(x.date)), ...plan.changes].sort(byDate) }));
  const next = { ...state, exercises, programs: [...kept, ...programs] };
  return plan.runs.reduce((st, r) => applyRun(st, r, now), next);
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Human-readable preview lines for the import screen. */
export function describePlan(plan) {
  const lines = plan.programs.map(({ name, src }) => {
    const unique = new Set(src.days.flatMap((d) => d.items.map((i) => i.exercise.trim()))).size;
    const dates = (src.schedule ?? []).map((x) => x.date).sort();
    const when = dates.length ? `, ${fmtDay(dates[0])} to ${fmtDay(dates[dates.length - 1])}` : '';
    return `Adds program "${name}" (${plural(src.days.length, 'day')}, ${plural(unique, 'exercise')}${when})`;
  });
  const fresh = plan.matches.filter((m) => m.status === 'new').length;
  if (fresh) lines.push(plural(fresh, 'new exercise'));
  const updated = plan.runs.filter((r) => r.existingId).length;
  if (plan.runs.length > updated) lines.push(`Adds ${plural(plan.runs.length - updated, 'run')}`);
  if (updated) lines.push(`Updates ${plural(updated, 'run')}`);
  for (const c of plan.changes) lines.push(`Changes ${fmtDay(c.date)} to: ${sessionText(plan.changeProgram, c)}`);
  return lines;
}
