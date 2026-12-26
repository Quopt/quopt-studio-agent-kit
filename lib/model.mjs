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
  const { stepProblems } = await app("workspace/step-check.js");
  const errors = checkModel(m), warnings = [], defs = stepTypes();
  if (errors.length) { // a wrong step is often the cause, so name those first
    if (Array.isArray(m.pipeline?.steps)) try { for (const [id, list] of Object.entries(stepProblems(m.pipeline, defs, m))) for (const x of [...list].reverse()) errors.unshift(`step '${id}': ${x}`); } catch { /* too broken for this check; the errors above say why */ }
    return { errors: [...new Set(errors)], warnings };
  }
  for (const [name, p] of pipelines(m)) {
    const where = name === "pipeline" ? "" : `${name}: `, before = errors.length;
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

// The story of the notebook with the figures of this run filled in: {texts: [{where, text}], missing: [{where, raw, why}]}.
export async function story(m, out, opts) {
  const st = await app("workspace/story.js"), got = { "": tablesOf(out) }, missing = [];
  const texts = [...st.storyBlocks(m).map((b) => (b.type === "text" ? { where: `story ${b.n}`, text: b.text } : { where: `story ${b.n}`, text: `[${b.type}${b.step ? ` ${b.step}` : ""}]` })),
    ...st.questionsOf(m).map((q) => ({ where: `question ${q.n}`, text: `${q.question}\n${q.answer}` }))];
  for (const { text } of texts) for (const { ref } of st.refsIn(text)) if (ref?.scenario && !got[ref.scenario]) got[ref.scenario] = tablesOf(await run(m, { ...opts, scenario: ref.scenario, onSource: () => {} }));
  const start = m.notebook?.time?.start, ctx = { tables: (scenario) => got[scenario] ?? null, chosen: (c) => (c === m.notebook?.time?.column ? start ?? "first" : null) };
  for (const t of texts) { missing.push(...st.missingIn(t.text, ctx).map((x) => ({ where: t.where, ...x }))); t.text = st.fillText(t.text, ctx); }
  return { texts, missing };
}
const tablesOf = (out) => out.tables; // as in the app: a story reads the tables of the run
