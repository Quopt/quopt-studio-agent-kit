// Copyright (C) 2026 Quopt IT Services B.V.
// SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial
// Part of the Quopt Studio agent kit. Dual licensed, see LICENSING.md.
//
// Check a .qs file by the app's own rules, and run it with the app's own compute core.

import fs from "node:fs";
import path from "node:path";
import { app, HOME, Problem, python, stepTypes } from "./studio.mjs";
import { fetchTo } from "./sources.mjs";

export async function load(file) {
  const { parseModel } = await app("workspace/model-file.js");
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { throw new Problem(`${file} cannot be read: ${e.message}`); }
  try { return parseModel(text); } catch (e) { throw new Problem(`${file}: ${e.message}`); }
}
export async function save(file, model) {
  const { serializeModel } = await app("workspace/model-file.js");
  fs.writeFileSync(file, serializeModel(model));
}
const pipelines = (m) => [["pipeline", m.pipeline], ...(m.analyses ?? []).map((a) => [`analysis ${a.id}`, a.pipeline])];

// {errors, warnings}. Errors stop the model in Quopt Studio; warnings are what a careful maker still fixes.
export async function check(m) {
  const { checkModel, isRemote, isUpload, runnable, CODE_MODULES } = await app("workspace/model-file.js");
  const { stepProblems } = await app("workspace/step-check.js"), { unknownSettings, settingsText } = await app("workspace/step-hints.js");
  const { parkedSource, parkedText } = await app("workspace/data-sources.js");
  const errors = checkModel(m), warnings = [], defs = stepTypes();
  if (errors.length) { // a wrong step is often the cause, so name those first
    if (Array.isArray(m.pipeline?.steps)) try { for (const [id, list] of Object.entries(stepProblems(m.pipeline, defs, m))) for (const x of [...list].reverse()) errors.unshift(`step '${id}': ${x}`); } catch { /* too broken for this check; the errors above say why */ }
    return { errors: [...new Set(errors)], warnings };
  }
  for (const [name, p] of pipelines(m)) {
    const where = name === "pipeline" ? "" : `${name}: `, before = errors.length;
    for (const s of p.steps) {
      const def = defs.find((d) => d.id === s.module), odd = def ? unknownSettings(def, s.params ?? {}) : [];
      if (odd.length) errors.push(`${where}step '${s.id}': ${s.module} has no setting ${odd.map((x) => `'${x}'`).join(", ")}; it has ${settingsText(def)}`);
    }
    for (const [id, list] of Object.entries(stepProblems(p, defs, m))) for (const x of list) errors.push(`${where}step '${id}': ${x}`);
    if (!p.steps.length) warnings.push(`${where}no steps yet, so there is nothing to run`);
    else if (errors.length === before) {
      const wf = path.join(tempDir(), "check.json");
      fs.writeFileSync(wf, JSON.stringify(runnable(p, m)));
      const r = python("run.py", ["validate", wf]);
      if (r.status !== 0) throw new Problem(r.stderr);
      errors.push(...JSON.parse(r.stdout).errors.map((x) => `${where}${x}`));
    }
    for (const s of p.steps) {
      if (!s.title) warnings.push(`${where}step '${s.id}' has no title; people see its technical name`);
      if (CODE_MODULES.has(s.module)) warnings.push(`${where}step '${s.id}' runs its own Python code: the person must approve it in Quopt Studio before the model runs. Use a step type if one fits.`);
    }
  }
  const used = new Set(pipelines(m).flatMap(([, p]) => p.steps.map((s) => s.params?.data)).filter(Boolean));
  for (const [name, d] of Object.entries(m.data ?? {})) {
    if (!used.has(name)) warnings.push(`data '${name}' is not read by any step`);
    if (d.source && !isRemote(d.source) && !isUpload(d.source)) warnings.push(`data '${name}': the path '${d.source}' only exists on the server of Quopt Studio. Use an https address, 'upload:<file name>' or embedded data.`);
    if (d.source && isRemote(d.source) && !d.licence) warnings.push(`data '${name}': no licence; add 'licence' and 'attribution'`);
    if (d.source && parkedSource(d.source)) warnings.push(`data '${name}': ${parkedText(parkedSource(d.source).name)}`);
    if (!d.title) warnings.push(`data '${name}' has no title`);
    if (!d.description) warnings.push(`data '${name}' has no description: say what one row is`);
  }
  if (!m.description) warnings.push("the model has no description");
  if (m.pipeline.steps.length && !m.pipeline.steps.some((s) => /^viz\./.test(s.module))) warnings.push("no chart, map or table step (viz.*): the reader sees only the raw results");
  return { errors, warnings };
}

let temp;
function tempDir() {
  if (!temp) {
    fs.mkdirSync(path.join(HOME, "remote"), { recursive: true });
    temp = fs.mkdtempSync(path.join(HOME, "remote", "run-"));
    process.on("exit", () => fs.rmSync(temp, { recursive: true, force: true }));
  }
  return temp;
}

// The files of the model's own data ('upload:orders.csv'), looked up by name in these folders.
function findUpload(name, dirs) {
  const at = dirs.map((d) => path.join(d, name)).find((f) => fs.existsSync(f));
  if (!at) throw new Problem(`The file '${name}' was not found in ${dirs.join(", ")}. Give its folder with --data <folder>.`);
  return at;
}

// Run the model, or one of its scenarios or analyses. Returns the result of the compute core.
export async function run(m, { dirs, fresh = false, allowCode = false, scenario, analysis, onSource = () => {} }) {
  const mf = await app("workspace/model-file.js");
  if (scenario) { if (!m.scenarios?.[scenario]) throw new Problem(`No scenario '${scenario}'. The model has: ${Object.keys(m.scenarios ?? {}).join(", ") || "none"}`); m = mf.scenarioModel(m, scenario); }
  const p = analysis ? m.analyses?.find((a) => a.id === analysis)?.pipeline : m.pipeline;
  if (!p) throw new Problem(`No analysis '${analysis}'. The model has: ${(m.analyses ?? []).map((a) => a.id).join(", ") || "none"}`);
  if (!p.steps.length) throw new Problem("The pipeline has no steps.");
  const code = p.steps.filter((s) => mf.CODE_MODULES.has(s.module));
  if (code.length && !allowCode) throw new Problem(`${code.map((s) => `'${s.id}'`).join(", ")} run${code.length > 1 ? "" : "s"} Python code from the model file on this computer. Read that code first; then run again with --allow-code.`);
  for (const s of code) mf.codeApprovals.add(s.params?.code ?? "");
  const wf = mf.runnable(p, m), dir = tempDir(), files = {};
  for (const [name, d] of Object.entries(m.data ?? {})) {
    if (d.source === undefined || !wf.steps.some((s) => s.params?.path === mf.sourceOf(name, d).path)) continue;
    const { path: from, url } = mf.sourceOf(name, d);
    if (!url) throw new Problem(`data '${name}': the path '${d.source}' only exists on the server of Quopt Studio.`);
    const to = path.join(dir, `${name}${path.extname(from)}`);
    if (mf.isUpload(url)) fs.copyFileSync(findUpload(url.slice("upload:".length), dirs), to);
    else await fetchTo(url, to, { fresh });
    files[from] = to;
    onSource(name, d, fs.statSync(to).size);
  }
  fs.writeFileSync(path.join(dir, "wf.json"), JSON.stringify(wf));
  fs.writeFileSync(path.join(dir, "files.json"), JSON.stringify(files));
  const r = python("run.py", ["run", path.join(dir, "wf.json"), path.join(dir, "files.json")]);
  if (r.status !== 0) throw new Problem(r.stderr.trim());
  const out = JSON.parse(r.stdout);
  if (out.errors) throw new Problem(out.errors.join("\n"));
  return out;
}

// The story of the notebook with the figures of this run filled in: {texts: [{where, text, ...}], missing: [{where, raw, why}]}.
// name: the scenario of this run, whose figures then stand where the base has its own.
export async function story(m, out, opts, name = "") {
  const st = await app("workspace/story.js"), draw = await pictures(m, out), got = { "": out.tables, ...(name ? { [name]: out.tables } : {}) }, missing = [];
  const texts = [...st.storyBlocks(m).map((b) => (b.type === "text" ? { where: `story ${b.n}`, text: b.text } : b.type === "chart" ? { where: `story ${b.n}`, picture: draw(b.step), text: "" } : { where: `story ${b.n}`, text: `[${b.type}]`, part: b.type })),
    ...st.questionsOf(m).map((q) => ({ where: `question ${q.n}`, text: `### ${q.question}\n\n${q.answer}` }))];
  for (const { text } of texts) for (const { ref } of st.refsIn(text)) if (ref?.scenario && !got[ref.scenario]) got[ref.scenario] = (await run(m, { ...opts, scenario: ref.scenario, onSource: () => {} })).tables;
  const start = m.notebook?.time?.start, ctx = { lang: st.storyLanguage(m), tables: (scenario) => got[scenario] ?? null, chosen: (c) => (st.timedBy(m.notebook?.time, c) ? start ?? "first" : null) };
  const used = new Set(texts.flatMap((t) => [...st.refsIn(t.text).map((x) => x.ref?.step), t.picture?.step]).filter(Boolean));
  for (const t of texts) {
    missing.push(...st.missingIn(t.text, ctx).map((x) => ({ where: t.where, ...x })));
    t.text = t.picture ? `[${t.picture.module} ${t.picture.step}: ${t.picture.title}]\n${t.picture.text}` : st.fillText(t.text, ctx);
    if (t.picture?.bad) missing.push({ where: t.where, raw: `the chart '${t.picture.step}'`, why: t.picture.text });
  }
  return { texts, missing, used: [...used] };
}

// The pictures of a run, drawn by the app's own chart code: (step id) => {step, module, title, text, legend, svg, bad}.
async function pictures(m, out) {
  const C = await app("workspace/charts.js");
  return (id) => {
    const s = m.pipeline.steps.find((x) => x.id === id), p = s?.params ?? {}, t = out.tables[`${id}.series`], labels = out.tables[`${id}.labels`];
    const base = { step: id, module: s?.module, title: p.title || s?.title || id, legend: "", svg: "" };
    if (s?.module !== "viz.chart" || !t) return { ...base, text: "Drawn only in Quopt Studio." };
    const cols = t.schema.map((f) => f.name), names = cols.slice(1), col = (n) => t.rows.map((r) => r[cols.indexOf(n)]), has = (n) => names.includes(n);
    const label = (n) => p.names?.find((x) => x.column === n)?.name || labels?.rows.find((r) => r[0] === n)?.[1] || n;
    const type = p.type ?? "line", primary = (p.primary ?? []).filter(has), look = { ...p }; delete look.title;
    const draw = (kind, list) => C.render(kind, { xs: t.rows.map((r) => r[0]), series: C.columnsFor(kind, names, list).map((n) => ({ name: n, title: label(n), ys: col(n) })), params: look, readable: {}, col, has });
    // Lines, bars and areas: Quopt Studio draws a small chart per column. The nearest type of the same family stands in for them here.
    const small = { line: "lines", step: "lines", area: "stacked_area", bar: "column" }[type];
    const all = C.SMALL.has(type) ? (small ? primary.map((n) => draw(small, [n])) : []) : [draw(type, primary)];
    const text = all.map((r) => r.text).join("\n") || (primary.length ? "Drawn only in Quopt Studio." : "No columns to show.");
    return { ...base, text, legend: all.map((r) => r.legend).join(""), svg: all.map((r) => r.svg).join(""), bad: !primary.length || all.some((r) => !r.svg), standsIn: !!small };
  };
}

// The story as one web page, to look at the charts and the text before handing over.
export async function page(m, out, told) {
  const { toHTML } = await app("workspace/notebook-export.js"), { mdToHTML } = await app("workspace/markdown.js"), draw = await pictures(m, out);
  const block = (x) => ({ pictures: [{ title: x.title, size: "full", legend: x.legend, svg: x.svg, note: x.svg ? (x.standsIn ? "Quopt Studio draws this chart a little differently: a small chart per column." : "") : x.text }] });
  const story = told.texts.length ? told.texts.map((t) => (t.picture ? block(t.picture) : { html: mdToHTML(t.part ? `*Here Quopt Studio shows: ${t.part}.*` : t.text) })) : m.pipeline.steps.filter((s) => s.module.startsWith("viz.") && s.module !== "viz.dashboard").map((s) => block(draw(s.id)));
  return toHTML([], { title: m.title, model: m.title, version: m.version, story, pictures: {} }).replace(/<p class="m">[^<]*<\/p>/, `<p class="m">A preview, made with the Quopt Studio agent kit. Quopt Studio itself shows more.</p>`);
}
