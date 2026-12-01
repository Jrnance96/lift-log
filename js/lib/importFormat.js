// The Claude round-trip import format (spec §8.6): find the JSON block in a
// pasted reply, validate it, plan how names map to exercises, and apply it.

import { newId } from './session.js';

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

/** Check an import object against format version 1. */
export function validateImport(obj) {
  const errors = [];
  if (!obj || obj.liftlog !== 1) errors.push('liftlog: must be 1');
  if (!Array.isArray(obj?.programs) || obj.programs.length === 0) errors.push('programs: needs at least one program');
  (Array.isArray(obj?.programs) ? obj.programs : []).forEach((p, pi) => {
    const pp = `programs[${pi}]`;
    if (!isName(p?.name)) errors.push(`${pp}: name is required`);
    if (p?.weeks !== undefined && !isInt(p.weeks, 1, 52)) errors.push(`${pp}: weeks must be 1–52`);
    if (!Array.isArray(p?.days) || p.days.length === 0) { errors.push(`${pp}: needs at least one day`); return; }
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
        if (it?.load !== undefined && it.load !== 'bodyweight' && it.load !== 'dumbbell') {
          errors.push(`${ip}: load must be "bodyweight" or "dumbbell"`);
        }
      });
    });
  });
  return errors.length ? { ok: false, errors } : { ok: true, data: obj };
}

/** Lowercase, letters/digits only, plural "s" dropped, so "Planks" matches "Plank". */
export function normalizeName(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/)
    .filter(Boolean).map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ');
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

/** Decide program names and how each imported exercise name maps to the library. */
export function planImport(data, state) {
  const taken = new Set(state.programs.map((p) => p.name));
  const programs = data.programs.map((src) => {
    let name = src.name.trim();
    for (let n = 2; taken.has(name); n++) name = `${src.name.trim()} (${n})`;
    taken.add(name);
    return { name, origName: src.name, src };
  });

  const names = [...new Set(allItems(data.programs).map((i) => i.exercise.trim()))];
  const matches = names.map((importName) => {
    const key = normalizeName(importName);
    const existing = state.exercises.find((e) => [e.name, ...e.aliases].some((n) => normalizeName(n) === key));
    if (existing) return { importName, status: 'existing', exerciseId: existing.id };
    const candidates = state.exercises
      .filter((e) => isClose(key, normalizeName(e.name)))
      .map((e) => ({ id: e.id, name: e.name }));
    return candidates.length ? { importName, status: 'close', candidates } : { importName, status: 'new' };
  });
  return { programs, matches };
}

/** Add the planned programs (and any new exercises). Past workouts are never touched. */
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
  const programs = plan.programs.map(({ name, src }) => ({
    id: newId(), name, ...(src.source ? { source: src.source } : {}), ...(src.weeks ? { weeks: src.weeks } : {}),
    createdAt: now.toISOString(), origin,
    days: src.days.map((d) => ({ id: newId(), name: d.name, items: d.items.map(toItem) })),
  }));
  return { ...state, exercises, programs: [...state.programs, ...programs] };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Human-readable preview lines for the import screen. */
export function describePlan(plan) {
  const lines = plan.programs.map(({ name, src }) => {
    const unique = new Set(src.days.flatMap((d) => d.items.map((i) => i.exercise.trim()))).size;
    return `Adds program "${name}" (${plural(src.days.length, 'day')}, ${plural(unique, 'exercise')})`;
  });
  const fresh = plan.matches.filter((m) => m.status === 'new').length;
  if (fresh) lines.push(plural(fresh, 'new exercise'));
  return lines;
}
