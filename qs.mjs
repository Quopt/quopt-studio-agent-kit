#!/usr/bin/env node
// Copyright (C) 2026 Quopt IT Services B.V.
// SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial
// Part of the Quopt Studio agent kit. Dual licensed, see LICENSING.md.
//
// The command line of the kit. `node qs.mjs help` lists the commands.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { Problem, setup, ready, stepTypes, python } from "./lib/studio.mjs";

const HELP = `node qs.mjs <command>

  setup                                   fetch the fixed version of Quopt Studio and its Python packages (once)

  tables <file> ...                       your own tables: columns, keys, links between them, reading problems
  providers                               the public sources
  find <words> [--provider CBS]           tables of public sources (English or Dutch words)
  codes <provider> <table> [--var NAME] [--words W]    the variables of a table and their codes
  source <provider> <table> [NAME=code,code ...] [--start 2010] [--end 2024] [--title T]
                                          the data entry for that choice, and its first rows
                                          (CBS: --freq year, quarter or month as well)

  steps [words | id ...]                  the step types; with ids: their inputs, outputs and settings
  check <model.qs>                        is the file valid by the rules of Quopt Studio?
  run <model.qs> [--data DIR ...]         fetch the data, run the model, show the results and the story
      [--step ID] [--rows N] [--scenario NAME] [--analysis ID] [--fresh] [--allow-code] [--all]
  preview <model.qs> [--out FILE.html]    the story and its charts as one web page, to look at before you hand over
  embed <model.qs> <data name> ... [--data DIR]  store small own tables in the model file (at most 5,000 rows)
      [--out OTHER.qs]

  --private with tables and run: no values from the rows, only names, types, counts and the story
  --json on any command gives the full answer as JSON. Exit code 0: fine, 1: a problem, 2: wrong use.`;

let parsed;
try { parsed = parseArgs({ allowPositionals: true, options: {
  json: { type: "boolean" }, help: { type: "boolean", short: "h" }, provider: { type: "string" }, var: { type: "string" }, words: { type: "string" },
  start: { type: "string" }, end: { type: "string" }, title: { type: "string" }, data: { type: "string", multiple: true }, step: { type: "string" }, rows: { type: "string" },
  scenario: { type: "string" }, analysis: { type: "string" }, fresh: { type: "boolean" }, "allow-code": { type: "boolean" },
  freq: { type: "string" }, all: { type: "boolean" }, private: { type: "boolean" }, out: { type: "string" } } }); } catch (e) { console.error(`${e.message.split(". ")[0]}.\n\n${HELP}`); process.exit(2); }
const { values: opt, positionals } = parsed;
const [cmd, ...args] = positionals;
const n = (x) => Number(x).toLocaleString("en");
const say = (...x) => console.log(...x);
const answer = (x, print) => (opt.json ? say(JSON.stringify(x, null, 1)) : print(x));
const need = (ok, what) => { if (!ok) { console.error(`${what}\n\n${HELP}`); process.exit(2); } };
const cell = (v) => (v == null ? "" : typeof v === "number" && !Number.isInteger(v) ? String(Number(v.toPrecision(7))) : String(v).replace(/\s+/g, " ").slice(0, 48));

function grid(names, rows) {
  const all = [names, ...rows.map((r) => r.map(cell))], w = names.map((_, i) => Math.max(...all.map((r) => String(r[i]).length)));
  for (const r of all) say(`  ${r.map((v, i) => String(v).padEnd(w[i])).join("  ").trimEnd()}`);
}

// A step type in short: what goes in and out, and one line per setting.
function describe(d) {
  const kind = (p) => (p.enum ? p.enum.map((e) => JSON.stringify(e)).join(" | ") : p.type === "array" ? `[${p.items ? kind(p.items) : "any"}]` : p.type === "object" && p.properties ? `{${Object.entries(p.properties).map(([k, v]) => `${k}${p.required?.includes(k) ? "" : "?"}: ${kind(v)}`).join(", ")}}` : p.oneOf || p.anyOf ? (p.oneOf ?? p.anyOf).map(kind).join(" or ") : [p.type ?? "any"].flat().join(" or "));
  const port = (l) => (l ?? []).map((x) => `${x.name}${x.optional || x.required === false ? "?" : ""}`).join(", ") || "none", page = d.file.replace(/\.json$/, ".md");
  say(`\n${d.id}  version ${d.version}  ${d.title}\n${d.description}\n  inputs: ${port(d.inputs)}   outputs: ${port(d.outputs)}   (* must be given)`);
  for (const [k, p] of Object.entries(d.params?.properties ?? {})) say(`  ${k}${d.params.required?.includes(k) ? "*" : ""}: ${kind(p)}${p.default !== undefined && p.default !== "" && JSON.stringify(p.default) !== "[]" ? ` = ${JSON.stringify(p.default)}` : ""}${p.description ? `\n      ${p.description.replace(/\s+/g, " ").slice(0, 330)}` : ""}`);
  if (fs.existsSync(page)) say(`  explanation with an example: ${path.relative(process.cwd(), page)}`);
}

const commands = {
  async setup() { say(await setup()); },

  async tables() {
    need(args.length, "Name one or more files.");
    const r = python("tables.py", args);
    if (r.status !== 0) throw new Problem(r.stderr);
    const got = JSON.parse(r.stdout);
    if (opt.private) for (const t of got.tables) for (const c of t.columns) for (const k of ["values", "examples", "from", "to"]) delete c[k];
    answer(got, () => {
      for (const t of got.tables) {
        say(`\n${t.name}  (${t.file}, ${n(t.rows)} rows)   possible key: ${t.keys.join(", ") || "none"}`);
        grid(["column", "type", "empty", "different", "from .. to, or values"], t.columns.map((c) => [c.name, c.type, c.empty, c.different, (c.type.startsWith("text (") && c.from !== undefined ? `${c.from} .. ${c.to}` : c.values?.join(" | ")) ?? c.examples?.join(" | ") ?? (c.from !== undefined ? `${c.from} .. ${c.to}` : "")]));
        for (const w of t.warnings) say(`  ! ${w}`);
        say(`  data entry:  "${t.name}": ${JSON.stringify({ title: t.file, description: "...", source: `upload:${t.file}`, read_only: true })}`);
        say(`  source step: ${JSON.stringify({ id: `read_${t.name}`, module: t.step.module, version: t.step.version, title: "...", params: { data: t.name, ...t.step.params } })}`);
      }
      say(got.links.length ? "\nLinks between the tables (from the values; judge whether they mean the same):" : got.tables.length > 1 ? "\nNo links found between the tables." : "");
      for (const l of got.links) say(`  ${l.from.join(".")} -> ${l.to.join(".")}  ${l.kind}; ${n(l.rows_without_match)} rows without a match, ${n(l.rows_empty)} empty; ${n(l.never_used)} rows of ${l.to[0]} never used`);
      for (const e of got.errors) say(`\n! ${e}`);
    });
    if (got.errors.length) process.exitCode = 1;
  },

  async providers() { const s = await import("./lib/sources.mjs"); answer(await s.providers(), (l) => l.forEach((p) => say(`${p.id.padEnd(12)} ${p.name}`))); },

  async find() {
    need(args.length, "Give words to look for.");
    const s = await import("./lib/sources.mjs");
    answer(await s.find(args.join(" "), opt.provider), (l) => {
      if (!l.length) say("Nothing found. Try other or fewer words, in English or in the language of the institute.");
      for (const x of l.slice(0, 60)) say(`${x.provider.padEnd(8)} ${String(x.id).padEnd(34)} ${x.title}${x.from ? `  [${x.from}-${x.to ?? ""}]` : ""}`);
      if (!opt.provider) {
        const full = [...new Set(l.map((x) => x.provider))].filter((p) => l.filter((x) => x.provider === p).length >= s.PER_PROVIDER);
        if (full.length) say(`\nAt most ${s.PER_PROVIDER} tables per institute. For more, add --provider ${full.join(" or --provider ")}.`);
      }
      if (l.length > 60) say(`... and ${n(l.length - 60)} more; use more words.`);
    });
  },

  async codes() {
    need(args.length === 2, "Give a provider and a table.");
    const s = await import("./lib/sources.mjs"), t = await s.codes(...args), ws = (opt.words ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    t.vars = t.vars.filter((v) => !opt.var || v.id === opt.var).map((v) => ({ ...v, total: v.codes.length, codes: v.codes.filter((c) => ws.every((w) => `${c.id} ${c.title}`.toLowerCase().includes(w))) }));
    answer(t, () => {
      say(`${t.title}\nlicence: ${t.licence}`);
      if (t.about) say(`${t.about.slice(0, 1500)}`);
      const most = opt.var || ws.length ? 400 : 25;
      for (const v of t.vars) {
        say(`\n${v.id}  ${v.title ?? ""}  (${n(v.total)} codes${v.free ? ", free text" : ""})`);
        const periods = !opt.var && !ws.length && s.periodsOf(v);
        if (periods) { for (const p of periods) say(`  per ${p.name}: ${p.codes[0].id} to ${p.codes.at(-1).id}, ${n(p.codes.length)} codes${p.codes.some((c) => c.status) ? `; provisional: ${p.codes.filter((c) => c.status).map((c) => c.id).slice(0, 6).join(", ")}` : ""}   (source: --start 2015 --end 2024 --freq ${p.name})`); continue; }
        const years = v.codes.length > most && v.codes.every((c) => /^\d{4}/.test(c.id)); // of a long list of periods: the first and the newest
        if (years) { const ids = v.codes.map((c) => c.id).sort(); say(`  ${ids.slice(0, 3).join(", ")} ... ${ids.slice(-12).join(", ")}`); continue; }
        for (const c of v.codes.slice(0, most)) say(`  ${c.id}  ${c.title}${c.unit ? ` [${c.unit}]` : ""}${c.status ? ` (${c.status})` : ""}${c.about && (ws.length || v.codes.length <= 12) ? `\n      ${c.about.replace(/\n/g, " ").slice(0, 400)}` : ""}`);
        if (v.codes.length > most) say(`  ... ${n(v.codes.length - most)} more: --var ${v.id}, with --words to narrow`);
      }
    });
  },

  async source() {
    need(args.length >= 2, "Give a provider and a table.");
    const s = await import("./lib/sources.mjs"), filter = {};
    for (const a of args.slice(2)) { const i = a.indexOf("="); need(i > 0, `'${a}' is not NAME=code,code`); filter[a.slice(0, i)] = a.slice(i + 1).split(","); }
    const e = await s.entry(args[0], args[1], filter, opt), file = path.join(fs.mkdtempSync(path.join(fs.realpathSync((await import("node:os")).tmpdir()), "qs-")), "source.csv");
    await s.fetchTo(e.source, file, { fresh: opt.fresh });
    const text = fs.readFileSync(file, "utf8"), lines = text.split("\n");
    fs.rmSync(path.dirname(file), { recursive: true });
    const module = e.sdmx ? "io.sdmx_source" : "io.csv_source", version = stepTypes().find((d) => d.id === module).version;
    const step = { id: "read", module, version, title: "...", params: { data: "<name>", ...(e.sdmx?.keep ? { keep: e.sdmx.keep } : {}) } };
    answer({ entry: e, step, rows: lines.filter(Boolean).length - 1, head: lines.slice(0, 6) }, (x) => {
      say(`data entry (put it under "data" with a name of your own):\n${JSON.stringify(e, null, 1)}\n\nsource step:\n${JSON.stringify(step)}\n\n${n(x.rows)} rows. The first:`);
      x.head.forEach((l) => say(`  ${l.slice(0, 220)}`));
      if (lines.slice(1).some((l) => /(^|,)\d+(_\d+)+(,|$)/.test(l))) say("\n! Some codes look like 1050010_2. Quopt Studio reads such a column as numbers and drops the _. Filter and pivot on the column with the names (<variable>_title) instead.");
    });
  },

  async steps() {
    const defs = stepTypes(), some = args.map((a) => defs.find((d) => d.id === a));
    if (args.length && some.every(Boolean)) {
      const clean = some.map(({ file, _copyright, schema_version, implementation, aliases, ...d }) => d);
      return answer(clean.length > 1 ? clean : clean[0], () => some.forEach(describe));
    }
    if (args.some((a) => /^[a-z]+\.[a-z_0-9]+$/.test(a))) throw new Problem(`No step type ${args.filter((a, i) => !some[i]).map((a) => `'${a}'`).join(", ")}. Look for it by words.`);
    const { searchSteps } = await import("./lib/studio.mjs").then((m) => m.app("workspace/catalog.js"));
    const list = args.length ? searchSteps(defs, args.join(" "), { limit: 25 }).map((x) => x.def ?? x) : [...defs].sort((a, b) => a.id.localeCompare(b.id));
    answer(list.map(({ id, version, title, description }) => ({ id, version, title, description })), (l) => { for (const d of l) say(`${d.id.padEnd(26)} ${d.version}  ${d.title}: ${d.description.split(/(?<=\.) /)[0].slice(0, 150)}`); if (!l.length) say("No step type found; run `steps` for all of them."); });
  },

  async check() {
    need(args.length === 1, "Name one .qs file.");
    const m = await import("./lib/model.mjs"), { model, note } = await m.load(args[0]), r = await m.check(model);
    answer(r, () => {
      if (note) say(note);
      for (const e of r.errors) say(`ERROR    ${e}`);
      for (const w of r.warnings) say(`warning  ${w}`);
      say(r.errors.length ? `${r.errors.length} error(s): Quopt Studio cannot run this model.` : "Valid. Now run it: many mistakes only show in a run.");
    });
    if (r.errors.length) process.exitCode = 1;
  },

  async run() {
    need(args.length === 1, "Name one .qs file.");
    const m = await import("./lib/model.mjs"), { model } = await m.load(args[0]), c = await m.check(model);
    if (c.errors.length) throw new Problem(`Not run, because the check failed:\n${c.errors.map((e) => `  ${e}`).join("\n")}`);
    const log = opt.json ? () => {} : say;
    const how = { dirs: [...(opt.data ?? []), path.dirname(path.resolve(args[0]))], fresh: opt.fresh, allowCode: opt["allow-code"] };
    const out = await m.run(model, { ...how, scenario: opt.scenario, analysis: opt.analysis,
      onSource: (name, d, bytes) => log(`read ${name}: ${n(bytes)} bytes from ${d.source.startsWith("upload:") ? d.source.slice(7) : new URL(d.source).hostname}`) });
    if (!opt.analysis) out.story = await m.story(model, out, how, opt.scenario);
    if (opt.step && !out.report.steps.some((s) => s.id === opt.step)) throw new Problem(`No step '${opt.step}'. Steps: ${out.report.steps.map((s) => s.id).join(", ")}`);
    if (opt.step && opt.json) for (const part of ["tables", "previews", "samples"]) out[part] = Object.fromEntries(Object.entries(out[part] ?? {}).filter(([k]) => k.split(".")[0] === opt.step));
    if (opt.private) for (const part of ["tables", "previews", "samples"]) for (const t of Object.values(out[part] ?? {})) t.rows = [];
    answer(out, () => {
      const kept = new Set(Object.keys(out.tables).map((k) => k.split(".")[0])), used = new Set(out.story?.used ?? []), leftOut = new Set();
      say("\nsteps:");
      grid(["step", "type", "rows in", "rows out", "a story can use it"], out.report.steps.map((s) => [s.id, s.module, n(s.rows_in ?? 0), n(s.rows_out ?? 0), kept.has(s.id) ? "yes" : ""]));
      const rows = Number(opt.rows ?? (opt.step ? 40 : 8));
      // A step that works row by row keeps no table of its own; the run has a few of its rows.
      const has = (id) => Object.keys({ ...out.previews, ...out.tables }).some((k) => k.split(".")[0] === id);
      const few = Object.entries(out.samples).filter(([id, t]) => t.columns.length && !has(id)).map(([id, t]) => [`${id}.data`, { schema: t.columns.map((name) => ({ name })), rows: t.rows, num_rows: t.num_rows }]);
      for (const [k, t] of [...Object.entries(out.tables), ...Object.entries(out.previews).filter(([k]) => !out.tables[k]), ...(opt.step ? few : [])]) {
        const id = k.split(".")[0];
        if (opt.private) continue;
        if (opt.step ? id !== opt.step : k.endsWith(".labels") && !opt.all) continue;
        if (!opt.step && !opt.all && used.size && !used.has(id)) { leftOut.add(id); continue; }
        const names = t.schema.map((f) => f.name), show = names.slice(0, 14);
        say(`\n${k}  (${n(t.num_rows)} rows${names.length > 14 ? `, ${names.length} columns: ${names.join(", ").slice(0, 400)}` : ""})`);
        grid(show, t.rows.slice(0, rows).map((r) => r.slice(0, 14)));
      }
      if (leftOut.size) say(`\nNot shown, because the story does not use them: ${[...leftOut].join(", ")}. See one with --step <id> --rows 40, or everything with --all.`);
      if (!opt.step && out.story?.texts.length) say(`\nThe story${opt.scenario ? ` with scenario ${opt.scenario}` : ""}, as the reader sees it:\n${out.story.texts.map((t) => t.text).join("\n\n").replace(/^/gm, "  | ")}`);
      for (const x of out.story?.missing ?? []) say(`\n! ${x.where}: ${x.raw} shows nothing: ${x.why}`);
      say("\nThe run succeeded. Judge the numbers yourself: row counts, empty cells, totals and units.");
    });
    if (out.story?.missing.length) process.exitCode = 1;
  },

  async preview() {
    need(args.length === 1, "Name one .qs file.");
    const m = await import("./lib/model.mjs"), { model } = await m.load(args[0]), c = await m.check(model);
    if (c.errors.length) throw new Problem(`Not drawn, because the check failed:\n${c.errors.map((e) => `  ${e}`).join("\n")}`);
    const how = { dirs: [...(opt.data ?? []), path.dirname(path.resolve(args[0]))], fresh: opt.fresh, allowCode: opt["allow-code"] }, out = await m.run(model, { ...how, scenario: opt.scenario });
    const told = await m.story(model, out, how, opt.scenario), to = opt.out ?? `${args[0].replace(/\.qs$/i, "")}.preview.html`;
    fs.writeFileSync(to, await m.page(model, out, told));
    say(`${to}: the story with its charts, as one web page. Open it in a browser, or make a picture of it, and look at the charts.`);
    for (const x of told.missing) say(`! ${x.where}: ${x.raw} shows nothing: ${x.why}`);
    if (told.missing.length) process.exitCode = 1;
  },

  async embed() {
    need(args.length >= 2, "Name a .qs file and one or more of its data names.");
    const m = await import("./lib/model.mjs"), { model } = await m.load(args[0]), [file, ...names] = args, done = [], dirs = [...(opt.data ?? []), path.dirname(path.resolve(file))];
    const steps = [model.pipeline, ...(model.analyses ?? []).map((a) => a.pipeline)].flatMap((p) => p.steps), newest = (id) => stepTypes().find((x) => x.id === id).version;
    for (const name of names) {
      const d = model.data?.[name], readers = steps.filter((s) => s.params?.data === name);
      if (!d) throw new Problem(`No data '${name}'. The model has: ${Object.keys(model.data ?? {}).join(", ")}`);
      if (d.embedded) { done.push(`'${name}' is already in the model file.`); continue; }
      if (!readers.length) throw new Problem(`No step reads '${name}'.`);
      const whole = { id: "whole_table", module: "data.sql", version: newest("data.sql"), inputs: { data: `${readers[0].id}.data` }, params: { query: "SELECT * FROM a" } };
      const out = await m.run({ ...model, data: { [name]: d }, pipeline: { ...model.pipeline, steps: [readers[0], whole] } }, { dirs });
      const t = out.tables["whole_table.data"];
      if (t.num_rows > 5000) throw new Problem(`'${name}' has ${n(t.num_rows)} rows; at most 5,000 fit in a model file. Leave it as a file; the person adds it on the Data page.`);
      const { source, bytes, fingerprint, read_only, format, delimiter, sheet, header_row, ...keep } = d;
      model.data[name] = { ...keep, embedded: { columns: t.schema.map((f) => f.name), rows: t.rows }, embedded_from: source };
      for (const s of readers) { s.module = "io.embedded_source"; s.version = newest("io.embedded_source"); s.params = { data: name }; }
      done.push(`'${name}' (${n(t.num_rows)} rows) is now in ${opt.out ?? file}. Everyone who gets this file gets these rows.`);
    }
    await m.save(opt.out ?? file, model);
    done.forEach((x) => say(x));
  },
};

try {
  if (!cmd || cmd === "help" || opt.help) say(HELP);
  else {
    need(commands[cmd], `Unknown command '${cmd}'.`);
    if (cmd !== "setup") ready();
    await commands[cmd]();
  }
} catch (e) {
  if (e instanceof Problem) { console.error(e.message); process.exitCode = 1; } else if (process.env.QS_DEBUG) throw e; else { console.error(`${e.message}\n(QS_DEBUG=1 shows where)`); process.exitCode = 1; }
}
