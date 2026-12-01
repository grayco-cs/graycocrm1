# Test fixtures

All of these are small files made for PlanBuilder's own tests. None is copied from a third party, so they carry the
repository's own terms. All together they are under 100 KB.

| File | What it is | Made by |
|---|---|---|
| `plan-40x30.pdf` | one-page PDF plan with room names (import.smoke) | earlier test work |
| `plan-30x24.dxf` | DXF in inches, double-line walls (import.smoke) | earlier test work |
| `house-2storey.ifc` | IFC4 in millimetres: two storeys, IfcWallStandardCase + IfcWall, doors (one with a "Solid core wood" material), windows, spaces with names, areas and a FloorCovering property, slabs, a stair, colours | `make-fixtures.py` |
| `shed.obj` + `shed.mtl` | a 10 × 8 ft shed with a gable roof, in feet, two materials | `make-fixtures.py` |
| `shed.dae` | the same shed as Collada in metres (like a SketchUp export) | `make-fixtures.py` |
| `shed.fbx` | the same shed as an ASCII FBX 7.3 in centimetres | `make-fixtures.py` |
| `box.gltf` | a 1 m cube, glTF 2.0 with its buffer inside the file | `make-fixtures.py` |
| `plan-angled.dxf` | 36 × 24 ft plan in inches with no `$INSUNITS`, a 45° corner wall, door swings as an ARC and as a bulged LWPOLYLINE, a CIRCLE column, two DIMENSIONs, room names | `make-fixtures.py` |
| `plan-3pages.pdf` | 3 pages: cover sheet with a room finish schedule and a general note, the floor plan (page 2), elevations | `make-fixtures.py` |

Run `python3 planbuilder/tests/fixtures/make-fixtures.py` to write them again.
| `xact-sample.esx`, `xact-encrypted.esx`, `xact-estimate.pdf` (+ `.txt`) | **Synthetic** Xactimate-shaped files (an ESX-like ZIP with XML inside, one flagged encrypted, an estimate-style PDF). Not produced by Xactimate | `make-water-fixtures.py` |
| `mica-readings.csv`, `mica-log.xlsx`, `mica-report.pdf` (+ `.txt`), `mica-odd.csv` | **Synthetic** drying logs in the shapes the MICA importer looks for (long CSV, wide Excel with atmospheric and equipment sheets, a report PDF, unknown columns). Not produced by MICA | `make-water-fixtures.py` |
