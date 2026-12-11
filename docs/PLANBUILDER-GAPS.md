# Missing from PlanBuilder — build plan

Written 2026-12-11 by tools/tests/test_AUTOTAKEOFF.mjs from the plan sets it read (fixtures + the real sets when present).
Status: **new** → **auto-built** (the plans sized it: a parametric object was made) → **needs build** (not enough drawing) → **built** (promoted to the catalog by staff).
Prices are never set here: a promoted type stays "price needed" until the Rate Book / catalog has one.

| Jobs | What | Kind | Trade | Status | Auto-built | Needs | Seen on |
|---:|---|---|---|---|---|---|---|
| 2 | E sheet symbols (on the plans — none read) | symbols | electrical | needs build | — | a symbol legend we can read | real-cabin:A1.3, A1.3, real-dorm:E200, E201, E202, E300, E301, E302, E400 |
| 2 | MB-1 Markerboard | finish | finishes | needs build | — | a material type (what it is) — the finish key text did not name one we know | fixture-commercial:I600, real-dorm:I600 |
| 1 | C sheet symbols (on the plans — none read) | symbols | specialties | needs build | — | a symbol legend we can read | real-dorm:A001, E100, E101 |
| 1 | Connection | item | specialties | needs build | — | dimensions (a schedule size, or a detail / elevation with dimensions) | real-dorm:P401 |
| 1 | Finish code XYZ-9 (not in the finish key) | finish-code | finishes | needs build | — | a material type (what it is) — the finish key text did not name one we know | fixture-commercial:I600 |
| 1 | Fire Department | item | specialties | needs build | — | dimensions (a schedule size, or a detail / elevation with dimensions) | real-dorm:P401 |
| 1 | FP sheet symbols (on the plans — none read) | symbols | fire | needs build | — | a symbol legend we can read | real-dorm:FP101, FP102, FP103 |
| 1 | M sheet symbols (on the plans — none read) | symbols | hvac | needs build | — | a symbol legend we can read | real-dorm:M101, M102, M103, M104, M201, M202, M203 |
| 1 | P sheet symbols (on the plans — none read) | symbols | plumbing | needs build | — | a symbol legend we can read | real-dorm:P101, P102, P103, P104, P105, P106, P107, P108, P109 |
| 1 | Projector Screen | item | specialties | needs build | — | dimensions (a schedule size, or a detail / elevation with dimensions) | fixture-commercial:A101 |
| 1 | RBL-1 Rubber Landing Flooring | finish | finishes | needs build | — | a material type (what it is) — the finish key text did not name one we know | real-dorm:I600 |
| 1 | Stainless Stl Backsplash | item | specialties | needs build | — | dimensions (a schedule size, or a detail / elevation with dimensions) | real-dorm:A400 |
| 1 | Hand Dryer 12" X 10" X 7" | item | specialties | auto-built | 1'-0" x 0'-10" x 0'-7" (EA) | — | fixture-commercial:A101 |
