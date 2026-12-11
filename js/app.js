// Boot, hash routing and the bottom tab bar.

import { init, getState, subscribe, reload, onSaveError } from './store.js';
import { toast } from './ui/dom.js';
import { requestPersist } from './db.js';
import * as home from './ui/home.js';
import * as workout from './ui/workout.js';
import * as summary from './ui/summary.js';
import * as run from './ui/run.js';
import * as progress from './ui/progress.js';
import * as programs from './ui/programs.js';
import * as importView from './ui/importView.js';
import * as settings from './ui/settings.js';

const SCREENS = { home, workout, summary, run, progress, programs, import: importView, settings };
// Which bottom tab is highlighted for each screen.
const TAB_FOR = { home: 'home', workout: 'home', summary: 'home', run: 'home', progress: 'progress', programs: 'programs', import: 'programs', settings: 'settings' };

/** "#/progress/abc?from=ai" -> { name: 'progress', params: ['abc'], query: URLSearchParams } */
export function parseHash(hash) {
  const [path, qs = ''] = hash.replace(/^#\/?/, '').split('?');
  const [name, ...params] = path.split('/').filter(Boolean);
  return { name: SCREENS[name] ? name : 'home', params, query: new URLSearchParams(qs) };
}

let lastRoute = '';

function render() {
  const route = parseHash(location.hash);
  const root = document.getElementById('view');
  root.replaceChildren();
  SCREENS[route.name].render(root, getState(), route.params, route.query);
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === TAB_FOR[route.name]));
  if (location.hash !== lastRoute) { window.scrollTo(0, 0); lastRoute = location.hash; }
}

async function boot() {
  await init();
  subscribe(render);
  window.addEventListener('hashchange', render);
  onSaveError(() => toast('Couldn\'t save — your phone may be low on storage. Export a backup from Settings.'));
  // Pick up anything saved by another open copy (installed app vs. a browser tab) when we come back.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reload(); });
  render();
  requestPersist();
  // Service worker: always on the deployed site; on localhost only with ?sw=1 (avoids stale files while developing).
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if ('serviceWorker' in navigator && (!local || new URLSearchParams(location.search).has('sw'))) {
    navigator.serviceWorker.register('./sw.js');
  }
}

boot();
