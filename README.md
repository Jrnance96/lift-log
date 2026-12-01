# Lift Log

A free, offline workout tracker for your phone: log dumbbell sets, follow a program, get progression targets, and round-trip with the Claude app for program import and coaching.

Design: `docs/2026-11-30-lift-log-design.md` · Plan: `docs/superpowers/plans/2026-11-30-lift-log.md`

## Run locally

```bash
python3 -m http.server 8000
```

Open http://localhost:8000/ in a desktop browser (use the phone-size view in DevTools).

## Test

```bash
python3 tools/run_tests.py
```

This runs every test file listed in `tests/all.js` in headless Firefox and prints `PASS n / FAIL m`. Add `--only weights` to run one file. You can also open http://localhost:8000/tests/ in a browser.

## Deploy (GitHub Pages)

1. Bump `CACHE` in `sw.js` whenever app files change, so phones pick up the new version.
2. Push to `main` on GitHub; in the repo's Settings → Pages, deploy from branch `main`, folder `/` (root).
3. On the phone, open the Pages URL in Chrome → ⋮ → *Add to Home screen*.
