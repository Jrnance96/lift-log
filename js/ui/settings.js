// Settings: Ask AI, backup/restore, units, dumbbells, exercise names.

import { h, toast, shareText } from './dom.js';
import { update } from '../store.js';
import { buildAskAiPrompt, localDate } from '../lib/prompts.js';
import { serializeBackup, parseBackup, restoreBackup, undoRestore, markBackedUp } from '../lib/backup.js';
import { toKg, fromKg } from '../lib/timing.js';

const ALL_KEYS = ['exercises', 'programs', 'workouts', 'settings', 'draft', 'restoreSnapshot'];
const ASK_WEEKS = 6;

export function render(root, state) {
  root.append(h('h1', {}, 'Settings'), askAiCard(state), backupCard(state), weightCard(state), equipmentCard(state), exercisesCard(state));
}

function askAiCard(state) {
  const cutoff = Date.now() - ASK_WEEKS * 7 * 864e5;
  const n = state.workouts.filter((w) => w.finishedAt && Date.parse(w.finishedAt) >= cutoff).length;
  return h('div', { class: 'card', id: 'ask-ai' },
    h('h2', { style: 'margin-top:0' }, 'Ask AI'),
    h('p', { class: 'muted small' }, `Sends your last ${ASK_WEEKS} weeks (${n} workout${n === 1 ? '' : 's'}), your program and your dumbbell range to the Claude app for a review. If Claude suggests new workouts, paste its reply back to add them.`),
    h('button', {
      class: 'primary block',
      onclick: () => shareText(buildAskAiPrompt(state, new Date(), ASK_WEEKS), 'Summary copied — paste it into Claude'),
    }, 'Share to Claude'),
    h('a', { class: 'btn block', style: 'margin-top:8px', href: '#/import?from=ai' }, 'Paste Claude\'s reply'));
}

function backupCard(state) {
  const last = state.settings.lastBackupAt;
  const file = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', 'aria-label': 'Backup file' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    const parsed = parseBackup(await f.text());
    if (!parsed.ok) { toast(parsed.error); return; }
    if (!confirm('Replace all data with this backup? You can undo until the next restore.')) return;
    await update((s) => restoreBackup(s, parsed.data), ALL_KEYS);
    toast('Backup restored');
  });

  const exportNow = () => {
    const now = new Date();
    const blob = new Blob([serializeBackup(state, now)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `liftlog-backup-${localDate(now.toISOString())}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    update((s) => markBackedUp(s, now), ['settings']);
  };

  return h('div', { class: 'card' },
    h('h2', { style: 'margin-top:0' }, 'Backup'),
    h('p', { class: 'muted small' }, last ? `Last backup: ${new Date(last).toLocaleDateString()}` : 'Never backed up. Your data lives only on this phone.'),
    h('div', { class: 'row wrap' },
      h('button', { class: 'primary', onclick: exportNow }, 'Export backup'),
      h('button', { onclick: () => file.click() }, 'Restore…'),
      state.restoreSnapshot && h('button', {
        onclick: () => {
          if (confirm('Undo the restore and go back to the data you had before it?')) {
            update(undoRestore, ALL_KEYS).then(() => toast('Restore undone'));
          }
        },
      }, 'Undo restore')),
    file);
}

function weightCard(state) {
  const { units, bodyWeightKg } = state.settings;
  const shown = () => (bodyWeightKg ? String(fromKg(bodyWeightKg, units)) : '');
  const err = h('p', { class: 'error small', style: 'margin:4px 0 0' });
  const input = h('input', { id: 'body-weight', type: 'number', inputmode: 'decimal', min: '0', step: '0.1' });
  input.value = shown();
  input.addEventListener('change', () => {
    const v = parseFloat(input.value);
    const kg = input.value === '' ? null : toKg(v, units);
    if (kg !== null && !(kg >= 30 && kg <= 300)) {
      err.textContent = `That doesn't look like a body weight in ${units}.`;
      return;
    }
    update((s) => ({ ...s, settings: { ...s.settings, bodyWeightKg: kg } }), ['settings']).then(() => toast('Weight saved'));
  });
  return h('div', { class: 'card' },
    h('h2', { style: 'margin-top:0' }, 'Your weight'),
    h('p', { class: 'muted small' }, 'Used only to estimate calories. It stays on this phone and in your backup files.'),
    h('label', { for: 'body-weight' }, `Body weight (${units})`), input, err);
}

function equipmentCard(state) {
  const { units, dumbbell } = state.settings;
  const unitSel = h('select', { id: 'units' }, h('option', { value: 'lb' }, 'lb'), h('option', { value: 'kg' }, 'kg'));
  unitSel.value = units;
  unitSel.addEventListener('change', () => update((s) => ({ ...s, settings: { ...s.settings, units: unitSel.value } }), ['settings']));

  const field = (id, label, value) => [h('label', { for: id }, label), h('input', { id, type: 'number', inputmode: 'decimal', value: String(value) })];
  const err = h('p', { class: 'error small' });
  const save = () => {
    const [min, max, step] = ['dmin', 'dmax', 'dstep'].map((id) => parseFloat(document.getElementById(id).value));
    if (!(min > 0 && max > min && step > 0 && step <= max - min)) {
      err.textContent = 'Check the numbers: lightest must be above 0, heaviest above lightest, and the step above 0.';
      return;
    }
    err.textContent = '';
    update((s) => ({ ...s, settings: { ...s.settings, dumbbell: { min, max, step } } }), ['settings']).then(() => toast('Dumbbells saved'));
  };

  return h('div', { class: 'card' },
    h('h2', { style: 'margin-top:0' }, 'Units & dumbbells'),
    h('label', { for: 'units' }, 'Units'), unitSel,
    h('p', { class: 'muted small', style: 'margin-top:4px' }, 'Changes the label only; logged numbers aren\'t converted.'),
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, field('dmin', 'Lightest', dumbbell.min)),
      h('div', { class: 'grow' }, field('dmax', 'Heaviest', dumbbell.max)),
      h('div', { class: 'grow' }, field('dstep', 'Step', dumbbell.step))),
    err,
    h('button', { class: 'block', style: 'margin-top:12px', onclick: save }, 'Save dumbbells'));
}

function exercisesCard(state) {
  const sorted = [...state.exercises].sort((a, b) => a.name.localeCompare(b.name));
  return h('div', { class: 'card' },
    h('h2', { style: 'margin-top:0' }, 'Exercises'),
    h('p', { class: 'muted small' }, 'Rename an exercise here. Past workouts keep the name they were logged under.'),
    sorted.length ? sorted.map((ex) => {
      const input = h('input', { value: ex.name, 'aria-label': `Rename ${ex.name}` });
      input.addEventListener('change', () => {
        const name = input.value.trim();
        if (!name || name === ex.name) { input.value = ex.name; return; }
        update((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === ex.id ? { ...e, name } : e)) }), ['exercises']);
      });
      return h('div', { style: 'margin-top:8px' }, input);
    }) : h('p', { class: 'muted' }, 'None yet.'));
}
