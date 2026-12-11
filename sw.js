// Offline support: cache the app shell, serve it cache-first.
// Bump CACHE whenever any app file changes so phones pick up the new version.
const CACHE = 'liftlog-v2';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/app.js',
  'js/db.js',
  'js/store.js',
  'js/lib/types.js',
  'js/lib/weights.js',
  'js/lib/progression.js',
  'js/lib/session.js',
  'js/lib/importFormat.js',
  'js/lib/prompts.js',
  'js/lib/backup.js',
  'js/lib/chart.js',
  'js/lib/timing.js',
  'js/lib/schedule.js',
  'js/lib/runs.js',
  'js/ui/dom.js',
  'js/ui/home.js',
  'js/ui/workout.js',
  'js/ui/summary.js',
  'js/ui/plan.js',
  'js/ui/run.js',
  'js/ui/progress.js',
  'js/ui/programs.js',
  'js/ui/importView.js',
  'js/ui/settings.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
