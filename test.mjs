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
r = qs("run", path.join(own, "because-of-channel.qs"));
test("because of X: runs, with the known answer in the story", r.code === 0 && r.out.includes("it would be **21.4%** and **9.5%**"), r.out);
r = qs("run", path.join(kit, "templates", "prices-and-incomes.qs"));
test("two public tables: runs, every figure of the story is there", r.code === 0 && /a house cost \*\*1\d\d\*\*/.test(r.out), r.out);
r = qs("preview", path.join(own, "orders-not-paid.qs"), "--out", path.join(tmp, "p.html"));
test("preview: draws the chart", r.code === 0 && readFileSync(path.join(tmp, "p.html"), "utf8").includes("<svg"), r.out);
writeFileSync(path.join(tmp, "odd.csv"), "nr;day;amount\n007;31-01-2025;1.234,50\n008;01-02-2025;12,00\n");
r = qs("tables", path.join(tmp, "odd.csv"));
test("tables: warns about dates, decimal commas and zeros in front", r.code === 0 && r.out.includes("%d-%m-%Y") && r.out.includes("decimal comma") && r.out.includes("zero in front") && r.out.includes("2025-01-31 .. 2025-02-01"), r.out);
writeFileSync(path.join(tmp, "codes.csv"), "code,amount\n1050010_2,5\n1050015,7\n");
r = qs("tables", "--json", path.join(tmp, "codes.csv"));
test("tables: codes with an underscore stay text", r.code === 0 && r.out.includes("1050010_2") && /"name":\s*"code",\s*"type":\s*"text"/.test(r.out), r.out);
r = qs("run", changed("dutch.qs", (m) => { m.notebook.story = [{ type: "text", text: "Van alle bestellingen in deze tabel is {{per_country.not_paid_pct | country = All | decimals 1 | unit %}} niet helemaal betaald. Dat is het deel van het totaal." }]; }), "--data", own);
test("a Dutch story has Dutch figures", r.code === 0 && r.out.includes("15,5%"), r.out);
r = qs("check", changed("parked.qs", (m) => { m.data.orders.source = "https://sdmx.ilo.org/rest/data/x#sdmx-csv"; }));
test("check: warns about a source that Quopt Studio does not use for now", r.out.includes("ILOSTAT gives no figures"), r.out);
r = qs("run", "--bogus");
test("an unknown option: the help text and exit code 2", r.code === 2 && r.out.includes("--bogus") && r.out.includes("node qs.mjs <command>"), r.out);
r = qs("tables", "--private", path.join(own, "customers.csv"));
const r2 = qs("run", "--private", path.join(own, "orders-not-paid.qs"));
test("--private: no values from the rows", r.code === 0 && r2.code === 0 && r.out.includes("customer_id") && !/C0\d\d/.test(r.out) && !/O0\d\d/.test(r2.out), r.out + r2.out);
r = qs("check", changed("setting.qs", (m) => { m.pipeline.steps.at(-1).params.colour = "red"; }));
test("check: names a setting that does not exist", r.code === 1 && r.out.includes("no setting 'colour'"), r.out);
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
