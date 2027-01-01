// Copyright (C) 2026 Quopt IT Services B.V.
// SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial
// Part of the Quopt Studio agent kit. Dual licensed, see LICENSING.md.
//
// The fixed version of Quopt Studio in .studio/app, and the Python environment in .studio/venv.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

export const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const HOME = path.join(KIT, ".studio"); // the site root for the compute core: it holds app/ and remote/
export const APP = path.join(HOME, "app");
const PIN = JSON.parse(fs.readFileSync(path.join(KIT, "studio.json"), "utf8"));
const venvPython = path.join(HOME, "venv", ...(process.platform === "win32" ? ["Scripts", "python.exe"] : ["bin", "python"]));

export class Problem extends Error {} // a message for the reader, without a stack

export function command(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 30, ...opts });
  if (r.error) throw new Problem(`${cmd} could not be started: ${r.error.message}`);
  return r;
}
const must = (cmd, args, opts) => {
  const r = command(cmd, args, opts);
  if (r.status !== 0) throw new Problem(`${cmd} ${args.join(" ")} failed:\n${r.stderr || r.stdout}`);
  return r.stdout.trim();
};

export async function setup() {
  fs.mkdirSync(HOME, { recursive: true });
  if (!fs.existsSync(path.join(APP, ".git"))) must("git", ["init", "-q", APP]);
  if (command("git", ["-C", APP, "rev-parse", "HEAD"]).stdout.trim() !== PIN.commit) {
    must("git", ["-C", APP, "fetch", "-q", "--depth", "1", PIN.repository, PIN.commit]);
    must("git", ["-C", APP, "checkout", "-q", "--force", PIN.commit]);
  }
  if (!fs.existsSync(venvPython)) {
    const tries = process.platform === "win32" ? [["py", ["-3"]], ["python", []]] : [["python3", []], ["python", []]];
    const found = tries.find(([c, a]) => { const r = spawnSync(c, [...a, "-c", "import sys; sys.exit(sys.version_info < (3, 11))"]); return !r.error && r.status === 0; });
    if (!found) throw new Problem("Python 3.11 or newer was not found. Install it and run setup again.");
    must(found[0], [...found[1], "-m", "venv", path.join(HOME, "venv")]);
  }
  must(venvPython, ["-m", "pip", "install", "-q", "--disable-pip-version-check", "-r", path.join(KIT, "requirements.txt")]);
  return `Ready: Quopt Studio ${PIN.commit.slice(0, 7)} and its Python packages are in .studio/.`;
}

export function ready() {
  if (!fs.existsSync(path.join(APP, "workspace", "model-file.js")) || !fs.existsSync(venvPython)) throw new Problem("Run `node qs.mjs setup` first.");
  const at = command("git", ["-C", APP, "rev-parse", "HEAD"]).stdout.trim();
  if (at !== PIN.commit) throw new Problem("The kit was updated. Run `node qs.mjs setup` again.");
}

// A module of the app itself, so the kit follows the same rules as Quopt Studio.
export const app = (file) => import(pathToFileURL(path.join(APP, file)).href);

export function python(script, args, { env = {} } = {}) {
  return command(venvPython, [path.join(KIT, "lib", script), ...args], { env: { ...process.env, PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1", ...env }, stdio: ["ignore", "pipe", "pipe"] });
}

let defs;
export function stepTypes() {
  const dir = path.join(APP, "steps"); // one folder per step type
  return (defs ??= fs.readdirSync(dir).map((d) => path.join(dir, d, "step.json")).filter((f) => fs.existsSync(f)).map((f) => ({ ...JSON.parse(fs.readFileSync(f, "utf8")), file: f })));
}
