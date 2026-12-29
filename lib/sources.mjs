// Copyright (C) 2026 Quopt IT Services B.V.
// SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial
// Part of the Quopt Studio agent kit. Dual licensed, see LICENSING.md.
//
// Public sources: find a table, see its codes, make a data entry, and fetch the figures.
// The addresses and the conversion to CSV come from the app itself.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { app, APP, HOME, Problem } from "./studio.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(url, init = {}, tries = [1500, 5000]) {
  const clean = String(url).split("#")[0];
  init = { ...init, headers: { "Accept-Language": "en", ...(init.headers ?? {}) } }; // the OECD answers HTTP 500 to the "*" that Node sends by itself
  for (let i = 0; ; i++) {
    let r, why;
    try { r = await fetch(clean, init); } catch (e) { why = e.cause?.code ?? e.cause?.message ?? e.message; }
    if (r?.ok) return r;
    const again = !r || r.status === 429 || r.status >= 500;
    if (!again || i >= tries.length) throw new Problem(`${new URL(clean).hostname} ${r ? `answered HTTP ${r.status}` : `gave no answer (${why})`}: ${clean.slice(0, 200)}`);
    await wait(tries[i]);
  }
}
const json = async (url, init = {}) => (await ask(url, { ...init, headers: { Accept: "application/json", ...(init.headers ?? {}) } })).json();
const text = async (url, init) => (await ask(url, init)).text();
const index = () => JSON.parse(fs.readFileSync(path.join(APP, "data", "source_index.json"), "utf8"));
const io = { json, text, index: async () => index().items ?? [] };

async function kindOf(provider) {
  const P = String(provider ?? "").toUpperCase();
  const [sdmx, js, open] = await Promise.all([app("workspace/sdmx.js"), app("workspace/jsonstat.js"), app("workspace/open-data.js")]);
  if (P === "CBS" || P === "WB" || P === "OWID") return [P.toLowerCase(), P];
  if (sdmx.PROFILES[P]) return ["sdmx", P];
  if (js.JSONSTAT_OFFICES[P]) return ["jsonstat", P];
  if (open.hasOpenSource(P)) return ["opendata", P];
  const { PARKED_SOURCES, parkedText } = await app("workspace/data-sources.js"), parked = PARKED_SOURCES.find((s) => s.code === P);
  if (parked) throw new Problem(parkedText(parked.name));
  throw new Problem(`Unknown provider '${provider}'. Known: ${(await providers()).map((x) => x.id).join(", ")}`);
}

export async function providers() {
  const [sdmx, js, open] = await Promise.all([app("workspace/sdmx.js"), app("workspace/jsonstat.js"), app("workspace/open-data.js")]);
  return [{ id: "CBS", name: "Statistics Netherlands" }, { id: "WB", name: "World Bank" }, { id: "OWID", name: "Our World in Data" },
    ...[sdmx.PROFILES, js.JSONSTAT_OFFICES, open.OPEN_SOURCES].flatMap((o) => Object.entries(o).map(([id, p]) => ({ id, name: p.name })))];
}

// Tables for words. Without a provider: the index in the app, no network. With one: that provider's own search where it has one.
export async function find(words, provider) {
  if (provider) {
    const [kind, P] = await kindOf(provider);
    const rows = (list) => list.map((x) => ({ provider: P, id: x.id, title: x.label ?? x.title, from: x.firstPeriod, to: x.lastPeriod }));
    if (kind === "jsonstat") return rows(await (await app("workspace/jsonstat.js")).search(P, words, json));
    if (kind === "cbs") { // the index in the app, then every other table of CBS with these words in its title
      const list = await local(words, [P]), c = await app("workspace/cbs.js"), live = (await json(`${c.searchUrl(words)}&$top=60`)).value ?? [];
      return [...list, ...live.filter((x) => !list.some((y) => y.id === x.Identifier)).map((x) => ({ provider: P, id: x.Identifier, title: x.Title }))];
    }
    if (kind === "opendata") return rows(await (await app("workspace/open-data.js")).search(P, words, io));
    return local(words, [P]);
  }
  return local(words);
}
export const PER_PROVIDER = 8; // without --provider
async function local(words, only = null) {
  const { discover } = await app("workspace/discover.js");
  return discover(index(), words, { providers: only, perProvider: only ? 40 : PER_PROVIDER, limit: 40 }).candidates;
}

// The variables of a table and their codes: {title, licence, vars: [{id, title, codes: [{id, title, unit?}]}]}.
export async function codes(provider, table) {
  const [kind, P] = await kindOf(provider);
  if (kind === "cbs") {
    const c = await app("workspace/cbs.js"), all = async (u) => { const out = []; for (let n = u; n;) { const r = await json(n); out.push(...(r.value ?? [])); n = r["@odata.nextLink"]; } return out; };
    const dims = await all(c.dimensionsUrl(table)), info = await json(`${c.CBS_BASE}/${table}/Properties`).catch(() => ({}));
    const vars = [];
    for (const d of [{ Identifier: "Measure", Title: "What is measured" }, ...dims]) vars.push({ id: d.Identifier, title: d.Title, codes: (await all(c.codesUrl(table, d.Identifier))).map((x) => ({ id: x.Identifier, title: x.Title, ...(x.Unit ? { unit: x.Unit } : {}), ...(x.Status && x.Status !== "Definitief" ? { status: x.Status } : {}), ...(d.Identifier === "Measure" && x.Description ? { about: tidy(x.Description) } : {}) })) });
    return { title: info.Title ?? table, about: tidy(info.Description), licence: "CC BY 4.0", vars };
  }
  if (kind === "jsonstat") { const j = await app("workspace/jsonstat.js"); return { licence: j.officeOf(P).licence, ...j.tableOf(P, await json(j.metadataUrl(P, table))) }; }
  if (kind === "opendata") return (await app("workspace/open-data.js")).table(P, table, io);
  if (kind === "sdmx") {
    const s = await app("workspace/sdmx.js");
    if (!s.hasCodes(P)) throw new Problem(`The codes of ${P} cannot be listed. Read them on the site of the institute and give the key yourself.`);
    const t = s.tableOf(await text(s.codesUrl({ provider: P, flow: table })));
    return { title: t.title, licence: s.profileOf(P).licence, vars: t.dims.map((d) => ({ id: d.id, title: d.name ?? d.id, codes: d.codes })) };
  }
  if (kind === "wb") {
    const w = await app("workspace/worldbank.js"), found = index().items.find((r) => r[0] === "WB" && r[1] === table);
    return { title: found?.[2] ?? table, licence: w.licenceOf(index(), table).licence, vars: [{ id: "countries", title: "Country or region", codes: w.countriesOf(await json(w.countriesUrl())).map((c) => ({ id: c.code, title: c.name }))  }] };
  }
  const o = await app("workspace/owid.js"), ref = o.chartOf(table) ?? { chart: table }, meta = o.metaOf(ref, await json(o.metadataUrl(ref)));
  const parts = await Promise.all((meta.indicators ?? []).slice(0, 12).map((i) => json(o.indicatorUrl(i))));
  return { title: meta.title ?? table, ...o.licenceOf([...parts, ...(meta.indicators.length > 12 ? [null] : [])]), vars: [{ id: "countries", title: "Country: ISO code (NLD) or the name on the chart", codes: [] }] };
}

const tidy = (t) => String(t ?? "").replace(/\s*\r?\n\s*/g, "\n").trim();

// The periods of CBS are codes: 2024JJ00 a year, 2024KW01 a quarter, 2024MM01 a month.
export const FREQ = { year: "JJ", quarter: "KW", month: "MM" };
const isPeriod = (id) => /^\d{4}[A-Z]{2}\d{2}$/.test(id);
export const periodsOf = (v) => (v.codes.length && v.codes.every((c) => isPeriod(c.id)) ? Object.entries(FREQ).map(([name, f]) => ({ name, codes: v.codes.filter((c) => c.id.slice(4, 6) === f) })).filter((x) => x.codes.length) : null);
async function cbsSpan(table, { start, end, freq }) {
  const v = (await codes("CBS", table)).vars.find((x) => periodsOf(x));
  if (!v) throw new Problem(`${table} has no variable with periods; leave out --start and --end.`);
  const all = periodsOf(v), f = freq ? all.find((x) => x.name === freq) : all[0];
  if (!f) throw new Problem(`${table} has no figures per ${freq}; it has: ${all.map((x) => x.name).join(", ")}.`);
  const list = f.codes.map((c) => c.id).filter((id) => (!start || id.slice(0, 4) >= String(start).slice(0, 4)) && (!end || id.slice(0, 4) <= String(end).slice(0, 4)));
  if (!list.length) throw new Problem(`${table} has no figures in that period; it has ${f.codes[0].id} to ${f.codes.at(-1).id}.`);
  if (list.length > 100) throw new Problem(`That is ${list.length} periods, too many to name in one address. Leave out --start and --end, and choose the periods with data.filter in the model.`);
  return { [v.id]: list };
}

// A data entry for the model file. filter: {variable: [codes]}; start and end are periods.
export async function entry(provider, table, filter = {}, { start, end, freq, title } = {}) {
  const [kind, P] = await kindOf(provider), extra = title ? { title } : {}, span = { ...(start ? { start } : {}), ...(end ? { end } : {}) };
  if ((start || end) && kind === "jsonstat") throw new Problem(`${P} takes periods as codes of its own period variable (see \`codes\`), not start and end.`);
  if (kind === "cbs") { const { Measure: measures, ...rest } = { ...filter, ...(start || end || freq ? await cbsSpan(table, { start, end, freq }) : {}) }; return (await app("workspace/cbs.js")).cbsEntry({ table, filter: rest, measures }, extra); }
  if (kind === "jsonstat") return (await app("workspace/jsonstat.js")).jsonstatEntry({ office: P, table, filter }, extra);
  if (kind === "opendata") {
    const o = await app("workspace/open-data.js"), t = await o.table(P, table, io);
    return o.openDataEntry({ source: P, table, filter: o.withDefaults(t, { ...filter, ...(start ? { start: [start] } : {}), ...(end ? { end: [end] } : {}) }) }, { title: title ?? t.title, licence: t.licence, attribution: t.attribution });
  }
  if (kind === "sdmx") {
    const s = await app("workspace/sdmx.js");
    let key = filter.key?.join("+"), keep;
    if (!key) { const dims = s.tableOf(await text(s.codesUrl({ provider: P, flow: table }))).dims.map((d) => d.id); key = s.buildKey(dims, filter); keep = s.keepOf(dims, key); }
    return s.sdmxEntry({ provider: P, flow: table, key, ...span, ...(keep?.length ? { keep } : {}) }, extra);
  }
  if (kind === "wb") {
    const w = await app("workspace/worldbank.js"), idx = index(), database = w.databaseIn(idx, table), lic = w.licenceOf(idx, table);
    if (lic.restricted) throw new Problem(`${table} has the licence “${lic.licence}”, which does not let everyone use it. Choose another indicator.`);
    return w.worldBankEntry({ indicator: table, ...(filter.countries ? { countries: filter.countries } : {}), ...span, ...(database ? { database } : {}) }, { licence: lic.licence, ...extra });
  }
  const o = await app("workspace/owid.js"), about = await codes("OWID", table);
  if (about.restricted) throw new Problem(`The chart '${table}' uses figures that not everyone may use (${about.licence}). Choose another source.`);
  return o.owidEntry({ ...(o.chartOf(table) ?? { chart: table }), ...(filter.countries ? { countries: filter.countries } : {}), ...span }, { title: title ?? about.title, licence: about.licence });
}

// The figures of an https source as the file the pipeline reads. Kept for six hours, as in the app.
const KEEP_MS = 6 * 3600 * 1000;
export async function fetchTo(url, file, { fresh = false } = {}) {
  const kept = path.join(HOME, "cache", crypto.createHash("sha256").update(url).digest("hex"));
  if (fresh || !fs.existsSync(kept) || Date.now() - fs.statSync(kept).mtimeMs > KEEP_MS) {
    const body = await read(url);
    fs.mkdirSync(path.dirname(kept), { recursive: true });
    fs.writeFileSync(`${kept}.part`, body); fs.renameSync(`${kept}.part`, kept);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(kept, file);
  return fs.statSync(file).size;
}
async function read(url) {
  const [cbs, js, wb, owid, open, pages, src] = await Promise.all(["cbs", "jsonstat", "worldbank", "owid", "open-data", "json-pages", "source-fetch"].map((f) => app(`workspace/${f}.js`)));
  if (cbs.isCbs(url)) return (await cbs.fetchCsv(url, json)).csv;
  if (js.isJsonStat(url)) return js.toCsv(await json(url)).csv;
  if (wb.isWorldBank(url)) return (await wb.fetchCsv(url, json)).csv;
  if (owid.isOwid(url)) return (await owid.fetchCsv(url, text, json)).csv;
  if (open.isOpenData(url)) return (await open.fetchCsv(url, io)).csv;
  if (pages.isPaged(url)) return (await pages.fetchPages(url, json)).json;
  const q = src.request(url);
  const get = () => ask(q.url, q.init); // Eurostat first prepares a larger answer; askSdmx waits for it
  const r = src.isSdmx(url) ? await src.askSdmx(get, { url: q.url }).catch((e) => { throw e instanceof Problem ? e : new Problem(e.message); }) : await get();
  return Buffer.from(await r.arrayBuffer());
}
