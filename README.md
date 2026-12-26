<!-- Copyright (C) 2026 Quopt IT Services B.V. SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial. Dual licensed: AGPL-3.0 or a commercial licence, see LICENSING.md. -->
# Quopt Studio agent kit

*Are you an AI agent? Clone this repository and follow [AGENTS.md](AGENTS.md).*

Let an AI agent make a model for [Quopt Studio](https://studio.quopt.com). You give it a research question, and your own tables if you have them. You get back a `.qs` file that has been checked and run, with a short report.

## Use it

Give this to Claude Code, or another AI agent that can read files and run commands:

> Use https://github.com/Quopt/quopt-studio-agent-kit. These are my tables: customers.csv, orders.csv and payments.csv. My question: which orders are not paid in full, per country? Make a .qs file.

Without tables of your own, the agent looks for public statistics:

> Use https://github.com/Quopt/quopt-studio-agent-kit. Are more people in the Netherlands living alone, and does ageing explain it? Make a .qs file.

Then open the file in [Quopt Studio](https://studio.quopt.com) with *Model > Open model…*. If the model uses your own files, go to *Data*, click a table and choose *Use a downloaded file*, for each table. They stay in your browser. Press *Run model*, and click *Notebook* to read the story.

The agent needs Node 20.12+, Python 3.11+, git and internet. A chat without those can read the instructions, but cannot test the model.

## What is in it

- [AGENTS.md](AGENTS.md): the instructions for the agent. `CLAUDE.md` and `SKILL.md` point to it.
- [FORMAT.md](FORMAT.md): more about the model file.
- `qs.mjs`: the commands to look at tables, find public data, find step types, and check, run and look at a model. It uses the checks and the compute core of a fixed version of [quopt-studio](https://github.com/Quopt/quopt-studio), named in `studio.json`.
- `templates/`: four complete models to start from.

## Privacy

This kit runs on your own computer or in the environment of your AI agent. Quopt receives nothing: not your tables, not your question and not the model. The kit contacts GitHub and the Python package index during setup, and the institutes whose public figures the model uses.

Your AI provider may receive your data, because the agent reads your files. Check its terms before you use personal or confidential data, and prefer anonymised data or a small made-up sample. A `.qs` file can contain your tables, so whoever gets the file can read them.

An agent that works on your own computer can use the kit with `--private`: it then sees the names of the columns, the counts and the outcome, but not the rows.

You are responsible for the data you use and for what your AI provider does with it. For personal data that includes the duties of the GDPR.

## Check the result

An AI makes mistakes, also in a model that runs. Check the outcome before you rely on it. The kit and what you make with it come without any warranty.

## Licence

Dual licensed: AGPL-3.0 or a commercial licence from Quopt IT Services B.V. The templates are 0BSD, so you may copy them freely. **The models you make with this kit are yours.** See [LICENSING.md](LICENSING.md).
