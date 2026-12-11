// Import a program (or Claude's suggested workouts) from a pasted Claude reply.

import { h, toast, shareText } from './dom.js';
import { update } from '../store.js';
import { extractJson, validateImport, planImport, applyImport, describePlan } from '../lib/importFormat.js';
import { buildImportPrompt } from '../lib/prompts.js';
import { setActiveProgram } from '../lib/session.js';

// Kept across re-renders so typing and the preview survive.
let pasted = '';
let preview = null; // { plan, choices } | { errors }

export function render(root, state, _params, query) {
  const fromAi = query?.get('from') === 'ai';
  root.append(h('a', { href: fromAi ? '#/settings' : '#/programs', class: 'small' }, fromAi ? '← Settings' : '← Programs'),
    h('h1', {}, fromAi ? 'Paste Claude\'s reply' : 'Import program'));

  if (!fromAi) {
    root.append(h('div', { class: 'card' },
      h('div', { class: 'eyebrow' }, 'Step 1'),
      h('p', {}, 'Share the prompt to the Claude app, attach your program PDF, and send.'),
      h('button', {
        class: 'primary block',
        onclick: () => shareText(buildImportPrompt(state.exercises.map((e) => e.name), state.settings),
          'Prompt copied — paste it in Claude with your PDF'),
      }, 'Share prompt to Claude')));
  }

  const area = h('textarea', { id: 'paste', placeholder: 'Paste Claude\'s whole reply here', value: pasted });
  area.addEventListener('input', () => { pasted = area.value; });
  const out = h('div', { id: 'preview' });
  const file = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', style: 'display:none', 'aria-label': 'Plan file' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    pasted = await f.text();
    area.value = pasted;
    preview = buildPreview(pasted, state);
    draw();
  });

  root.append(h('div', { class: 'card' },
    !fromAi && h('div', { class: 'eyebrow' }, 'Step 2'),
    h('label', { for: 'paste' }, 'Claude\'s reply, or a plan file'),
    area,
    h('div', { class: 'row', style: 'margin-top:12px' },
      h('button', { class: 'primary grow', onclick: () => { preview = buildPreview(pasted, state); draw(); } }, 'Preview'),
      h('button', { onclick: () => { pasted = ''; preview = null; area.value = ''; draw(); } }, 'Clear')),
    h('button', { class: 'block', style: 'margin-top:8px', onclick: () => file.click() }, 'Open a file…'), file,
    out));

  function draw() {
    out.replaceChildren();
    if (!preview) return;
    if (preview.errors) {
      out.append(h('p', { class: 'error', style: 'margin-top:12px' }, preview.errors.join('\n')),
        h('p', { class: 'muted small' }, 'Nothing was saved. You can ask Claude to fix the block, then paste again.'));
      return;
    }
    const { plan, choices } = preview;
    out.append(h('ul', { style: 'margin-top:12px' }, describePlan(plan).map((l) => h('li', {}, l))));
    for (const m of plan.matches.filter((x) => x.status === 'close')) {
      const sel = h('select', { 'aria-label': `Match for ${m.importName}` },
        h('option', { value: 'new' }, `Keep "${m.importName}" as a new exercise`),
        m.candidates.map((c) => h('option', { value: c.id }, `Same as "${c.name}"`)));
      sel.value = choices[m.importName] || 'new';
      sel.addEventListener('change', () => { choices[m.importName] = sel.value; });
      out.append(h('label', {}, `"${m.importName}" looks like an exercise you already have`), sel);
    }
    let activate = null;
    if (plan.programs.length && state.settings.activeProgramId) {
      activate = h('input', { type: 'checkbox', id: 'activate' });
      activate.checked = plan.programs.some((p) => p.src.schedule?.length);
      out.append(h('label', { class: 'check', for: 'activate' }, activate, `Switch to "${plan.programs[0].name}" now`));
    }
    out.append(h('button', {
      class: 'primary block', style: 'margin-top:16px',
      onclick: () => save(plan, choices, fromAi ? 'ai' : 'pdf', activate?.checked ?? true),
    }, 'Save'));
  }
  draw();
}

function buildPreview(text, state) {
  const ex = extractJson(text);
  if (!ex.ok) return { errors: [ex.error] };
  const v = validateImport(ex.value);
  if (!v.ok) return { errors: v.errors };
  const plan = planImport(v.data, state);
  return plan.errors.length ? { errors: plan.errors } : { plan, choices: {} };
}

async function save(plan, choices, origin, activate) {
  // Cleared first, so a double tap can't import twice.
  if (!preview) return;
  pasted = '';
  preview = null;
  await update((s) => {
    const before = new Set(s.programs.map((p) => p.id));
    const next = applyImport(s, plan, choices, origin, new Date());
    const first = next.programs.find((p) => !before.has(p.id));
    return first && activate ? setActiveProgram(next, first.id) : next;
  }, ['exercises', 'programs', 'settings', 'runs']);
  toast(plan.programs.length ? 'Program imported' : 'Saved');
  location.hash = plan.programs.length && !activate ? '#/programs' : '#/home';
}
