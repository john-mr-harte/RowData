#!/usr/bin/env python3
"""Rebuild the app's data/ folder from the progs workbook.

Usage:
    python tools/update_data.py path/to/JHarte-Progs.xlsm

Each table is found by its header row and read by column name, so columns can
move or be added without breaking the import:

    Irish Event Data    -> data/results/irl-<event>-<year>.json
    British Event Data  -> data/results/brit-<event>-<year>.json
    VIII Races          -> data/heads/<season>.json
    VIII Seats          -> data/lineups.json
    Rower Points        -> data/points.json (with the points limits from MasterData)
    Progs               -> data/progs.json
    MasterData          -> data/bench.json (with target progs from Irish Event Data)

It also writes data/index.json (the list of files) and data/import.json (the
validation report). Nothing in data/ is touched unless every table was read.

tools/config.json: "exclude_head_events" are left out of the VIII races, and
"two_day_events" are regattas where each day is a separate competition.
"""
import collections
import datetime
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CONFIG = json.loads((ROOT / "tools" / "config.json").read_text(encoding="utf-8"))
SCHEMA = 2
REFERENCE_FILES = {"bench.json", "points.json", "lineups.json"}  # not counted as results

RESULT_HEADERS = ["Event", "Day", "Level", "Date", "Class", "Final", "Position", "Num", "Crew", "Club",
                  "Lane", "Time", "Dist(m)", "% Class", "RI Prog", "Cat Win"]
HEAD_HEADERS = ["Season", "Date", "Event", "VIII", "Your Level", "Entered As", "Distance", "Time", "Prog"]
SESSION_HEADERS = ["Date", "Dataset", "Class", "British Event", "British Level", "Irish Event", "Irish Level",
                   "Location", "Shell", "Comment", "Names (strk -> bow - cox)"]
BENCH_HEADERS = ["Class", "Event", "Year", "Club Country", "Time", "Split", "Distance"]
RATE_HEADERS = ["Class", "Race Rate"]
SEAT_HEADERS = ["Entry ID", "Date", "Event", "VIII", "Seat", "Rower", "Rower ID", "Rower Club", "Sweep Pts"]
POINTS_HEADERS = ["Season", "Points Date", "Club", "Name", "Gender", "Type", "Scull Pts", "Scull Grade",
                  "Scull Novice", "Sweep Pts", "Sweep Grade", "Sweep Novice", "Rower ID"]
LIMIT_HEADERS = ["Level", "8+", "4+", "2x/-", "1x"]
TARGET_HEADERS = ["Class", "Senior", "Inter", "Club", "Novice"]
TARGET_LEVELS = ["Senior", "Inter", "Club"]


class ImportFailed(Exception):
    """The workbook does not have the layout this script expects."""


# ---------- cell values ----------

def seconds(value):
    """A time cell as seconds: Excel time, day fraction, or text like 6:05.2 / 1:02:03."""
    if isinstance(value, datetime.time):
        return round(value.hour * 3600 + value.minute * 60 + value.second + value.microsecond / 1e6, 2)
    if isinstance(value, datetime.timedelta):
        return round(value.total_seconds(), 2)
    if number(value) is not None:
        return round(value * 86400, 2) if value < 1 else round(float(value), 2)
    if isinstance(value, str):
        match = re.fullmatch(r"\s*(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\s*", value)
        if match:
            hours, minutes, secs = match.groups()
            return round(int(hours or 0) * 3600 + int(minutes) * 60 + float(secs), 2)
    return None


def iso(value):
    """A date cell as YYYY-MM-DD, or None."""
    if isinstance(value, datetime.datetime):
        return value.date().isoformat()
    if isinstance(value, datetime.date):
        return value.isoformat()
    return None


def number(value, default=None):
    """The value if it is a number, otherwise the default."""
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else default


def text(value):
    """Trimmed text. Numbers stay numbers, with 1.0 written as 1."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value if isinstance(value, (int, float)) else str(value).strip()


def slug(value):
    return re.sub(r"[^a-z0-9]+", "-", str(value).lower()).strip("-")


# ---------- tables ----------

def read_table(rows, headers, sheet):
    """Return each row below the header as a dict keyed by column name.

    `headers` are the adjacent column names that identify the table. Columns to
    their right, up to the first blank header, are included as well.
    """
    for top, row in enumerate(rows):
        names = [str(cell).strip() if cell is not None else "" for cell in row]
        for left in range(len(names) - len(headers) + 1):
            if names[left:left + len(headers)] == headers:
                width = next((i for i, name in enumerate(names[left:]) if not name), len(names) - left)
                columns = names[left:left + width]
                return [dict(zip(columns, body[left:left + width])) for body in rows[top + 1:]]
    raise ImportFailed(f"{sheet}: no table with the columns {', '.join(headers)}")


def season_name(code):
    """The workbook's 25-26 as 2025-26."""
    if not re.fullmatch(r"\d{2}-\d{2}", str(code)):
        raise ImportFailed(f"VIII Races: unexpected season {code!r}")
    return f"20{code}"


# ---------- exports ----------

def export_results(rows, source, sheet, two_day_events=()):
    groups = {}
    for row in read_table(rows, RESULT_HEADERS, sheet):
        date, time = iso(row["Date"]), seconds(row["Time"])
        # Some races are published with placings but no times; those still count.
        if not row["Event"] or not date or (time is None and number(row["Position"]) is None):
            continue
        event, year = str(row["Event"]).strip(), int(date[:4])
        doc = groups.setdefault((event, year), {
            "source": source, "event": event, "year": year, "date": date,
            "perDay": event in two_day_events,
            "cols": ["day", "level", "class", "final", "pos", "crew", "club", "lane", "t", "dist",
                     "pctClass", "riProg", "catWin"],
            "rows": [],
        })
        doc["date"] = max(doc["date"], date)
        doc["rows"].append([
            text(row["Day"]), text(row["Level"]), text(row["Class"]), text(row["Final"]),
            number(row["Position"], ""), text(row["Crew"]), text(row["Club"]), number(row["Lane"], ""),
            time, row["Dist(m)"] or 2000, number(row["% Class"]), number(row["RI Prog"]), text(row["Cat Win"]),
        ])
    return {f"results/{source}-{slug(event)}-{year}.json": doc for (event, year), doc in groups.items()}


def export_heads(rows, excluded_events):
    """Returns the season files and how many rows were left out as excluded events."""
    seasons = collections.defaultdict(list)
    excluded = 0
    for row in read_table(rows, HEAD_HEADERS, "VIII Races"):
        date, event, time = iso(row["Date"]), text(row["Event"]), seconds(row["Time"])
        if not date or not event or not row["VIII"] or not row["Distance"] or time is None:
            continue
        if event in excluded_events:
            excluded += 1
            continue
        seasons[season_name(row["Season"])].append(
            [date, text(row["VIII"]), text(row["Your Level"]), event, row["Distance"], time])
    files = {
        f"heads/{season}.json": {
            "season": season,
            "cols": ["date", "crew", "level", "event", "dist", "t"],
            "rows": sorted(race_rows, key=lambda race: race[0]),
        } for season, race_rows in seasons.items()
    }
    return files, excluded


def export_lineups(rows):
    """One row per crew per race, with its seats as [seat, rower, club, sweep points]."""
    crews = {}
    for row in read_table(rows, SEAT_HEADERS, "VIII Seats"):
        if not row["Entry ID"]:
            continue
        season, _, _, level = row["Entry ID"].split("|")
        crew = crews.setdefault(row["Entry ID"], [
            season_name(season), iso(row["Date"]), text(row["Event"]), text(row["VIII"]), level, []])
        crew[-1].append([text(row["Seat"]), text(row["Rower"]), text(row["Rower Club"]), number(row["Sweep Pts"])])
    return {
        "cols": ["season", "date", "event", "crew", "level", "seats"],
        "rows": sorted(crews.values(), key=lambda crew: crew[1]),
    }


def export_points(rows, master_rows):
    """One row per rower, with [scull, sweep] points for each points list."""
    dates, rowers = {}, {}
    for row in read_table(rows, POINTS_HEADERS, "Rower Points"):
        if not row["Season"] or not row["Name"]:
            continue
        season = season_name(row["Season"])
        dates[season] = iso(row["Points Date"])
        rower = rowers.setdefault(row["Rower ID"], [row["Rower ID"], text(row["Name"]), text(row["Gender"]), [], {}])
        if text(row["Club"]) not in rower[3]:  # some rowers are registered with two clubs
            rower[3].append(text(row["Club"]))
        rower[4][season] = [number(row["Scull Pts"], 0), number(row["Sweep Pts"], 0)]
    limits = {row["Level"]: {boat: number(row[boat]) for boat in LIMIT_HEADERS[1:]}
              for row in read_table(master_rows, LIMIT_HEADERS, "MasterData") if row["Level"] in TARGET_LEVELS}
    return {
        "cols": ["id", "name", "gender", "clubs", "points"],
        "rows": sorted(rowers.values(), key=lambda rower: rower[1]),
        "dates": dates,
        "limits": limits,
    }


def export_sessions(rows):
    sessions = []
    for row in read_table(rows, SESSION_HEADERS, "Progs"):
        date = iso(row["Date"])
        if not date or date.startswith("1900-"):  # Excel's zero date: an empty row
            continue
        sessions.append([
            date, text(row["Dataset"]), text(row["Class"]), text(row["Location"]), text(row["Shell"]),
            text(row["Comment"]), number(row["Rate"]), number(row["Distance"]),
            seconds(row["Elapsed Time"]), seconds(row["Split"]), number(row["Prog"]), number(row["Race Rate"]),
            number(row["Rate Adj Prog"]), number(row["Race Speed"]), number(row["DPS(m)"]),
            text(row["Names (strk -> bow - cox)"]),
        ])
    return {
        "cols": ["date", "dataset", "class", "location", "shell", "comment", "rate", "distance", "elapsed",
                 "split", "prog", "raceRate", "rateAdjProg", "speed", "dps", "names"],
        "rows": sorted(sessions, key=lambda session: session[0]),
    }


def export_bench(master_rows, irish_rows, head_class):
    race_rates = {text(row["Class"]): round(float(row["Race Rate"]), 4)
                  for row in read_table(master_rows, RATE_HEADERS, "MasterData")
                  if row["Class"] and number(row["Race Rate"]) is not None}
    bench = []
    for row in read_table(master_rows, BENCH_HEADERS, "MasterData"):
        time = seconds(row["Time"])
        if row["Class"] and row["Event"] and time:
            name = text(row["Class"])
            bench.append([name, text(row["Event"]), text(row["Year"]), text(row["Club Country"]), time,
                          seconds(row["Split"]), number(row["Distance"]), race_rates.get(name)])

    averages = next((row for row in read_table(irish_rows, TARGET_HEADERS, "Irish Event Data")
                     if row["Class"] == head_class), None)
    if not averages:
        raise ImportFailed(f"Irish Event Data: no championship averages for {head_class}")
    return {
        "cols": ["class", "type", "note", "who", "t", "split", "distance", "raceRate"],
        "rows": bench,
        "headTargets": {level: round(averages[level], 4) for level in TARGET_LEVELS if number(averages[level])},
        "headClass": head_class,
    }


# ---------- validation and output ----------

def validate(files, workbook, excluded):
    """Report exact duplicate rows and results with no level, no class, or neither a time nor a position."""
    duplicates, missing = [], []
    for name, doc in files.items():
        counts = collections.Counter(json.dumps(row) for row in doc["rows"])
        duplicates += [{"file": name, "row": json.loads(row)} for row, count in counts.items() if count > 1]
        if name.startswith("results/"):
            level, cls, time, position = (doc["cols"].index(column) for column in ("level", "class", "t", "pos"))
            if any(not row[level] or not row[cls] or not (row[time] or row[position]) for row in doc["rows"]):
                missing.append(name)
    return {
        "schema": SCHEMA,
        "workbook": workbook,
        "updated": datetime.date.today().isoformat(),
        "status": "review" if duplicates or missing else "ok",
        "rows": sum(len(doc["rows"]) for name, doc in files.items() if name not in REFERENCE_FILES),
        "duplicates": duplicates,
        "missingRequired": missing,
        "excludedRows": excluded,
    }


def build_index(files):
    return {
        "schema": SCHEMA,
        "updated": datetime.date.today().isoformat(),
        "files": sorted(files),
        "resultIndex": [{"file": name, "event": doc["event"], "year": doc["year"], "date": doc["date"],
                         "perDay": doc["perDay"], "rows": len(doc["rows"])}
                        for name, doc in sorted(files.items()) if name.startswith("results/")],
    }


def write_json(path, doc, indent=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    separators = (",", ":") if indent is None else None
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=indent, separators=separators) + "\n",
                    encoding="utf-8", newline="\n")


def build(workbook_path, config):
    """Read the workbook and return (files, validation report)."""
    workbook = openpyxl.load_workbook(workbook_path, data_only=True, read_only=True)

    def sheet(name):
        if name not in workbook.sheetnames:
            raise ImportFailed(f"There is no sheet called {name!r}")
        return list(workbook[name].iter_rows(values_only=True))

    irish, master = sheet("Irish Event Data"), sheet("MasterData")
    two_day_events = set(config["two_day_events"])
    heads, excluded = export_heads(sheet("VIII Races"), set(config["exclude_head_events"]))
    files = {
        **export_results(irish, "irl", "Irish Event Data", two_day_events),
        **export_results(sheet("British Event Data"), "brit", "British Event Data", two_day_events),
        **heads,
        "progs.json": export_sessions(sheet("Progs")),
        "bench.json": export_bench(master, irish, config["head_class"]),
        "lineups.json": export_lineups(sheet("VIII Seats")),
        "points.json": export_points(sheet("Rower Points"), master),
    }
    workbook.close()
    for doc in files.values():
        doc["schema"] = SCHEMA
    return files, validate(files, Path(workbook_path).name, excluded)


def main(workbook_path):
    print(f"Reading {workbook_path} …")
    try:
        files, report = build(workbook_path, CONFIG)
    except ImportFailed as error:
        sys.exit(f"Import stopped, data/ is unchanged. {error}")
    except KeyError as error:
        sys.exit(f"Import stopped, data/ is unchanged. A table has no column called {error}")

    for folder in ("results", "heads"):  # events removed from the workbook must not linger
        for old in (DATA / folder).glob("*.json"):
            old.unlink()
    for name, doc in files.items():
        write_json(DATA / name, doc)
    write_json(DATA / "import.json", report, indent=1)
    write_json(DATA / "index.json", build_index(files), indent=1)

    print(f"Wrote {len(files)} files, {report['rows']} rows ({report['excludedRows']} excluded).")
    print(f"Targets: {files['bench.json']['headTargets']}")
    for name, count in collections.Counter(duplicate["file"] for duplicate in report["duplicates"]).items():
        print(f"  ! {count} duplicated rows in {name} (listed in data/import.json)")
    for name in report["missingRequired"]:
        print(f"  ! rows without a level, class or time in {name}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
