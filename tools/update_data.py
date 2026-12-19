#!/usr/bin/env python3
"""Rebuild the app's data/ folder from the progs workbook.

Usage:
    python tools/update_data.py path/to/JHarte-Progs.xlsm

Reads these sheets, finding each table by its header row:
    Irish Event Data    -> data/results/irl-<event>-<year>.json
    British Event Data  -> data/results/brit-<event>-<year>.json
    every sheet whose name starts "VIIIs" -> data/heads/<season>.json
    MasterData          -> data/bench.json
Then writes data/index.json listing every file, with today's date.

Rows whose head-race event is listed in tools/config.json "exclude_head_events"
(for example a club's private training pieces) are left out of the public data.
"""
import datetime, json, os, re, sys, collections

try:
    import openpyxl
except ImportError:
    sys.exit("openpyxl is needed: pip install openpyxl")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
CONFIG = json.load(open(os.path.join(ROOT, "tools", "config.json")))

EVENT_HEAD = ["Event", "Day", "Level", "Date", "Class", "Final", "Position", "Num", "Crew", "Club", "Lane", "Time", "Dist(m)"]
HEADS_HEAD = ["Date", "VIII", "Prog", "Level", "Event", "Distance", "Time"]
BENCH_HEAD = ["Class", "Event", "Year", "Club Country", "Time"]
TARGET_HEAD = ["Level", "Target Prog"]


def seconds(v):
    """A time cell as seconds: Excel time, day fraction, or text like 6:05.2 / 1:02:03."""
    if isinstance(v, datetime.time):
        return round(v.hour * 3600 + v.minute * 60 + v.second + v.microsecond / 1e6, 2)
    if isinstance(v, datetime.timedelta):
        return round(v.total_seconds(), 2)
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return round(v * 86400, 2) if v < 1 else round(float(v), 2)
    if isinstance(v, str):
        m = re.match(r"^\s*(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\s*$", v)
        if m:
            return round(int(m.group(1) or 0) * 3600 + int(m.group(2)) * 60 + float(m.group(3)), 2)
    return None


def iso(v):
    if isinstance(v, datetime.datetime):
        return v.date().isoformat()
    if isinstance(v, datetime.date):
        return v.isoformat()
    return None


def text(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v if isinstance(v, (int, float)) else str(v).strip()


def find_header(rows, names):
    for i, r in enumerate(rows[:400]):
        for j in range(len(r)):
            if all(j + k < len(r) and str(r[j + k] or "").strip() == n for k, n in enumerate(names)):
                return i, j
    return None


def sheet_rows(wb, name):
    return [list(r) for r in wb[name].iter_rows(values_only=True)] if name in wb.sheetnames else []


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")


def event_files(rows, src, out):
    h = find_header(rows, EVENT_HEAD)
    if not h:
        print(f"  ! no results table found for {src}")
        return
    i0, j = h
    groups = collections.OrderedDict()
    for r in rows[i0 + 1:]:
        c = lambda k: r[j + k] if j + k < len(r) else None
        date, t = iso(c(3)), seconds(c(11))
        if not c(0) or not date or t is None:
            continue
        ev, year = str(c(0)).strip(), int(date[:4])
        if ev == "Irish Championships" and year == 2026:
            date = "2026-07-12"
        g = groups.setdefault((ev, year), {"source": src, "event": ev, "year": year, "date": date, "rows": []})
        g["date"] = max(g["date"], date)
        pos, lane = c(6), c(10)
        g["rows"].append([text(c(1)), text(c(2)), text(c(4)), text(c(5)),
                          pos if isinstance(pos, (int, float)) else "", text(c(8)), text(c(9)),
                          lane if isinstance(lane, (int, float)) else "", t, c(12) or 2000,
                          c(14) if isinstance(c(14), (int, float)) else None,
                          c(15) if isinstance(c(15), (int, float)) else None,
                          text(c(16))])
    for (ev, year), g in groups.items():
        g["cols"] = ["day", "level", "class", "final", "pos", "crew", "club", "lane", "t", "dist",
                     "pctClass", "riProg", "catWin"]
        out[f"results/{src}-{slug(ev)}-{year}.json"] = g


def main(path):
    print(f"Reading {path} …")
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    out = {}
    validation = {
        "rowsAdded": 0,
        "rowsUpdated": 0,
        "duplicates": [],
        "missingRequired": [],
        "excludedPrivate": skipped if 'skipped' in locals() else 0,
    }
    event_files(sheet_rows(wb, "Irish Event Data"), "irl", out)
    event_files(sheet_rows(wb, "British Event Data"), "brit", out)

    skip = set(CONFIG.get("exclude_head_events", []))
    seasons, targets, skipped = collections.defaultdict(list), {}, 0
    tracked_seasons = set()
    crew_register = {}
    crew_season_files = set()
    for name in [n for n in wb.sheetnames if "VIII" in n and "Crews" in n]:
        rows = sheet_rows(wb, name)
        h = find_header(rows, ["Crew ID", "Club", "Crew", "Target Level", "Line-up", "From"])
        if not h:
            continue
        i0, j = h
        registered = []
        for r in rows[i0 + 1:]:
            c = lambda k: r[j + k] if j + k < len(r) else None
            crew_id, club, crew = c(0), c(1), c(2)
            if not crew_id:
                continue
            registered.append({
                "id": text(crew_id),
                "club": text(club),
                "crew": text(crew),
                "targetLevel": text(c(3)),
                "lineup": c(4) if isinstance(c(4), (int, float)) else "",
                "from": iso(c(5)),
                "races": c(16) if isinstance(c(16), (int, float)) else 0,
                "latestProg": c(17) if isinstance(c(17), (int, float)) else None,
                "bestProg": c(18) if isinstance(c(18), (int, float)) else None,
                "latestVsTarget": c(19) if isinstance(c(19), (int, float)) else None,
                "notes": text(c(15)),
            })
            crew_register[text(crew_id)] = text(crew) or text(club)
        m = re.search(r"(\d{2})-(\d{2})", name)
        if m:
            season = f"20{m.group(1)}-{m.group(2)}"
            out[f"crews/{season}.json"] = {
                "season": season,
                "cols": ["id", "club", "crew", "targetLevel", "lineup", "from", "races",
                         "latestProg", "bestProg", "latestVsTarget", "notes"],
                "rows": [[x[k] for k in ["id", "club", "crew", "targetLevel", "lineup", "from", "races",
                                         "latestProg", "bestProg", "latestVsTarget", "notes"]]
                         for x in registered],
            }
            crew_season_files.add(season)

    for name in [n for n in wb.sheetnames if n.startswith("VIIIs")]:
        rows = sheet_rows(wb, name)
        h = find_header(rows, ["Date", "Event", "Crew ID", "Entered Level", "Result Name",
                               "Manual Dist", "Manual Time", "Dist", "Time", "Prog"])
        if h:
            i0, j = h
            tracker_season = None
            sm = re.search(r"(\d{2})-(\d{2})", name)
            if sm:
                tracker_season = f"20{sm.group(1)}-{sm.group(2)}"
            tracker_rows = []
            for r in rows[i0 + 1:]:
                c = lambda k: r[j + k] if j + k < len(r) else None
                d, ev = iso(c(0)), c(1)
                if not d or not ev:
                    continue
                dist, elapsed = c(7), seconds(c(8))
                if not dist or elapsed is None:
                    continue
                crew_id = text(c(2))
                crew_name = crew_register.get(crew_id) or text(c(4)) or text(c(2))
                level = re.sub(r"\s+\d+$", "", text(c(3)))
                prog = c(9) if isinstance(c(9), (int, float)) else None
                target_level = text(c(10))
                target_prog = c(11) if isinstance(c(11), (int, float)) else None
                vs_target = c(12) if isinstance(c(12), (int, float)) else None
                lineup = c(13) if isinstance(c(13), (int, float)) else ""
                tracker_rows.append([d, crew_name, level, text(ev), dist, elapsed,
                                     crew_id, target_level, target_prog, vs_target, lineup,
                                     text(c(14))])
            if tracker_season and tracker_rows:
                tracker_rows.sort(key=lambda r: r[0])
                out[f"heads/{tracker_season}.json"] = {
                    "season": tracker_season,
                    "cols": ["date", "crew", "level", "event", "dist", "t", "crewId",
                             "targetLevel", "targetProg", "vsTarget", "lineup", "notes"],
                    "rows": tracker_rows,
                }
                seasons[tracker_season] = tracker_rows
                tracked_seasons.add(tracker_season)

    for name in [n for n in wb.sheetnames if n.startswith("VIIIs")]:
        rows = sheet_rows(wb, name)
        h = find_header(rows, HEADS_HEAD)
        if h:
            i0, j = h
            for r in rows[i0 + 1:]:
                c = lambda k: r[j + k] if j + k < len(r) else None
                d, t, ev, dist = c(0), seconds(c(6)), c(4), c(5)
                if not iso(d) or t is None or not ev or not dist:
                    continue
                if str(ev).strip() in skip:
                    skipped += 1
                    continue
                y = d.year if d.month >= 8 else d.year - 1
                seasons[f"{y}-{str(y + 1)[2:]}"].append([iso(d), text(c(1)), text(c(3)), text(ev), dist, t])
        th = find_header(rows, TARGET_HEAD)
        if th:
            for r in rows[th[0] + 1:]:
                lvl, val = r[th[1]], r[th[1] + 1] if th[1] + 1 < len(r) else None
                if not lvl or not isinstance(val, (int, float)):
                    break
                targets[str(lvl).strip()] = round(val, 4)
    for s, rows in seasons.items():
        if s in tracked_seasons:
            continue
        rows.sort(key=lambda r: r[0])
        out[f"heads/{s}.json"] = {"season": s, "cols": ["date", "crew", "level", "event", "dist", "t"], "rows": rows}

    prog_rows = sheet_rows(wb, "Progs")
    prog_h = find_header(prog_rows, ["Date", "Dataset", "Class", "British Event", "British Level",
                                     "Irish Event", "Irish Level", "Location", "Shell"])
    if prog_h:
        i0, j = prog_h
        exported = []
        for r in prog_rows[i0 + 1:]:
            c = lambda k: r[j + k] if j + k < len(r) else None
            d = iso(c(0))
            if not d or d.startswith("1900-"):
                continue
            elapsed = seconds(c(15))
            split = seconds(c(17))
            prog = c(18) if isinstance(c(18), (int, float)) else None
            race_rate = c(19) if isinstance(c(19), (int, float)) else None
            rate_adj_prog = c(20) if isinstance(c(20), (int, float)) else None
            speed = c(35) if isinstance(c(35), (int, float)) else None
            dps = c(36) if isinstance(c(36), (int, float)) else None
            dist = c(12) if isinstance(c(12), (int, float)) else None
            exported.append([d, text(c(1)), text(c(2)), text(c(7)), text(c(8)), text(c(9)),
                             c(11) if isinstance(c(11), (int, float)) else None, dist,
                             elapsed, split, prog, race_rate, rate_adj_prog, speed, dps])
        exported.sort(key=lambda r: r[0])
        out["progs.json"] = {
            "cols": ["date", "dataset", "class", "location", "shell", "comment", "rate",
                     "distance", "elapsed", "split", "prog", "raceRate", "rateAdjProg", "speed", "dps"],
            "rows": exported,
        }

    m = sheet_rows(wb, "MasterData")
    h = find_header(m, BENCH_HEAD)
    if h:
        i0, j = h
        bench = []
        race_rates = {}
        rate_h = find_header(m, ["Class", "Race Rate"])
        if rate_h:
            ri, cj = rate_h
            for r in m[ri + 1:]:
                cls = r[cj] if cj < len(r) else None
                rate = r[cj + 1] if cj + 1 < len(r) else None
                if cls and isinstance(rate, (int, float)):
                    race_rates[text(cls)] = round(float(rate), 4)
        for r in m[i0 + 1:]:
            c = lambda k: r[j + k] if j + k < len(r) else None
            t = seconds(c(4))
            if c(0) and c(1) and t:
                split = seconds(r[j + 5]) if j + 5 < len(r) else None
                dist = r[j + 6] if j + 6 < len(r) else None
                cls = text(c(0))
                bench.append([cls, text(c(1)), text(c(2)), text(c(3)), t, split,
                              dist if isinstance(dist, (int, float)) else None,
                              race_rates.get(cls)])
        out["bench.json"] = {"cols": ["class", "type", "note", "who", "t", "split", "distance", "raceRate"], "rows": bench,
                             "headTargets": targets or CONFIG.get("head_targets", {}),
                             "headClass": CONFIG.get("head_class", "BM8+")}
    else:
        print("  ! no MasterData benchmark table found")

    if len([k for k in out if k.startswith("results/")]) == 0:
        sys.exit("No results tables found: is this the right workbook?")

    validation["rowsAdded"] = sum(len(v["rows"]) for k, v in out.items()
                                  if k.startswith("results/") or k.startswith("heads/") or k == "progs.json")
    validation["duplicates"] = []
    seen = set()
    for rel, doc in out.items():
        for row in doc.get("rows", []):
            key = (rel, json.dumps(row, sort_keys=True, default=str))
            if key in seen:
                validation["duplicates"].append(rel)
            seen.add(key)
    validation["duplicates"] = sorted(set(validation["duplicates"]))
    validation["missingRequired"] = []
    for rel, doc in out.items():
        if rel.startswith("results/"):
            for row in doc.get("rows", []):
                if not row[0] or not row[1] or not row[2] or not row[8]:
                    validation["missingRequired"].append(rel)
    validation["missingRequired"] = sorted(set(validation["missingRequired"]))
    validation["excludedPrivate"] = skipped
    out["import.json"] = {
        "workbook": os.path.basename(path),
        "updated": datetime.date.today().isoformat(),
        "status": "ok" if not validation["duplicates"] and not validation["missingRequired"] else "review",
        **validation,
    }

    # replace the old data folder contents
    for sub in ("results", "heads", "crews"):
        d = os.path.join(DATA, sub)
        os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):
            if f.endswith(".json"):
                os.remove(os.path.join(d, f))
    for rel, doc in out.items():
        path = os.path.join(DATA, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        doc.setdefault("schema", 1)
        with open(path, "w") as f:
            json.dump(doc, f, separators=(",", ":"), ensure_ascii=False)
    result_index = []
    for rel in sorted(k for k in out if k.startswith("results/")):
        doc = out[rel]
        result_index.append({"file": rel, "event": doc["event"], "year": doc["year"],
                             "date": doc["date"], "rows": len(doc["rows"])})
    index = {"schema": 1, "updated": datetime.date.today().isoformat(), "files": sorted(out),
             "resultIndex": result_index}
    with open(os.path.join(DATA, "index.json"), "w") as f:
        json.dump(index, f, indent=1)

    n_res = sum(len(v["rows"]) for k, v in out.items() if k.startswith("results/"))
    n_heads = sum(len(v["rows"]) for k, v in out.items() if k.startswith("heads/"))
    print(f"Wrote {len(out)} files: {n_res} race results, {n_heads} head results"
          + (f" ({skipped} rows from excluded events left out)" if skipped else ""))
    print("Next: git add data && git commit -m 'Update data' && git push")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
