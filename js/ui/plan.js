// The training calendar on Home: today's session, and a week at a glance.

import { h } from './dom.js';
import {
  fmtDay, weekOf, totalWeeks, sessionsInWeek, sessionsOn, nextSession, scheduleOver, dayIndexOf,
  sessionName, sessionText, sessionStatus, doneBy, weekMiles,
} from '../lib/schedule.js';
import { describeRun, fmtPace } from '../lib/runs.js';

const TYPE = { lift: 'Lift', run: 'Run', rest: 'Rest' };
const badge = (s) => h('span', { class: `badge ${s.type}` }, TYPE[s.type]);

const setsNote = (s) => (s.halfSets ? 'Recovery week: half the sets, same weights'
  : s.maxSets ? `${s.maxSets} set${s.maxSets === 1 ? '' : 's'} per exercise` : '');

const details = (s) => [s.miles && `${s.miles} mi`, s.detail, setsNote(s)].filter(Boolean).join(' · ');

/** Cards for today. `start` begins a workout from {programId, dayIndex, date}. */
export function todayCards(state, program, today, start) {
  if (scheduleOver(program, today)) {
    return [h('div', { class: 'card hero' },
      h('div', { class: 'eyebrow' }, program.name),
      h('div', { class: 'big' }, 'Plan complete 🎉'),
      h('a', { class: 'btn primary', href: '#/settings', style: 'margin-top:12px' }, 'Ask Claude what\'s next'))];
  }
  const sessions = sessionsOn(program, today);
  const next = nextSession(program, today);
  const nextLine = next && h('p', { class: 'muted small', style: 'margin:8px 0 0' }, `Next: ${sessionText(program, next)}, ${fmtDay(next.date)}`);
  const eyebrow = h('div', { class: 'eyebrow' }, `Today · ${fmtDay(today)}`);
  if (!sessions.length) {
    return [h('div', { class: 'card hero' }, eyebrow, h('div', { class: 'big' }, 'Nothing planned'), nextLine)];
  }
  return sessions.map((s, i) => {
    const by = doneBy(s, state);
    const dayIndex = dayIndexOf(program, s);
    const action = s.type === 'rest' ? nextLine
      : by && s.type === 'run' ? [h('p', { class: 'done-line' }, `✓ ${describeRun({ ...by, note: '' })}`), h('a', { class: 'btn block', href: `#/run/${by.id}` }, 'Talk it over with Claude')]
        : by ? [h('p', { class: 'done-line' }, '✓ Done'), h('a', { class: 'btn block', href: `#/summary/${by.id}` }, 'See summary')]
          : s.type === 'run' ? h('a', { class: 'btn primary block', href: `#/run?for=${s.date}` }, 'Log run')
            : dayIndex >= 0 && h('button', { class: 'primary block', onclick: () => start({ programId: program.id, dayIndex, date: s.date }) }, 'Start');
    return h('div', { class: 'card hero' },
      i === 0 && eyebrow,
      h('div', { class: 'row' }, badge(s), h('div', { class: 'big' }, sessionName(program, s))),
      h('p', { class: 'muted', style: 'margin-top:4px' }, details(s)),
      action);
  });
}

/** One week of the plan, with arrows to look back or ahead. */
export function weekCard(state, program, today, start) {
  const last = totalWeeks(program);
  const current = Math.min(last, Math.max(1, weekOf(program, today)));
  const card = h('div', { class: 'card' });

  function draw(week) {
    const { planned, done } = weekMiles(program, state, week);
    const note = program.weekNotes?.[week - 1];
    const arrow = (to, label, text) => h('button', { class: 'ghost', 'aria-label': label, disabled: to < 1 || to > last, onclick: () => draw(to) }, text);
    card.replaceChildren(
      h('div', { class: 'row spread' },
        arrow(week - 1, 'Previous week', '‹'),
        h('strong', {}, `Week ${week} of ${last}`),
        arrow(week + 1, 'Next week', '›')),
      note ? h('p', { class: 'muted small', style: 'text-align:center' }, note) : '',
      planned || done ? h('div', { class: 'miles' },
        h('div', { class: 'row spread small num' }, h('span', { class: 'muted' }, 'Running'), h('span', {}, `${done} of ${planned} mi`)),
        h('div', { class: 'bar' }, h('i', { style: `width:${planned ? Math.min(100, (done / planned) * 100) : 100}%` }))) : '',
      h('ul', { class: 'list' }, sessionsInWeek(program, week).map((s) => h('li', {}, row(s)))));
  }

  function row(s) {
    const status = sessionStatus(s, state, today);
    const by = doneBy(s, state);
    const ran = by && s.type === 'run';
    const sub = ran ? [`${by.miles} mi`, fmtPace(by.seconds, by.miles)].filter(Boolean).join(' · ') : details(s);
    const label = { done: '✓', missed: 'Missed', today: 'Today' }[status] ?? '';
    const inside = [badge(s),
      h('span', { class: 'grow' }, sessionName(program, s), h('br'), h('span', { class: 'muted small num' }, [fmtDay(s.date), sub].filter(Boolean).join(' · '))),
      h('span', { class: `wk-status ${status}`, ...(status === 'done' ? { 'aria-label': 'Done' } : {}) }, label)];
    const cls = `item wk-row${s.date === today ? ' now' : ''}`;
    if (s.type === 'run') return h('a', { class: cls, href: by ? `#/run/${by.id}` : `#/run?for=${s.date}` }, inside);
    if (s.type === 'lift' && by) return h('a', { class: cls, href: `#/summary/${by.id}` }, inside);
    const dayIndex = dayIndexOf(program, s);
    if (s.type === 'lift' && dayIndex >= 0) {
      return h('a', {
        class: cls, href: '#/home',
        onclick: (e) => {
          e.preventDefault();
          if (state.draft) location.hash = '#/workout';
          else if (confirm(`Start ${sessionName(program, s)} (${fmtDay(s.date)}) now?`)) start({ programId: program.id, dayIndex, date: s.date });
        },
      }, inside);
    }
    return h('div', { class: cls }, inside);
  }

  draw(current);
  return card;
}
