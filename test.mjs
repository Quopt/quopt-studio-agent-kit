// Copyright (C) 2026 Quopt IT Services B.V.
// SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial
//
// Checks the kit itself: the templates are valid, run and give the known figures, and wrong models are refused.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const kit = path.dirname(fileURLToPath(import.meta.url)), own = path.join(kit, "templates", "own-tables"), tmp = mkdtempSync(path.join(tmpdir(), "qs-kit-"));
const qs = (...args) => { const r = spawnSync(process.execPath, [path.join(kit, "qs.mjs"), ...args], { encoding: "utf8", maxBuffer: 1 << 28 }); return { code: r.status, out: r.stdout + r.stderr }; };
let bad = 0;
const test = (name, ok, more = "") => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n${String(more).slice(-1500)}`}`); };
const changed = (name, change) => { const m = JSON.parse(readFileSync(path.join(own, "orders-not-paid.qs"), "utf8")); change(m); const f = path.join(tmp, name); writeFileSync(f, JSON.stringify(m)); return f; };

let r = qs("run", path.join(own, "orders-not-paid.qs"));
test("own tables: runs, with the known answer in the story", r.code === 0 && r.out.includes("Of 200 orders, **31** (15.5%)"), r.out);
r = qs("run", path.join(kit, "templates", "living-alone.qs"));
test("public figures: runs, with the known answer in the story", r.code === 0 && r.out.includes("In 2022 it was **39.0%**"), r.out);
r = qs("tables", ...["customers", "orders", "payments"].map((n) => path.join(own, `${n}.csv`)));
test("tables: finds both links", r.code === 0 && r.out.includes("orders.customer_id -> customers.customer_id") && r.out.includes("payments.order_id -> orders.order_id"), r.out);
r = qs("check", changed("module.qs", (m) => { m.pipeline.steps.at(-1).module = "viz.nothing"; }));
test("check: refuses an unknown step type", r.code === 1 && r.out.includes("viz.nothing"), r.out);
r = qs("run", changed("column.qs", (m) => { m.pipeline.steps.at(-1).params.primary = ["nothing"]; }), "--data", own);
test("run: names a column that is not there", r.code === 1 && r.out.includes("nothing"), r.out);
r = qs("run", changed("figure.qs", (m) => { m.notebook.story[0].text = "{{per_country.orders | country = FR}}"; }), "--data", own);
test("run: names a figure of the story that points to nothing", r.code === 1 && r.out.includes("country = FR"), r.out);
r = qs("embed", changed("embed.qs", () => {}), "customers", "orders", "payments", "--data", own);
r = qs("run", path.join(tmp, "embed.qs"));
test("embed: the model runs without the files", r.code === 0 && r.out.includes("Of 200 orders, **31** (15.5%)"), r.out);
rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `${bad} failed` : "All tests passed");
process.exitCode = bad ? 1 : 0;
