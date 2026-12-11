# Training calendar and runs — Design

*2026-12-10. Addition to [the Lift Log design](2026-11-30-lift-log-design.md). Approved by the owner.*

**Why:** the owner follows a dated plan that mixes lifting and running. The watch records runs; Lift Log should
show what today calls for, keep a simple run log, and make it easy to get coaching from Claude.

**Approaches:** (1) *dated calendar in Lift Log + Claude as coach* — chosen; (2) Claude only, nothing in the app —
runs wouldn't show up next to lifts; (3) full run analytics from .FIT files — repeats what the watch app does.

**Design**
- A program can carry a `schedule`: dated sessions of type `lift` (points at a program day), `run` or `rest`.
  Programs without one keep the old day rotation. Weeks run Monday–Sunday from the first date.
- Home shows today's session and this week with what's done, missed and to come, plus miles run vs planned.
- A lift is done when a workout was started from that date's session, or was logged that day. A run is done when a run
  was logged for that session or on that date. Missed sessions are only marked; nothing is stacked or moved.
- `maxSets` caps sets (light weeks). `halfSets` halves them, rounding up, and holds weights (recovery weeks). A past
  session is judged against the sets prescribed *then*, so a light week never looks like a failure.
- New load type `band`: reps only; top of the range on every set means use the next band up.
- A run is date, miles, time, effort 1–10, average heart rate, calories and a note. Only date and miles are required.
- Claude's reply can carry `runs` (adds, or fills in a run already logged that day) and `schedule` (replaces what's
  planned on those dates). Both go through the same preview-then-save step as programs.
- Two prompts: the 6-week review now includes the plan and runs; a run check-in covers one run.
- A plan can also be imported from a file.

**Not included:** GPS, splits or charts of a single run (the watch app has them); moving sessions by hand.
