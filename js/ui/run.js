// Log or edit one run, and hand it to Claude to talk over.

import { h, toast, shareText } from './dom.js';
import { update } from '../store.js';
import { newId } from '../lib/session.js';
import { saveRun, deleteRun, fmtPace } from '../lib/runs.js';
import { isDay, localDay, fmtDay, hasSchedule, sessionsOn, sessionText } from '../lib/schedule.js';
import { buildRunPrompt } from '../lib/prompts.js';

// Kept across re-renders, so switching to the watch app to look up numbers doesn't clear the form.
let form = null; // { key, values }

const num = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

function startingValues(run, forDate, today) {
  const sec = run?.seconds ?? null;
  return {
    date: run?.date ?? (forDate && forDate <= today ? forDate : today),
    miles: run?.miles ?? '',
    min: sec === null ? '' : Math.floor(sec / 60),
    sec: sec === null ? '' : sec % 60,
    avgHr: run?.avgHr ?? '',
    calories: run?.calories ?? '',
    effort: run?.effort ?? '',
    note: run?.note ?? '',
  };
}

export function render(root, state, params, query) {
  const run = state.runs.find((r) => r.id === params[0]);
  root.append(h('a', { href: '#/home', class: 'small' }, '← Home'), h('h1', {}, run ? 'Run' : 'Log run'));
  if (params[0] && !run) {
    root.append(h('p', { class: 'muted' }, 'That run isn\'t here any more.'));
    return;
  }

  const today = localDay(new Date());
  const asked = query?.get('for');
  const forDate = run ? run.forDate ?? null : isDay(asked) ? asked : null;
  const key = run ? JSON.stringify(run) : `new ${forDate} ${today}`;
  if (form?.key !== key) form = { key, values: startingValues(run, forDate, today) };
  const v = form.values;

  const program = state.programs.find((p) => p.id === state.settings.activeProgramId);
  const planned = hasSchedule(program) && sessionsOn(program, forDate ?? v.date).find((s) => s.type === 'run');
  if (planned) {
    root.append(h('div', { class: 'card' }, h('div', { class: 'eyebrow' }, `Planned · ${fmtDay(planned.date)}`), h('p', { style: 'margin:0' }, sessionText(program, planned))));
  }

  const pace = h('p', { class: 'muted num', style: 'margin:8px 0 0' });
  const err = h('p', { class: 'error', role: 'alert', style: 'margin:12px 0 0' });
  const seconds = () => (num(v.min) ?? 0) * 60 + (num(v.sec) ?? 0);
  const drawPace = () => {
    const p = fmtPace(seconds(), num(v.miles));
    pace.textContent = p ? `Pace ${p}` : '';
  };
  const bind = (el, field) => {
    el.id = `run-${field}`;
    el.value = v[field];
    el.addEventListener('input', () => { v[field] = el.value; drawPace(); });
    return el;
  };
  const number = (field, mode, extra = {}) => bind(h('input', { type: 'number', inputmode: mode, min: '0', ...extra }), field);
  const labelled = (field, text, el) => h('div', { class: 'grow' }, h('label', { for: `run-${field}` }, text), el);

  root.append(h('div', { class: 'card' },
    labelled('date', 'Date', bind(h('input', { type: 'date', max: today }), 'date')),
    labelled('miles', 'Distance (miles)', number('miles', 'decimal', { step: '0.01' })),
    h('div', { class: 'row' },
      labelled('min', 'Minutes', number('min', 'numeric')),
      labelled('sec', 'Seconds', number('sec', 'numeric', { max: '59' }))),
    pace,
    labelled('effort', 'How hard did it feel?', bind(h('select', {},
      h('option', { value: '' }, 'Choose…'),
      Array.from({ length: 10 }, (_, i) => h('option', { value: String(i + 1) }, `${i + 1}${{ 1: ' (very easy)', 4: ' (moderate)', 7: ' (hard)', 10: ' (all out)' }[i + 1] ?? ''}`))), 'effort')),
    h('div', { class: 'row' },
      labelled('avgHr', 'Avg heart rate', number('avgHr', 'numeric')),
      labelled('calories', 'Calories', number('calories', 'numeric'))),
    labelled('note', 'Note', bind(h('textarea', { style: 'min-height:80px', placeholder: 'Optional' }), 'note')),
    err,
    h('button', { class: 'primary block', style: 'margin-top:16px', onclick: save }, 'Save run')));
  drawPace();

  if (run) {
    root.append(
      h('div', { class: 'card' },
        h('h3', {}, 'Talk it over with Claude'),
        h('p', { class: 'muted small' }, 'Claude can add your COROS numbers if it\'s connected. Paste its reply back to save them, or to change your plan.'),
        h('button', { class: 'primary block', onclick: () => shareText(buildRunPrompt(state, run, new Date()), 'Copied — paste it into Claude') }, 'Share to Claude'),
        h('a', { class: 'btn block', style: 'margin-top:8px', href: '#/import?from=ai' }, 'Paste Claude\'s reply')),
      h('button', {
        class: 'ghost danger block',
        onclick: () => {
          if (confirm('Delete this run?')) update((s) => deleteRun(s, run.id), ['runs']).then(() => { location.hash = '#/home'; toast('Run deleted'); });
        },
      }, 'Delete run'));
  }

  function save() {
    const fail = (msg) => { err.textContent = msg; };
    const miles = num(v.miles);
    const hr = v.avgHr === '' ? null : num(v.avgHr);
    const kcal = v.calories === '' ? null : num(v.calories);
    if (!isDay(v.date)) return fail('Pick a date.');
    if (!(miles > 0 && miles <= 200)) return fail('Enter the distance in miles.');
    if ((num(v.sec) ?? 0) > 59 || (num(v.min) ?? 0) < 0 || (num(v.sec) ?? 0) < 0) return fail('Seconds go from 0 to 59.');
    if (hr !== null && !(hr >= 30 && hr <= 250)) return fail('Check the heart rate.');
    if (kcal !== null && !(kcal >= 0 && kcal <= 20000)) return fail('Check the calories.');
    const saved = {
      ...run,
      id: run?.id ?? newId(),
      date: v.date,
      ...(forDate ? { forDate } : {}),
      miles: Math.round(miles * 100) / 100,
      seconds: Math.round(seconds()) || null,
      avgHr: hr === null ? null : Math.round(hr),
      calories: kcal === null ? null : Math.round(kcal),
      effort: v.effort === '' ? null : Number(v.effort),
      note: v.note.trim(),
      source: run?.source ?? 'manual',
      loggedAt: run?.loggedAt ?? new Date().toISOString(),
    };
    form = null;
    update((s) => saveRun(s, saved), ['runs']);
    toast('Run saved');
    // Replace, so Back doesn't return to a blank form and log the run twice.
    if (!run) location.replace(`#/run/${saved.id}`);
    return undefined;
  }
}
