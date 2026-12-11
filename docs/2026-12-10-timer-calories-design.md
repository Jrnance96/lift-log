# Workout timer, calories and COROS — Design

*2026-12-10. Small addition to [the Lift Log design](2026-11-30-lift-log-design.md). Approved by the owner.*

**Why:** see how long a workout took and how sets were spaced, get a rough calorie figure, and let Claude
review lifting together with the watch's data.

**Approaches for COROS:** (1) *through Claude's official COROS connector* — chosen: no code to host, and Claude
sees everything; (2) .FIT file import — more to build and a manual export per workout; (3) direct sync — the app
has no server to hold a login.

**Design**
- Ticking a set stores `doneAt` (ISO time); unticking clears it.
- While logging, a bar shows total time and time since the last set. Both come from the clock, so they stay right
  with the screen off.
- A finished workout's length runs from Start to the **last ticked set**, so a late Finish doesn't inflate it.
  Workouts logged before this have no set times and use Start → Finish.
- Calories = MET × body weight (kg) × hours, shown as a **range for 3.5–5.0 MET** (gross, rounded to 5). There is
  no accepted standard for lifting, so a range is more honest than one number.
- Body weight is entered in Settings, stored in kg so relabelling units can't change it, and saved with each
  workout so later weight changes don't rewrite history. It never leaves the phone and is never committed here.
- A workout summary screen shows time, sets, spacing and calories, and has a box for the watch's calorie number.
- Ask AI adds start times and lengths, and asks Claude to look up matching COROS data if that connector is on.

**Not included:** rest alarms, heart rate inside the app, running (designed separately).
