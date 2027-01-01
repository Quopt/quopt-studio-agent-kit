<!-- Copyright (C) 2026 Quopt IT Services B.V. SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial. Dual licensed: AGPL-3.0 or a commercial licence, see LICENSING.md. -->
# Make a Quopt Studio model (.qs) from a question

You are an AI agent. A person gives you a research question, and sometimes their own tables. You give back one `.qs` file that opens and runs in Quopt Studio (https://open.quopt.com), and a short report. This file is all you need to start.

A `.qs` file is JSON: where the data come from, a pipeline of ready-made steps, and a notebook that tells the answer. You write that JSON. You do not write an analysis in Python and paste its numbers.

## Set up (once)

You need Node 20.12+, Python 3.11+, git and internet.

```
git clone https://github.com/Quopt/quopt-studio-agent-kit
cd quopt-studio-agent-kit
node qs.mjs setup
```

This fetches a fixed version of Quopt Studio and its Python packages into `.studio/` (about 0.5 GB). After that, `check` and `run` use the same rules and the same compute core as Quopt Studio itself. `node qs.mjs help` lists all commands. `--json` on any command gives the full answer.

Behind a proxy, set `NODE_USE_ENV_PROXY=1` and `NODE_NO_WARNINGS=1`. If you cannot run commands, you can still write a model from a template, but say clearly in the report that it was not checked or run. If your sandbox blocks a data host, say which one; do not make up data.

## Work in this order

1. **Say the question back in one line**, with what you will measure, for whom and which period. If the question can be read in two ways that give different answers, ask. Otherwise choose, and name the choice in the report.
2. **Find the data.** Own tables: see below. Public figures: `find`, then `codes`, then `source`, which prints the data entry and the source step to paste, and the first rows.
3. **Choose steps.** `steps <words>` finds step types, `steps <id> <id> ...` shows their inputs, outputs and every setting. Never guess a module id, a version or a setting.
4. **Write the `.qs`** in the person's folder, not in this kit. Start from the nearest template (below).
5. **`check`, then `run`**, and repair until both succeed. `check` finds wrong ids, settings and links. Only `run` finds wrong column names, empty joins and missing values.
6. **Check the numbers and look at the charts.** `preview` writes the story and its charts as one web page. See "Before you hand over".
7. **Hand over** the `.qs` and the report.

| Template | For a question like |
|---|---|
| `templates/living-alone.qs` | How did this change? One public table, a share over the years |
| `templates/prices-and-incomes.qs` | Did A grow faster than B? Two public tables, joined on year, both set to 100 |
| `templates/own-tables/orders-not-paid.qs` | Which group has the most ...? Three linked own tables |
| `templates/own-tables/because-of-channel.qs` | Is that because of X? The groups compared within X, and with the same mix of X |

## The person's own tables

Do they hold personal or confidential data? Read "Privacy" at the end first.

```
node qs.mjs tables customers.csv orders.csv payments.csv
```

This shows every column as Quopt Studio will read it, possible keys, links between the tables, and reading problems (a decimal comma, dates as 31-12-2025, codes such as 0123, a wrong encoding). It also prints the data entry and the source step for each table.

- **Read the lines with `!` first.** Repair a problem in the pipeline if you can. If the file itself must change, make a corrected copy and say so. Never change the person's file.
- **Decide what one row is** in each table, which column is its key, and how the tables link. The links are found from the values, so judge whether they mean the same. Use a description of the data model if the person gave one. Ask only when two readings are both likely and give different answers.
- **Write that down** in the `description` of each data entry: "One row per order. Key: order_id. Many orders to one customer, on customer_id. amount: euro."
- **Do not count twice.** Joining orders to payments repeats an order with two payments. Add up the "many" table per key first, then join. Compare a total before and after the join.
- **For a percentage,** add up the top and the bottom per group first, then divide. Do not average percentages.
- **For periods (from, to),** decide what an empty end date means, which periods cross the edge of the year you look at, and which overlap. If a choice changes the answer much, show both.
- **Show what does not match** with a `data.join` with `how: "anti"`, and name the number in the report.
- **How the data reach Quopt Studio.** `"source": "upload:orders.csv"` holds only the file name: after opening the model, the person adds the file (see "The report", point 5). For at most 5,000 rows, `node qs.mjs embed model.qs orders customers` stores the tables in the `.qs`, so that it opens at once. Everyone who gets that file then gets the data, so do not embed personal or confidential data without asking. Embed made-up data; when in doubt, leave `upload:`. `embed` changes the `.qs` itself; `--out other.qs` keeps the first one, in which the person can still use newer files.

Run with the folder of the files: `node qs.mjs run model.qs --data path/to/tables`.

## Public figures

```
node qs.mjs find "house prices"              # 35,000 tables: Eurostat, OECD, CBS, ECB, World Bank, Our World in Data, ...
node qs.mjs codes CBS 85773NED               # its variables and codes; --var Perioden --words 2024 to narrow
node qs.mjs source CBS 85773NED Measure=M001505_2 --start 2011 --end 2025 --freq year --title "House price index, CBS (85773NED)"
node qs.mjs source ESTAT une_rt_a freq=A age=Y15-74 unit=PC_ACT sex=T geo=NL,DE --start 2010
node qs.mjs source WB SP.DYN.LE00.IN countries=NLD,DEU --start 1990
```

- Paste the entry as printed. Its `source` address follows from the choice; `check` refuses a changed one.
- Choose only the codes you need. Watch for totals next to their parts (men, women and total), and for months, quarters and years in one variable.
- Keep `licence` and `attribution`. Use only data that everyone may use, also commercially.
- Read what `codes` says about the table and its measures: which measure is meant for your question, since when, and which years are provisional. Name provisional figures in the report.
- Read the unit. "x 1 000" and "%" are easy to miss.
- Any other `https://` CSV, JSON or Parquet file can be a `source` too, if its host lets a browser read it (CORS). Prefer the sources above, which are known to work.

## The model file

```json
{
  "qs_model": "1.0",
  "id": "short-name", "title": "The question?", "version": 1,
  "description": "What the model does, in one or two sentences.",
  "data": { "orders": { "title": "...", "description": "One row per ...", "source": "upload:orders.csv", "read_only": true } },
  "pipeline": { "schema_version": "1.0", "id": "short-name", "title": "The question?", "steps": [
    { "id": "read", "module": "io.csv_source", "version": "1.0.1", "title": "Orders", "params": { "data": "orders" } },
    { "id": "big", "module": "data.filter", "version": "1.0.1", "title": "Orders above 100 euro",
      "inputs": { "data": "read.data" }, "params": { "where": [ { "column": "amount", "op": ">", "value": 100 } ] } }
  ] },
  "notebook": { "cells": [], "view": { "open": true }, "story": [ { "type": "text", "text": "..." }, { "type": "chart", "step": "chart" } ] }
}
```

- Steps run from top to bottom. An input is `"<step id>.<output name>"` of a step above it.
- Names of data and ids of steps: letters, digits and `_`, not starting with a digit.
- Give every step a `title` that says what is in its table, in words a reader understands. The AI assistant in Quopt Studio finds figures by these titles and by the names of the columns. Start the title of a table that only feeds a chart with `Chart only:`; the assistant then leaves it out (from version 1.1.0). More in [Make your model easy for the AI assistant](https://github.com/Quopt/quopt-studio/blob/main/MODEL_FOR_AI.md).
- Everything else (stored tables, variants, scenarios, sliders, a time bar) is in [FORMAT.md](FORMAT.md). Read it when you need it.

### Steps you will use most

| For | Step types |
|---|---|
| Reading | `io.csv_source`, `io.excel_source`, `io.parquet_source`, `io.sdmx_source`, `io.embedded_source` |
| Shaping | `data.filter`, `data.select`, `data.compute`, `data.pivot`, `data.unpivot`, `data.join`, `data.recode`, `data.cast`, `data.dates`, `data.sort`, `data.top_n`, `data.sql` |
| Summing up | `stats.aggregate`, `stats.describe`, `stats.crosstab`, `stats.frequencies`, `stats.index` |
| Testing and explaining | `stats.t_test`, `stats.anova`, `stats.correlation`, `stats.linear_regression`, `stats.logistic_regression` |
| Predicting | `ts.forecast`, `ml.train`, `ml.evaluate` |
| Simulating | `sim.system_dynamics`, `sim.discrete_event`, `sim.monte_carlo`, `sim.cases_and_checks`\*, `sim.water_over_land`\* |
| Showing | `viz.chart`, `viz.map`, `viz.distribution`, `viz.dashboard`, `viz.kanban`\* |

\* New in version 1.1.0, which is on https://open.quopt.com. An older Quopt Studio, for example on a server of the person's own organisation, cannot run the model. Use them only when the question needs them, and say in the report that the person needs version 1.1.0 or newer.

Prefer several small steps over one long `data.sql`: the person can follow and change them. Use `data.sql` for what no step does. Use `code.python` only when nothing else fits: the person must approve that code before the model runs, and `run` asks for `--allow-code`.

To see how a step type is used, search the example models (https://github.com/Quopt/quopt-studio-examples). Learn from them, but write your own model: they have their own licence, the templates here are free to copy.

### The story: the answer, with live figures

`notebook.story` is what the reader sees first. Never type a result as text. Refer to it, so that it is always the figure of the last run:

```
Of {{per_country.orders | country = All}} orders, {{per_country.not_paid_pct | country = All | decimals 1 | unit %}} are not paid in full.
```

`{{step.column | column = value | ...}}` must point to exactly one cell. Options: `decimals 1`, `thousands`, `percent` (times 100), `sign`, `unit euro`, `scenario name`. `column = first` or `last` works too. A step with several outputs: `{{step.output.column | ...}}`. `run` prints the story with the figures filled in, and names every figure that points to nothing.

A good story has: the answer in the first two sentences, the chart that shows it, what the figures do not show, and `{ "type": "calculation" }`, which lets the reader see the steps. Write it in the language of the person.

## Before you hand over

`run` succeeding does not make the answer right. Look at the output and check:

- **Rows:** does every step keep the number you expect? A join that loses or multiplies rows is the most common mistake.
- **One number by hand:** work out one result from the source rows, or compare it with a figure the institute publishes.
- **Empty cells:** are missing values left out, or counted as zero?
- **Units and scale:** thousands, percent or percentage points, euro of which year.
- **The chart:** look at it with `preview`. Does its type fit, does the title say what is shown and in which unit, and is there no total next to its parts? Put the conclusion in the text and not in the title, because a title does not change with the figures. If you cannot look at pictures, read the line that `run` prints per chart, and say in the report that you did not see the charts.
- **The words:** the story says what the figures show, and no more. Two lines that rise together are not a cause. A small group or a short period is named.

If the data cannot answer the question, say so and give the closest question they can answer. Do not stretch.

## The report

Give the person the `.qs` file and, in their language, at most a page. Save it as `report.md` next to the `.qs` as well:

1. **The answer**, in two or three sentences with the main figures.
2. **The data:** source, period, what one row is, how own tables are linked, and how many rows did not match.
3. **The choices you made** that could change the answer.
4. **What is uncertain** or not answered.
5. **How to open it:** go to https://open.quopt.com/app/workspace.html, choose *Model > Open model…* and pick the file, then *Run model*. The model opens on its story (*Notebook*), and the figures appear after the run. If the model names own files (`upload:`), before running: *Data*, click a table, *Use a downloaded file*, and so on for each table. Not *+ Add data*: that adds a second table.
6. That it was made by an AI, that you ran it with this kit, and that the person should check the result before relying on it.

## Privacy

This kit sends nothing to Quopt. What you read may go to the provider of your AI model. If the tables seem to hold personal or confidential data and the person did not say that this is fine, tell them before you read the rows, and offer this instead: they give you the column names and a small made-up sample, you build the model on that, and they add the real files in Quopt Studio, where they stay in the browser.

When the kit runs on the person's own computer there is a middle way: `tables --private` and `run --private` show names, types, counts, links and the story, but no values from the rows. Then do not open the files yourself either. The names of columns, the warnings and the figures in the story can still tell something, so ask first.
