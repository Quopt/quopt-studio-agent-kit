<!-- Copyright (C) 2026 Quopt IT Services B.V. SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial. Dual licensed: AGPL-3.0 or a commercial licence, see LICENSING.md. -->
# More of the model file

[AGENTS.md](AGENTS.md) has the basics. This page has the parts you need less often. `node qs.mjs check` tests all of them.

## Data entries

Each has exactly one of `source` or `embedded`.

| Field | Meaning |
|---|---|
| `source` | `upload:<file name>` for a file of the person (csv, txt, xlsx, parquet, sav, zsav, dta), or an `https://` address |
| `embedded` | `{"columns": ["name", "value"], "rows": [["dt", 0.5]]}`: a small table in the model file, read by `io.embedded_source` with `params: {"data": "<name>"}`. Good for assumptions the person may want to change |
| `title`, `description` | What it is; what one row is, the key, the links, the units |
| `licence`, `attribution` | For data of others |
| `definition` | For figures you compare: `measure`, `unit`, `age`, `sex`, `population`, `method`, `adjustment`, `frequency`, `coverage`, `notes` |
| `column_names` | Readable names: `{"amt": {"name": "Amount (euro)", "from": "user"}}`. Display only; steps keep the real name |
| `sdmx`, `cbs`, `jsonstat`, `worldbank`, `owid`, `opendata` | The choice behind a public source. Made by `node qs.mjs source`; do not write it yourself |

A CSV column is a number when every filled value in the first part of the file is one; dates stay text. Dates such as 2026-01-31 sort well; turn others (31-01-2026) into that form with `data.cast`. `io.csv_source` has the settings `delimiter`, `columns` and `missing_values`.

## Variants and scenarios

A variant changes cells of an **embedded** table. A scenario combines variants, at most one per table. *Run model* runs the base and every scenario. Put each assumption in an embedded table and "what if" costs three lines:

```json
"data": { "assumptions": { "title": "Assumptions", "description": "One row per assumption. Key: name.",
  "embedded": { "columns": ["name", "value"], "rows": [["growth_pct", 2], ["price", 10]] } } },
"variants": { "fast": { "of": "assumptions", "title": "Growth 4%", "key": ["name"],
  "changes": [ { "match": { "name": "growth_pct" }, "column": "value", "value": 4, "was": 2 } ] } },
"scenarios": { "fast_growth": { "title": "Fast growth", "variants": ["fast"] } }
```

Run one with `node qs.mjs run model.qs --scenario fast_growth`. In a story: `{{result.total | scenario fast_growth}}`.

## The notebook

| Field | Meaning |
|---|---|
| `view` | `{"open": true}` opens the model on the story. `"calculate": true` runs it at once, only possible when all data are embedded and the steps are simple ones. `"hide": ["pipeline", "assistant", "run"]` hides parts |
| `story` | A list of blocks: `{"type": "text", "text": "Markdown"}`, `{"type": "chart", "step": "<step>"}` for a `viz.chart`, `viz.map` or `viz.distribution` step (not a table: write a small table in the text, with `{{figures}}`), `{"type": "questions"}`, `{"type": "calculation", "notes": {"<step id>": "what it does"}}`, `{"type": "sliders"}` |
| `questions` | `[{"question": "...", "answer": "..."}]`: answers you wrote, which may hold `{{figures}}` |
| `tour` | `{"title": "...", "steps": [{"title": "...", "text": "..."}]}`; a step may have `"action": "run"`, or `"goto"` with `"goto": "#pipeline"` |

Sliders and a time bar are easiest to add in Quopt Studio itself; the example `institutes/cbs-work-in-2050.qs` has both.

The figures in a story are written the English way (1,234.5), also in a story in another language. Use `decimals 0`, or name it in the report, when that can be misread.

## Several charts on one page

`viz.dashboard` has no inputs. It names the steps to show: `"params": {"title": "...", "columns": 2, "items": [{"step": "chart", "caption": "..."}]}`.

## Analyses

`analyses` holds pipelines next to the main one: `[{"id": "check_2020", "origin": "hand", "pipeline": {...}}]`. They use the same `data`. Run one with `--analysis check_2020`.

## Mistakes that are easy to make

- A column of codes with a zero in front (0123) or an underscore (1050010_2) is read as numbers. Use the column with the names.
- Column names with spaces go between backticks in `data.compute` (`` `Mean income` ``) and between double quotes in `data.sql`.
- `data.sql` calls its inputs `a`, `b`, `c`, unless `aliases` names them. The inputs are `data`, `data2` up to `data5`.
- `data.join` calls its inputs `left` and `right`.
- `io.sdmx_source` gives `ref_area`, `period`, `year` and `value`. Dimensions with more than one code must be in `keep`; `source` fills that in.
- A story figure can only use a step whose whole table is kept. The list of steps that `run` prints says which ones.
