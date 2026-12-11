// Workout session lifecycle, program day rotation and week count.
// Every function is pure: it returns a new State and never mutates its input.

import { historyFor, computeTarget, itemForFreeWorkout } from './progression.js';
import { hasSchedule, weekOf, sessionsOn, adjustItem, localDay } from './schedule.js';

/** @typedef {import('./types.js').State} State */
/** @typedef {import('./types.js').Item} Item */
/** @typedef {import('./types.js').Entry} Entry */

export function newId() {
  return crypto.randomUUID();
}

/** @returns {State} */
export function defaultState() {
  return {
    exercises: [],
    programs: [],
    workouts: [],
    runs: [],
    settings: {
      units: 'lb',
      dumbbell: { min: 5, max: 55, step: 2.5 },
      activeProgramId: null,
      nextDayIndex: 0,
      programDaysDone: 0,
      positions: {}, // saved place in programs that aren't active: { [programId]: { nextDayIndex, programDaysDone } }
      lastBackupAt: null,
      bodyWeightKg: null, // always kg, so changing the units label can't change the weight
    },
    draft: null,
    restoreSnapshot: null,
  };
}

/** Fill anything missing (older saved data, older backups) from the defaults. */
export function hydrateState(partial) {
  const d = defaultState();
  const p = partial || {};
  return {
    ...d,
    ...p,
    settings: { ...d.settings, ...(p.settings || {}), dumbbell: { ...d.settings.dumbbell, ...(p.settings?.dumbbell || {}) } },
    runs: p.runs ?? [],
    draft: p.draft ?? null,
    restoreSnapshot: p.restoreSnapshot ?? null,
  };
}

export function weekNumber(settings, program) {
  return Math.floor(settings.programDaysDone / program.days.length) + 1;
}

export function programComplete(settings, program) {
  return Boolean(program.weeks) && settings.programDaysDone >= program.weeks * program.days.length;
}

const findExercise = (state, id) => state.exercises.find((e) => e.id === id);

/** Build a draft entry with sets pre-filled from today's target. */
function makeEntry(state, exercise, item) {
  const t = computeTarget(item, exercise, historyFor(exercise.id, state.workouts), state.settings.dumbbell);
  const n = t.reps?.length ?? t.seconds?.length ?? item.sets;
  const isTime = item.seconds !== undefined;
  const sets = Array.from({ length: n }, (_, i) => ({
    weight: t.weight,
    reps: isTime ? null : t.reps?.[i] ?? null,
    seconds: isTime ? t.seconds?.[i] ?? item.seconds : null,
    done: false,
  }));
  return { exerciseId: exercise.id, exerciseName: exercise.name, item, sets };
}

/** Start a workout from a program day ({programId, dayIndex}, plus date for a scheduled one) or a free workout (null). */
export function startWorkout(state, from, now) {
  const draft = { id: newId(), startedAt: now.toISOString(), entries: [] };
  if (from) {
    const program = state.programs.find((p) => p.id === from.programId);
    const day = program.days[from.dayIndex];
    Object.assign(draft, { programId: program.id, programName: program.name, dayIndex: from.dayIndex, dayName: day.name });
    let items = day.items;
    if (hasSchedule(program)) {
      draft.week = weekOf(program, from.date ?? localDay(now));
      const session = from.date && sessionsOn(program, from.date).find((s) => s.dayId === day.id);
      if (session) {
        draft.scheduleDate = from.date;
        items = items.map((i) => adjustItem(i, session));
      }
    } else if (program.id === state.settings.activeProgramId) {
      draft.week = weekNumber(state.settings, program);
    }
    draft.entries = items
      .map((item) => [findExercise(state, item.exerciseId), item])
      .filter(([ex]) => ex)
      .map(([ex, item]) => makeEntry(state, ex, item));
  }
  return { ...state, draft };
}

const withEntries = (state, fn) => ({ ...state, draft: { ...state.draft, entries: fn(state.draft.entries) } });
const withSets = (state, entryIndex, fn) =>
  withEntries(state, (entries) => entries.map((e, i) => (i === entryIndex ? { ...e, sets: fn(e.sets) } : e)));

export function addExercise(state, exerciseId) {
  const ex = findExercise(state, exerciseId);
  const item = itemForFreeWorkout(ex, historyFor(ex.id, state.workouts));
  return withEntries(state, (entries) => [...entries, makeEntry(state, ex, item)]);
}

export function skipExercise(state, entryIndex) {
  return withEntries(state, (entries) => entries.filter((_, i) => i !== entryIndex));
}

/** Replace an exercise for this workout only; the template is untouched. */
export function swapExercise(state, entryIndex, exerciseId) {
  const ex = findExercise(state, exerciseId);
  const old = state.draft.entries[entryIndex];
  const sameKind = (old.item?.seconds !== undefined) === (ex.measure === 'time');
  const item = old.item && sameKind
    ? { ...old.item, exerciseId: ex.id }
    : { ...itemForFreeWorkout(ex, historyFor(ex.id, state.workouts)), sets: old.item?.sets ?? old.sets.length };
  return withEntries(state, (entries) => entries.map((e, i) => (i === entryIndex ? makeEntry(state, ex, item) : e)));
}

export function addSet(state, entryIndex) {
  return withSets(state, entryIndex, (sets) => {
    const last = sets[sets.length - 1] || { weight: null, reps: null, seconds: null };
    return [...sets, { weight: last.weight, reps: last.reps, seconds: last.seconds, done: false }];
  });
}

export function removeSet(state, entryIndex, setIndex) {
  return withSets(state, entryIndex, (sets) => sets.filter((_, i) => i !== setIndex));
}

export function updateSet(state, entryIndex, setIndex, patch) {
  return withSets(state, entryIndex, (sets) => sets.map((s, i) => (i === setIndex ? { ...s, ...patch } : s)));
}

/** Tick or untick a set, saving the typed values and the time it was done. */
export function tickSet(state, entryIndex, setIndex, values, now) {
  const done = !state.draft.entries[entryIndex].sets[setIndex].done;
  return updateSet(state, entryIndex, setIndex, { ...values, done, doneAt: done ? now.toISOString() : null });
}

/** Save the draft as a finished workout and advance the program rotation. */
export function finishWorkout(state, now) {
  const workout = { ...state.draft, finishedAt: now.toISOString() };
  // Keep the weight of the day, so a later weight change doesn't rewrite old calorie estimates.
  if (state.settings.bodyWeightKg) workout.bodyWeightKg = state.settings.bodyWeightKg;
  let settings = state.settings;
  const program = state.programs.find((p) => p.id === workout.programId);
  if (program && program.id === settings.activeProgramId && workout.dayIndex !== undefined) {
    settings = {
      ...settings,
      nextDayIndex: (workout.dayIndex + 1) % program.days.length,
      programDaysDone: settings.programDaysDone + 1,
    };
  }
  // Once new training is logged, undoing an earlier restore would throw it away, so that option ends here.
  return { ...state, settings, workouts: [...state.workouts, workout], draft: null, restoreSnapshot: null };
}

export function discardWorkout(state) {
  return { ...state, draft: null };
}

export function repeatProgram(state) {
  return { ...state, settings: { ...state.settings, nextDayIndex: 0, programDaysDone: 0 } };
}

/** Switch programs, remembering where you were in the old one and resuming the new one where you left it. */
export function setActiveProgram(state, programId) {
  const st = state.settings;
  const positions = { ...(st.positions || {}) };
  if (st.activeProgramId) positions[st.activeProgramId] = { nextDayIndex: st.nextDayIndex, programDaysDone: st.programDaysDone };
  const resume = positions[programId] || { nextDayIndex: 0, programDaysDone: 0 };
  delete positions[programId];
  return { ...state, settings: { ...st, activeProgramId: programId, ...resume, positions } };
}

/** Remove a program; past workouts keep their snapshot names. */
export function deleteProgram(state, programId) {
  const positions = { ...(state.settings.positions || {}) };
  delete positions[programId];
  const settings = state.settings.activeProgramId === programId
    ? { ...state.settings, activeProgramId: null, nextDayIndex: 0, programDaysDone: 0, positions }
    : { ...state.settings, positions };
  return { ...state, settings, programs: state.programs.filter((p) => p.id !== programId) };
}
