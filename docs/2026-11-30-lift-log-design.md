# Lift Log — Design

*2026-11-30. Working name "Lift Log" (my call; rename freely).*

## 1. Intent

A free, simple phone app for logging strength training and seeing lifts progress over time, with progression suggestions. The owner already tracks HR and running on a Coros watch; this app covers only the lifting detail Coros doesn't (exercise, weight, reps per set).

It is for one person, on one phone. "Simple, easy to use, and free" is the brief.

## 2. Goals

1. **Fast logging at the gym.** Sets are pre-filled with today's target; a typical set is one tap.
2. **Programs from PDFs.** Import workout programs (e.g. Muscle & Strength PDFs) as reusable day templates, via Claude.
3. **Progression suggestions (rules).** Every exercise shows a target weight/reps for today, derived from history.
4. **Ask AI.** One tap packages recent training into a prompt for the Claude app (owner has Claude Pro).
5. **AI-generated workouts.** Claude's reply can include an import block that becomes new or updated templates.
6. **Progress over time.** Per-exercise chart and history.
7. **Offline and private.** Works with no signal; data stays on the phone, with a backup file.

## 3. Non-goals (for now)

- Coros / watch integration (owner is fine without it).
- Accounts, cloud sync, multiple users.
- Rest timer, plate calculator, body-weight tracking.
- Play Store distribution.
- Calling any AI API from inside the app.
- Parsing PDFs inside the app.

## 4. Anti-goals (failure even if it "works")

- It costs money to run or use.
- Logging a set is slower or fiddlier than jotting it in a notes app.
- Data gets lost (cleared browser storage, bad import overwriting history).
- It needs the laptop or a signal at the gym.
- Cluttered screens; features nobody uses.

## 5. Constraints

| Constraint | Detail |
|---|---|
| Phone | Android phone, Chrome |
| Dev machine | Ubuntu laptop, ~7 GB RAM — no Android Studio / emulator; must be buildable and testable in a desktop browser |
| Cost | $0: free hosting, no paid APIs |
| AI | Claude Pro subscription (claude.ai / Claude app). **No API access** — Pro doesn't include it. All AI steps are copy/paste or share-sheet round trips |
| Equipment | NordicTrack adjustable dumbbells, **5–55 lb in 2.5 lb steps** (21 settings) |
| Units | lb |
| First program | M&S "Dumbbell Only 4-Day Upper/Lower", 12 weeks, beginner (§9.6) |

## 6. Approaches considered

**Platform**

| Option | Trade-off | Decision |
|---|---|---|
| **Installable web app (PWA)** | Builds/tests in a desktop browser, no heavy tooling, free static hosting, offline via service worker, installs to home screen. Risk: data lives in browser storage → mitigated with persistent-storage request + backup export | **Chosen** |
| Native Android (Kotlin/Flutter), sideloaded | Slightly more native feel; Android Studio is painful on 7 GB RAM, slower iteration | Rejected |
| Python (Kivy) | Owner's preferred language, but clunky Android UI and painful packaging | Rejected |

**Suggestions**

| Option | Trade-off | Decision |
|---|---|---|
| **A. Built-in progression rules** | Free, instant, offline, predictable | **Chosen** |
| **B. "Ask AI" copy/share to Claude app** | Free with Claude Pro, smart; one extra hop | **Chosen** |
| C. In-app API calls | Smoothest, but needs a paid API key | Deferred; revisit if B gets annoying |

## 7. Decided by the owner

- PWA + rules + Ask AI (A + B).
- Import PDF programs; create workouts from AI feedback.
- AI round trip goes through the owner's Claude app.
- Equipment and units as in §5.
- Coros integration not needed.
- Hosting on GitHub Pages.

## 8. Design (my proposals unless marked in §7)

### 8.1 Tech

- Plain HTML/CSS/JavaScript (ES modules), **no build step**. A small, vendored chart library (served locally so charts work offline).
- **Storage:** IndexedDB. Call `navigator.storage.persist()` on first run to reduce eviction risk.
- **Offline:** service worker caches the app shell.
- **Hosting (owner's choice): GitHub Pages**, from a public repo on the owner's GitHub account.
  - The app is served at `https://<user>.github.io/<repo>/`, so the service worker scope, manifest `start_url` and all asset paths must be **relative**, not root-absolute.
  - Only app code is published; workout data stays on the phone.
  - Don't commit the M&S PDF or its program contents. That program is imported on the phone via Claude. Test fixtures may use a made-up program.
  - Creating the repo and each push need the owner's go-ahead.
- **Install:** Chrome → "Add to Home screen".

### 8.2 Screens

```
Home                     Workout (logging)           Progress
┌──────────────────┐     ┌────────────────────────┐  ┌──────────────────┐
│ Next up          │     │ Bent Over DB Row  4×8–10│  │ Goblet Squat     │
│ Day 3 – Upper    │     │ Last: 4×10 @ 30         │  │  [chart: top set │
│ Week 5 of 12     │     │ Target: 4×8 @ 32.5 ↑    │  │   + est. 1RM]    │
│ [ Start ]        │     │ 1  32.5 × 8   ✓         │  │ History…         │
│ Other day ▾      │     │ 2  [32.5] × [ 8 ] [✓]   │  └──────────────────┘
│ Recent workouts… │     │ + Add set   ⋯ swap/skip │
└──────────────────┘     │ [ Finish workout ]      │
                         └────────────────────────┘
Programs: list, set active, Import (PDF via Claude), view/edit days
Settings: units, dumbbell range/step, Ask AI, Backup export/restore
```

- Bottom nav: Home · Progress · Programs · Settings.
- In a workout you can add an exercise not in the template, skip one, add/remove sets, edit any value, and add a note.
- Starting a free workout (no template) is allowed.
- An unfinished workout survives closing the app; Home offers "Resume".

### 8.3 Data model

```
Exercise    { id, name, aliases[], measure: "reps" | "time",
              load: "dumbbell" | "bodyweight" }
Program     { id, name, source, weeks?, days: Day[], createdAt, origin: "pdf" | "ai" | "manual" }
Day         { id, name, items: Item[] }
Item        { exerciseId, sets, repMin, repMax }        // reps exercises
            { exerciseId, sets, seconds }               // time exercises
Workout     { id, startedAt, finishedAt, programId?, dayId?, week?,
              entries: [{ exerciseId, sets: [{ weight?, reps?, seconds?, done }] }],
              note? }
Settings    { units: "lb", dumbbell: { min: 5, max: 55, step: 2.5 },
              activeProgramId?, nextDayIndex, lastBackupAt? }
```

- **Weight is per dumbbell.** A goblet squat with one 40 lb bell and a press with two 40s both log as 40. There is no special handling for one- vs two-dumbbell exercises.
- **History is per exercise, not per day.** E.g. Stiff Leg Deadlift on Day 2 and Day 4 shares one history.
- **Past workouts are never modified by imports or template edits.** A workout stores its own sets plus a snapshot of `programName`/`dayName`. Templates can therefore be edited in place, affecting future workouts only. There's no versioning machinery.
- **An import only adds, never deletes.** An imported program with an existing name is saved as "Name (2)". Deleting a program needs confirmation and leaves its past workouts intact.
- **Exercise merging happens only at import time,** by mapping a new name onto an existing exercise. The Exercise list allows renaming. There is no tool that remaps logged history.
- **Swap in a workout is one-off.** It replaces the exercise for this session only; the template is unchanged.
- Time exercises carry no weight (plank is bodyweight).

### 8.4 Day rotation & week count

- After finishing a program day, `nextDayIndex` advances (Day 1→2→3→4→1).
- Week number = completed rotation cycles + 1. This is robust to missed calendar days. It is shown as "Week n of 12" when the program has `weeks`.
- The owner can always pick a different day.
- Every week of the program is identical; the M&S PDF has no per-week variation. Per-week structure isn't modeled now. The import format is versioned (`"liftlog": 1`) so it can be added later.
- After the last week, Home shows "Program complete" with two options: *Repeat program* (week count restarts) or *Ask AI for the next block*.

### 8.5 Progression rules (A)

For each item in today's day, look at the **most recent session of that exercise** (any day):

| Situation | Today's target |
|---|---|
| No history | Rep range shown, weight blank |
| Every prescribed set done at **≥ repMax** | Next dumbbell step up (+2.5), reps at repMin |
| Any set **< repMin** in the **last two sessions at the same weight** | Drop ~10%, rounded down to an available step |
| Otherwise | Same weight; beat last time (≥ +1 rep somewhere) |
| At **55 lb** and every set ≥ repMax | Same weight + suggest an extra set or slower tempo; flag "maxed equipment" (fed to Ask AI) |
| Time exercise, all sets hit target | +5 s |
| Bodyweight reps exercise | Progress reps; no weight |

**Definitions**
- *Prescribed sets*: the `sets` count in today's template item. For a free workout, use the number of sets logged last time.
- *Working weight* of a session: the weight used on the most completed (`done`) sets; ties go to the heavier. It is snapped **down** to the nearest dumbbell step, so a typo like 33 counts as 32.5.
- A session is a **hit** if it has at least the prescribed number of done sets at the working weight, all with reps ≥ repMax. Extra sets are ignored.
- A session is a **miss** if any done set at the working weight has reps < repMin, or it has fewer done sets than prescribed.

**Evaluation order** (first match wins):
1. **Drop.** The two most recent sessions had the *same* working weight and *both* were misses → target = working weight − 10%, snapped to the nearest step, and at least one step lower. If the weights differed (e.g. you just stepped up), there's no drop.
2. **Maxed.** The last session was a hit at 55 lb → same weight, prescribed sets + 1 (or slower tempo), with the "maxed equipment" flag.
3. **Step up.** The last session was a hit → working weight + 2.5; all sets target repMin.
4. **Hold.** Otherwise → same weight; aim for +1 rep on at least one set.

| Scenario (range 8–10, 4 sets) | Target |
|---|---|
| Last: 30×10,10,10,10 | 32.5 × 8 |
| Last: 30×10,10,10,9 | 30, beat 9 |
| Last two at 32.5, each with a set of 7 | 30 × 8 (32.5 − 10% = 29.25 → nearest step) |
| Last: 32.5×7,8,8,8; previous at 30 | 32.5, hold |
| Last: 55×10,10,10,10 | 55 × 5 sets, flagged |

- Weights snap to the owner's dumbbell steps.
- The target pre-fills each set; the owner can override anything.
- At light weights, a 2.5 lb jump is a big percentage (10 → 12.5 lb is +25%). The rule still suggests it. Double progression already requires hitting the top of the range first, and Ask AI can advise otherwise.
- **Estimated 1RM** (Epley) is for charts only, and only computed from sets of ≤ 12 reps.

### 8.6 Claude round trip (B)

One **import format** serves both PDF import and AI-generated workouts: versioned JSON.

```json
{ "liftlog": 1,
  "programs": [{ "name": "...", "weeks": 12, "source": "...",
    "days": [{ "name": "Day 1 – Upper",
      "items": [{ "exercise": "Bent Over Dumbbell Row", "sets": 4, "repMin": 8, "repMax": 10 },
                { "exercise": "Plank", "sets": 3, "seconds": 20 }] }] }] }
```

**Import PDF program**
1. In the app, tap *Import program → Copy prompt*.
2. In the Claude app, attach the PDF, paste, and send.
3. Copy Claude's reply and paste it into the app.

The prompt includes the format, the owner's existing exercise names (so Claude reuses them and merges variants like "Plank"/"Planks"), and the equipment limits.

**Ask AI**
The app builds a compact summary of:
- the last 6 weeks: per session, per exercise, all sets as `weight×reps`;
- the active program and current week;
- equipment limits and any "maxed equipment" flags;
- a coaching question asking for a review, plus an *optional* import block for changed workouts.

Delivery is through the **Android share sheet** (Web Share API → Claude app), falling back to clipboard.

**Pasting back**
- One "Paste from Claude" box handles both flows.
- The parser tolerates surrounding prose and ``` fences: it extracts the JSON block.
- It validates and shows a preview, e.g. "Adds program *X* (4 days, 25 exercises); 2 new exercises". It saves only after you confirm.
- Unknown exercise names become new exercises; close matches are offered as merges.

### 8.7 Backup

- *Export* downloads one JSON file of everything; *Restore* replaces all data from such a file, after confirmation.
- Restore replaces all data: workouts, programs, exercises, settings, and any in-progress workout. Before doing so, it saves an automatic snapshot of the current data inside the app, with an *Undo restore* button that lasts until the next restore.
- Home shows a gentle reminder if there has been no backup for 14 days.

### 8.8 Testing

- Progression rules, week/rotation logic, import parsing/validation and the Ask AI summary builder are pure functions. They get unit tests with Node's built-in test runner (no dependencies).
- UI is checked in the desktop browser, then on the phone.

## 9. Left to the builder

1. Visual styling and layout details. Big touch targets; works one-handed; dark mode is welcome.
2. Chart library choice (small, offline-capable).
3. Exact wording of the two Claude prompts. Must produce the §8.6 format reliably.
4. File/folder layout, IndexedDB wrapper (hand-written or a tiny library).
5. First-program check: the import flow must handle the M&S 4-day PDF (4 days; 6–7 exercises each; ranges 8–10, 8–12, 12–15; Plank 3×20 s). Don't ship it in the public repo (see §8.1).
