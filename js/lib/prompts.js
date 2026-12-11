// Prompt text for the two Claude round trips: importing a program PDF and Ask AI.

import { historyFor, workingWeight, classify } from './progression.js';
import { weekNumber } from './session.js';
import { workoutMs } from './timing.js';

/** @typedef {import('./types.js').State} State */
/** @typedef {import('./types.js').Settings} Settings */

export const FORMAT_SPEC = `Lift Log import format (JSON):
{
  "liftlog": 1,
  "programs": [
    {
      "name": "Program name",
      "weeks": 12,
      "source": "where it came from",
      "days": [
        {
          "name": "Day 1 – Upper",
          "items": [
            { "exercise": "Bent Over Dumbbell Row", "sets": 4, "repMin": 8, "repMax": 10 },
            { "exercise": "Plank", "sets": 3, "seconds": 20, "load": "bodyweight" }
          ]
        }
      ]
    }
  ]
}
Rules:
- Templates hold sets and rep ranges only, never weights.
- A fixed rep count like "10 reps" is repMin 10 and repMax 10.
- Use "seconds" instead of repMin/repMax for timed holds.
- Add "load": "bodyweight" for exercises done without dumbbells.
- "weeks" and "source" are optional.
- Where an exercise matches one of my existing exercise names, use that name exactly.`;

const equipmentLine = (s) =>
  `Dumbbells: ${s.dumbbell.min}–${s.dumbbell.max} ${s.units} in ${s.dumbbell.step} ${s.units} steps; weights are per dumbbell.`;

const fmtItem = (item, name) =>
  item.seconds !== undefined ? `${name} ${item.sets}×${item.seconds}s` : `${name} ${item.sets}×${item.repMin}–${item.repMax}`;

/** YYYY-MM-DD in the phone's own time zone (an evening workout stays on its day). */
export function localDate(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "2026-11-28 18:05, 52 min" — enough for Claude to find the same workout on the watch. */
function whenAndHowLong(w) {
  const d = new Date(w.startedAt);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const min = Math.round((workoutMs(w) ?? 0) / 60000);
  return `${localDate(w.startedAt)} ${time}${min ? `, ${min} min` : ''}`;
}

const fmtSet = (s) => (s.seconds ? `${s.seconds}s` : s.weight ? `${s.weight}×${s.reps}` : `${s.reps} reps`);

/** Prompt to paste into the Claude app together with a program PDF. */
export function buildImportPrompt(exerciseNames, settings) {
  return [
    'Convert the attached workout program into my workout app\'s import format.',
    '',
    FORMAT_SPEC,
    '',
    equipmentLine(settings),
    `My existing exercise names: ${exerciseNames.length ? exerciseNames.join(', ') : '(none yet)'}`,
    '',
    'Reply with only the JSON block.',
  ].join('\n');
}

/** Prompt summarising recent training for a coaching review in the Claude app. */
export function buildAskAiPrompt(state, now, weeks = 6) {
  const { settings } = state;
  const eq = settings.dumbbell;
  const nameOf = (id) => state.exercises.find((e) => e.id === id)?.name ?? '?';
  const lines = ['I track my strength training in an app. Please review my recent training.', '', equipmentLine(settings)];

  const program = state.programs.find((p) => p.id === settings.activeProgramId);
  if (program) {
    const week = weekNumber(settings, program);
    lines.push('', `Current program: ${program.name}, Week ${week}${program.weeks ? ` of ${program.weeks}` : ''}`);
    for (const d of program.days) lines.push(`- ${d.name}: ${d.items.map((i) => fmtItem(i, nameOf(i.exerciseId))).join(', ')}`);
  }

  const cutoff = new Date(now.getTime() - weeks * 7 * 864e5).toISOString();
  const recent = state.workouts
    .filter((w) => w.finishedAt && w.finishedAt >= cutoff)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  lines.push('', `Sessions in the last ${weeks} weeks (oldest first):`);
  if (!recent.length) lines.push('(none)');
  for (const w of recent) {
    const parts = w.entries
      .map((e) => [e, e.sets.filter((s) => s.done)])
      .filter(([, done]) => done.length)
      .map(([e, done]) => `${e.exerciseName} ${done.map(fmtSet).join(', ')}`);
    if (parts.length) lines.push(`${whenAndHowLong(w)}, ${w.dayName || 'Free workout'}: ${parts.join('; ')}`);
  }

  const maxed = state.exercises.filter((ex) => {
    const latest = historyFor(ex.id, recent)[0];
    if (!latest || ex.measure === 'time' || ex.load === 'bodyweight') return false;
    return workingWeight(latest, eq) === eq.max && (!latest.item || classify(latest, latest.item, eq) === 'hit');
  });
  if (maxed.length) lines.push('', `Maxed equipment: ${maxed.map((e) => e.name).join(', ')}`);

  lines.push(
    '',
    'Please review my progress, point out lifts that have stalled or regressed, and suggest what to change.',
    'Keep in mind my dumbbells only go up in fixed steps.',
    `My COROS watch records these workouts and my runs. If you have a COROS connector, look up the last ${weeks} weeks: heart rate and calories for the workouts above (match by date and start time), my runs, training load, sleep and recovery. Use them in the review, including how my running and lifting affect each other.`,
    'If COROS is not connected or a number is missing, say so plainly and review what is here; never guess a number.',
    'If you suggest changes to my workouts, end your reply with one import block in this format so I can paste it into the app:',
    '',
    FORMAT_SPEC,
  );
  return lines.join('\n');
}
