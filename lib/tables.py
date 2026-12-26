# Copyright (C) 2026 Quopt IT Services B.V.
# SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial
# Part of the Quopt Studio agent kit. Dual licensed, see LICENSING.md.
#
# Look at a person's own tables as Quopt Studio will read them: columns, types, empty values,
# possible keys, links between the tables, and what goes wrong when they are read or joined.
#   tables.py <file> [<file> ...]      prints JSON
import csv
import json
import pathlib
import re
import sys

import duckdb
import pandas as pd

HOME = pathlib.Path(__file__).resolve().parents[1] / ".studio"
MODULES = HOME / "app" / "python" / "modules"
sys.path[:0] = [str(HOME / "app" / "python"), str(MODULES)]

from qstudio import local_io, pipeline  # noqa: E402
from qstudio.registry import Registry  # noqa: E402

REG = Registry.from_dir(MODULES)
VERSION = {d["id"]: d["version"] for d in REG.catalog()}
MIN_LINK = 0.5  # a link is named when at least half of the different values are found in the other table
SOURCE = {".csv": "io.csv_source", ".txt": "io.csv_source", ".xlsx": "io.excel_source", ".parquet": "io.parquet_source",
          ".sav": "io.stat_file_source", ".zsav": "io.stat_file_source", ".dta": "io.stat_file_source"}
con = duckdb.connect()


def q(name):
    return '"' + name.replace('"', '""') + '"'


def one(sql):
    return con.execute(sql).fetchall()[0]


def csv_params(file):
    """The delimiter, and what the text of the file says that the numbers no longer do."""
    raw = file.read_bytes()[:4_000_000]
    try:
        # a character may be cut in two at the end of the part that is read
        text = raw.decode("utf-8-sig") if len(raw) < 4_000_000 else raw[: raw.rfind(b"\n")].decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ValueError("the file is not UTF-8. Save it again as UTF-8 (in Excel: CSV UTF-8), so that letters such as é are read well.")
    lines = text.splitlines()
    head = lines[0] if lines else ""
    delimiter = max([",", ";", "\t", "|"], key=head.count)
    rows = list(csv.reader(lines[:20_001], delimiter=delimiter))
    names, warn = rows[0], []
    for i, n in enumerate(names):
        vals = [r[i].strip() for r in rows[1:] if len(r) == len(names) and r[i].strip()]
        if not vals:
            continue
        if any(re.fullmatch(r"0\d+", v) for v in vals) and all(re.fullmatch(r"\d+", v) for v in vals):
            warn.append(f"'{n}' has codes with a zero in front, which are read as numbers: 0123 becomes 123. No action is needed when you only join on it and show a name. To show the code itself, build it again with data.compute, or use Excel with text cells.")
        if any("_" in v for v in vals) and all(re.fullmatch(r"\d+(_\d+)*", v) for v in vals):
            warn.append(f"'{n}' has codes such as {next(v for v in vals if '_' in v)}, which are read as numbers without the _. Use a column with the names instead, or put a letter in front in the file.")
        if any("," in v for v in vals) and all(re.fullmatch(r"-?[\d.]*\d(,\d+)?", v) for v in vals):
            warn.append(f"'{n}' has a decimal comma, so it is read as text. Make it a number with data.cast (to: number, decimal: ','), or save the file with a decimal point.")
    return ({"delimiter": delimiter} if delimiter != "," else {}), warn


def read(file, table):
    module = SOURCE.get(file.suffix.lower())
    if not module:
        raise ValueError(f"{file.suffix or 'a file without an extension'} is not read by Quopt Studio. Use CSV, Excel (.xlsx), Parquet, SPSS (.sav) or Stata (.dta).")
    params, warn = csv_params(file) if module == "io.csv_source" else ({}, [])
    if module == "io.parquet_source":
        con.execute(f"CREATE TABLE {table} AS SELECT * FROM read_parquet('{str(file).replace(chr(39), chr(39) * 2)}')")
    else:
        mod = REG.get(module, VERSION[module])
        ctx = pipeline.Context(lambda p: local_io.LocalFile(p, file.parent), None, local_path=lambda p: str(file))
        full = mod.params_with_defaults({"path": file.name, **params})
        schema, batches = mod.impl.scan(full, ctx)[:2]
        if module == "io.excel_source":  # a title above the table: look for the first row that names every column
            unnamed = lambda sc: sum(bool(re.fullmatch(r"column_\d+", n)) for n in sc.names)  # noqa: E731
            for row in range(2, 12) if unnamed(schema) else ():
                try:
                    other = mod.impl.scan({**full, "header_row": row}, ctx)[:2]
                except Exception:  # noqa: BLE001 (past the end of the sheet)
                    break
                if not unnamed(other[0]):
                    (schema, batches), params = other, {**params, "header_row": row}
                    warn.append(f"the names of the columns are in row {row}; the source step below has that setting. Check that the rows above it hold no data, and that the last rows are no totals or notes.")
                    break
        parts = [pd.DataFrame({n: b[n] for n in schema.names}) for b in batches]
        df = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=schema.names)  # noqa: F841 (read by DuckDB)
        for f in schema.fields:
            if f.type != "number":
                df[f.name] = df[f.name].astype("string")
        con.register("df", df)
        con.execute(f"CREATE TABLE {table} AS SELECT * FROM df")
        con.unregister("df")
    return {"module": module, "version": VERSION[module], "params": params}, warn


DATES = r"^\d{1,2}([-/.])\d{1,2}[-/.]\d{4}$"


def written_dates(table, name, filled):
    """The pattern of dates such as 31-12-2025, their first and last day, and a warning; None for other text."""
    c = q(name)
    first, second, year = (f"regexp_extract({c}, '^(\\d+)[-/.](\\d+)[-/.](\\d{{4}})$', {i})::INT" for i in (1, 2, 3))
    if one(f"SELECT count(*) FROM {table} WHERE regexp_matches({c}, '{DATES}')")[0] < filled:
        return None
    hi1, hi2 = one(f"SELECT max({first}), max({second}) FROM {table} WHERE {c} IS NOT NULL")
    if hi1 > 12 and hi2 > 12:
        return None
    sep = re.search(r"[-/.]", one(f"SELECT min({c}) FROM {table}")[0])[0]
    us = hi2 > 12
    day, month = (second, first) if us else (first, second)
    lo, hi = one(f"SELECT min(d), max(d) FROM (SELECT printf('%04d-%02d-%02d', {year}, {month}, {day}) d FROM {table} WHERE {c} IS NOT NULL)")
    fmt = sep.join(["%m", "%d", "%Y"] if us else ["%d", "%m", "%Y"])
    doubt = " No day is above 12, so check whether the day or the month comes first." if hi1 <= 12 and hi2 <= 12 else ""
    return lo, hi, f"'{name}' has dates written as {fmt.replace('%d', 'dd').replace('%m', 'mm').replace('%Y', 'yyyy')}, which sort and filter wrongly as text. Use data.cast with to: \"date\" and date_format: \"{fmt}\".{doubt}"


def profile(table, rows, warn):
    out = []
    for name, kind, *_ in con.execute(f"DESCRIBE {table}").fetchall():
        c = q(name)
        filled, distinct, lo, hi = one(f"SELECT count({c}), count(DISTINCT {c}), min({c})::VARCHAR, max({c})::VARCHAR FROM {table}")
        text = kind == "VARCHAR"
        col = {"name": name, "type": "text" if text else "number" if re.match(r"DOUBLE|FLOAT|DEC|.*INT", kind) else kind.lower(), "empty": rows - filled, "different": distinct}
        if text and filled:
            if one(f"SELECT count(*) FROM {table} WHERE {c} IS NOT NULL AND NOT regexp_matches({c}, '^\\d{{4}}-\\d{{2}}(-\\d{{2}})?([ T].*)?$')")[0] == 0:
                col["type"] = "text (date)"
            elif found := written_dates(table, name, filled):
                col["type"], (lo, hi, w) = "text (date)", found
                warn.append(w)
            elif one(f"SELECT count(*) FROM {table} WHERE regexp_matches({c}, '^-?[\\d.]*\\d,\\d+$')")[0] and one(f"SELECT count(*) FROM {table} WHERE {c} IS NOT NULL AND NOT regexp_matches({c}, '^-?[\\d.]*\\d(,\\d+)?$')")[0] == 0:
                col["type"] = "text (number)"
                lo, hi = (str(v) for v in one(f"SELECT min(n), max(n) FROM (SELECT replace(replace({c}, '.', ''), ',', '.')::DOUBLE n FROM {table} WHERE {c} IS NOT NULL)"))
        if col["type"] != "text" and filled:
            col["from"], col["to"] = lo.removesuffix(".0"), hi.removesuffix(".0")
        if distinct and distinct <= 12:
            col["values"] = [r[0].removesuffix(".0") for r in con.execute(f"SELECT {c}::VARCHAR FROM {table} WHERE {c} IS NOT NULL GROUP BY 1 ORDER BY count(*) DESC, 1").fetchall()]
        elif text and filled:
            col["examples"] = [r[0][:60] for r in con.execute(f"SELECT DISTINCT {c} FROM {table} WHERE {c} IS NOT NULL ORDER BY 1 LIMIT 3").fetchall()]
        col["unique"] = bool(rows) and distinct == rows
        out.append(col)
    return out


KEYLIKE = re.compile(r"(^|[_ ])(id|nr|no|code|key|number|nummer|sku|ean)$|[a-z](Id|ID|Nr|Code|Key)$", re.I)


def words(s):
    return {w for w in re.split(r"[^a-z0-9]+", re.sub(r"([a-z])([A-Z])", r"\1 \2", s).lower()) if w}


def links(tables):
    """Columns whose values are found in a unique column of another table."""
    found = []
    for a in tables:
        for b in tables:
            if a is b:
                continue
            for key in (c for c in b["columns"] if c["unique"]):
                for col in a["columns"]:
                    if col["type"] != key["type"] or not col["different"]:
                        continue
                    same = col["name"].lower() == key["name"].lower()
                    alike = same or bool((words(col["name"]) - {"id", "nr", "code", "no", "key"}) & (words(key["name"]) | words(b["name"]) | {w.rstrip("s") for w in words(b["name"])}))
                    if key["type"] == "number" and not (same or alike and KEYLIKE.search(key["name"])):
                        continue  # small whole numbers are found everywhere
                    ca, cb = q(col["name"]), q(key["name"])
                    if key["type"] == "number" and one(f"SELECT count(*) FROM {b['t']} WHERE {cb} <> floor({cb})")[0]:
                        continue  # an amount is no key
                    hit = one(f"SELECT count(*) FROM (SELECT DISTINCT {ca} v FROM {a['t']} WHERE {ca} IS NOT NULL) x WHERE v IN (SELECT {cb} FROM {b['t']})")[0]
                    if hit / col["different"] < MIN_LINK:
                        continue
                    if col["unique"] and key["unique"] and (b["name"], a["name"]) in [(f["from"][0], f["to"][0]) for f in found if f["from"][1] == key["name"]]:
                        continue  # one to one: named once
                    lost = one(f"SELECT count(*) FROM {a['t']} WHERE {ca} IS NOT NULL AND {ca} NOT IN (SELECT {cb} FROM {b['t']} WHERE {cb} IS NOT NULL)")[0]
                    unused = one(f"SELECT count(*) FROM {b['t']} WHERE {cb} NOT IN (SELECT {ca} FROM {a['t']} WHERE {ca} IS NOT NULL)")[0]
                    found.append({"from": [a["name"], col["name"]], "to": [b["name"], key["name"]], "kind": "one to one" if col["unique"] else "many to one", "same_name": same,
                                  "found": round(hit / col["different"], 4), "rows_without_match": lost, "rows_empty": col["empty"], "never_used": unused})
    return sorted(found, key=lambda f: (not f["same_name"], -f["found"]))


def data_name(stem, taken):
    n = re.sub(r"[^A-Za-z0-9_]+", "_", stem).strip("_").lower() or "data"
    n = f"_{n}" if n[0].isdigit() else n
    while n in taken:
        n += "_2"
    return n


def main():
    tables, errors = [], []
    for i, arg in enumerate(sys.argv[1:]):
        file = pathlib.Path(arg).resolve()
        try:
            step, warn = read(file, f"t{i}")
        except Exception as e:  # noqa: BLE001 (the message goes to the person)
            errors.append(f"{file.name}: {e}")
            continue
        rows = one(f"SELECT count(*) FROM t{i}")[0]
        cols = profile(f"t{i}", rows, warn)
        double = rows - one(f"SELECT count(*) FROM (SELECT DISTINCT * FROM t{i})")[0]
        if double:
            warn.append(f"{double} rows are an exact copy of another row")
        for c in cols:
            if not c["unique"] and KEYLIKE.search(c["name"]) and rows and c["different"] >= 0.98 * (rows - c["empty"]) and c["different"] > 20:
                warn.append(f"'{c['name']}' looks like a key but has {rows - c['empty'] - c['different']} repeated and {c['empty']} empty values")
        tables.append({"t": f"t{i}", "name": data_name(file.stem, [t["name"] for t in tables]), "file": file.name, "rows": rows,
                       "keys": [c["name"] for c in cols if c["unique"] and c["type"] != "number" or c["unique"] and KEYLIKE.search(c["name"])],
                       "columns": cols, "warnings": warn, "step": step})
    out = {"tables": tables, "links": links(tables), "errors": errors}
    for t in tables:  # a number is a key when it is called one, or when another table points to it
        t["keys"] += [f["to"][1] for f in out["links"] if f["to"][0] == t["name"] and f["to"][1] not in t["keys"]]
        del t["t"]
    print(json.dumps(out, ensure_ascii=False))


main()
