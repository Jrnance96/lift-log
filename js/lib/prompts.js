// Prompt text for the two Claude round trips: importing a program PDF and Ask AI.

import { historyFor, workingWeight, classify } from './progression.js';
import { weekNumber } from './session.js';
import { workoutMs } from './timing.js';
import {
  localDay, hasSchedule, weekOf, totalWeeks, sessionsInWeek, sessionsOn, sessionText, sessionStatus, doneBy,
} from './schedule.js';
import { describeRun } from './runs.js';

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
- Add "load": "band" for exercises done with resistance bands.
- "weeks" and "source" are optional.
- Where an exercise matches one of my existing exercise names, use that name exactly.
If the plan gives dates, also add both of these to the program, covering every date in the plan:
  "weekNotes": ["what matters in week 1", "what matters in week 2"],
  "schedule": [
    { "date": "2027-03-07", "type": "run", "title": "Long run", "miles": 4, "detail": "Easy, conversational" },
    { "date": "2027-03-09", "type": "lift", "day": "Day 1 – Upper", "maxSets": 2 },
    { "date": "2027-03-12", "type": "rest" }
  ]
- "day" must be one of the program's day names. "detail" is the run's instructions.
- Use "maxSets" when a week limits sets per exercise, and "halfSets": true when a recovery week halves them.`;

export const COACH_SPEC = `Lift Log also accepts this block, with either part left out if it isn't needed:
{
  "liftlog": 1,
  "runs": [ { "date": "2027-03-07", "miles": 4.02, "time": "41:05", "avgHr": 145, "calories": 520 } ],
  "schedule": [ { "date": "2027-03-14", "type": "run", "title": "Long run", "miles": 4, "detail": "Cut back" } ]
}
- "runs" adds runs, or fills in ones I've logged. Use real numbers only; leave out any you don't have.
- "schedule" replaces what my current plan has on those dates. "type" is "run", "lift" (with "day", one of my program's day names) or "rest".`;

const COROS_FALLBACK = 'If COROS is not connected or a number is missing, say so plainly and review what is here; never guess a number.';

const equipmentLine = (s) =>
  `Dumbbells: ${s.dumbbell.min}–${s.dumbbell.max} ${s.units} in ${s.dumbbell.step} ${s.units} steps; weights are per dumbbell.`;

const fmtItem = (item, name) =>
  item.seconds !== undefined ? `${name} ${item.sets}×${item.seconds}s` : `${name} ${item.sets}×${item.repMin}–${item.repMax}`;

/** YYYY-MM-DD in the phone's own time zone (an evening workout stays on its day). */
export const localDate = (iso) => localDay(new Date(iso));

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

const STATUS = { done: 'done', missed: 'missed', today: 'not done yet', upcoming: 'not done yet', rest: '' };

function planLine(state, program, session, today) {
  const by = session.type === 'run' ? doneBy(session, state) : null;
  const status = STATUS[sessionStatus(session, state, today)];
  return `- ${session.date} ${session.type.toUpperCase()} ${sessionText(program, session)}${status ? `: ${status}` : ''}${by ? `, ${describeRun(by)}` : ''}`;
}

/** The plan around now: last week, this week and next week, with what got done. */
function calendarLines(state, program, today) {
  const now = Math.max(1, weekOf(program, today));
  const lines = [];
  for (const [label, week] of [['Last week', now - 1], ['This week', now], ['Next week', now + 1]]) {
    const sessions = sessionsInWeek(program, week);
    if (!sessions.length) continue;
    const note = program.weekNotes?.[week - 1];
    lines.push(`${label} (week ${week})${note ? `: ${note}` : ''}`, ...sessions.map((x) => planLine(state, program, x, today)));
  }
  return lines;
}

/** Prompt for talking over one run with Claude. */
export function buildRunPrompt(state, run, now) {
  const program = state.programs.find((p) => p.id === state.settings.activeProgramId);
  const planned = hasSchedule(program) && sessionsOn(program, run.forDate || run.date).find((x) => x.type === 'run');
  return [
    `Be my running coach and talk through my run on ${run.date} with me.`,
    '',
    `Planned: ${planned ? sessionText(program, planned) : 'this run was not on my plan'}`,
    `Logged: ${describeRun(run)}`,
    ...(hasSchedule(program) ? ['', `Today is ${localDay(now)}. My plan is ${program.name}:`, ...calendarLines(state, program, localDay(now))] : []),
    '',
    `My COROS watch recorded it. If you have a COROS connector, look up that run (splits, pace, heart rate, cadence, training load) and my sleep and recovery that day. ${COROS_FALLBACK}`,
    '',
    'Tell me briefly whether I ran it as intended, what the numbers show, and whether anything coming up should change. Then ask me one question about how it felt, so we can go from there.',
    'At the end, add one block in this format with the run\'s COROS numbers, plus any change to my plan you recommend, so I can paste it into the app:',
    '',
    COACH_SPEC,
  ].join('\n');
}

/** Prompt summarising recent training for a coaching review in the Claude app. */
export function buildAskAiPrompt(state, now, weeks = 6) {
  const { settings } = state;
  const eq = settings.dumbbell;
  const nameOf = (id) => state.exercises.find((e) => e.id === id)?.name ?? '?';
  const lines = [`I track my training in an app. Please review my recent training. Today is ${localDay(now)}.`, '', equipmentLine(settings)];

  const program = state.programs.find((p) => p.id === settings.activeProgramId);
  if (program) {
    const dated = hasSchedule(program);
    const week = dated ? Math.max(1, weekOf(program, localDay(now))) : weekNumber(settings, program);
    const of = dated ? totalWeeks(program) : program.weeks;
    lines.push('', `Current program: ${program.name}, Week ${week}${of ? ` of ${of}` : ''}`);
    for (const d of program.days) lines.push(`- ${d.name}: ${d.items.map((i) => fmtItem(i, nameOf(i.exerciseId))).join(', ')}`);
    if (dated) lines.push('', ...calendarLines(state, program, localDay(now)));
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

  const firstDay = localDate(cutoff);
  const runs = state.runs.filter((r) => r.date >= firstDay).sort((a, b) => a.date.localeCompare(b.date));
  if (runs.length) lines.push('', `Runs in the last ${weeks} weeks (oldest first):`, ...runs.map((r) => `${r.date}: ${describeRun(r)}`));

  const maxed = state.exercises.filter((ex) => {
    const latest = historyFor(ex.id, recent)[0];
    if (!latest || ex.measure === 'time' || ex.load !== 'dumbbell') return false;
    return workingWeight(latest, eq) === eq.max && (!latest.item || classify(latest, latest.item, eq) === 'hit');
  });
  if (maxed.length) lines.push('', `Maxed equipment: ${maxed.map((e) => e.name).join(', ')}`);

  lines.push(
    '',
    'Please review my progress, point out lifts that have stalled or regressed, and suggest what to change.',
    'Keep in mind my dumbbells only go up in fixed steps.',
    `My COROS watch records these workouts and my runs. If you have a COROS connector, look up the last ${weeks} weeks: heart rate and calories for the workouts above (match by date and start time), my runs, training load, sleep and recovery. Use them in the review, including how my running and lifting affect each other.`,
    COROS_FALLBACK,
    'If you suggest changes, or have COROS runs I haven\'t logged, end your reply with one import block so I can paste it into the app. For new or changed lifting workouts:',
    '',
    FORMAT_SPEC,
    '',
    COACH_SPEC,
  );
  return lines.join('\n');
}
