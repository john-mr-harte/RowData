import datetime
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import update_data as ud  # noqa: E402


def result_row(**changes):
    row = {"Event": "Irish Championships", "Day": "Friday", "Level": "Senior",
           "Date": datetime.datetime(2026, 7, 10), "Class": "BM8+", "Final": "A Final", "Position": 1,
           "Num": 4, "Crew": "UGBC", "Club": "Galway", "Lane": 2, "Time": "5:21", "Dist(m)": 2000,
           "% Class": 1, "RI Prog": 0.98, "Cat Win": 1}
    return [None, *(row | changes).values()]


class CellTests(unittest.TestCase):
    def test_seconds(self):
        cases = [(datetime.time(0, 5, 21), 321), ("6:05.2", 365.2), ("1:02:03", 3723), (321 / 86400, 321),
                 (datetime.timedelta(minutes=6), 360), ("DNF", None), (None, None)]
        for value, expected in cases:
            with self.subTest(value=value):
                self.assertEqual(ud.seconds(value), expected)

    def test_text_and_slug(self):
        self.assertEqual([ud.text(v) for v in (None, 2.0, " QUB ")], ["", 2, "QUB"])
        self.assertEqual(ud.slug("Irish Championships"), "irish-championships")


class TableTests(unittest.TestCase):
    def test_extra_columns_are_read_and_neighbouring_tables_are_not(self):
        rows = [["Title"], [None, "Class", "Time", "Extra", None, "Other"], [None, "BM8+", 1, 2, None, 3]]
        self.assertEqual(ud.read_table(rows, ["Class", "Time"], "Sheet"),
                         [{"Class": "BM8+", "Time": 1, "Extra": 2}])

    def test_missing_table_stops_the_import(self):
        with self.assertRaises(ud.ImportFailed):
            ud.read_table([["Class"]], ["Class", "Time"], "Sheet")


class ExportTests(unittest.TestCase):
    def test_result_columns_line_up_and_date_is_the_last_day(self):
        rows = [[None, *ud.RESULT_HEADERS], result_row(),
                result_row(Date=datetime.datetime(2026, 7, 12), Position=None),
                result_row(Time=None, Position=None)]
        files = ud.export_results(rows, "irl", "Irish Event Data")
        doc = files["results/irl-irish-championships-2026.json"]
        self.assertEqual(doc["date"], "2026-07-12")
        self.assertEqual(len(doc["rows"]), 2)
        first = dict(zip(doc["cols"], doc["rows"][0]))
        self.assertEqual((first["pctClass"], first["riProg"], first["catWin"], first["t"]), (1, 0.98, 1, 321))

    def test_placings_without_a_time_are_kept(self):
        rows = [[None, *ud.RESULT_HEADERS], result_row(Time=None, Position=2, **{"% Class": "", "RI Prog": ""})]
        files = ud.export_results(rows, "irl", "Irish Event Data")
        doc = files["results/irl-irish-championships-2026.json"]
        first = dict(zip(doc["cols"], doc["rows"][0]))
        self.assertEqual((first["pos"], first["t"], first["riProg"]), (2, None, None))
        self.assertEqual(ud.validate(files, "w.xlsm", 0)["status"], "ok")

    def test_heads_group_by_season_and_leave_out_excluded_events_and_names(self):
        def race(season, date, event):
            return ["id", season, date, event, "QUB 1st VIII", "Inter", "Senior", 3300,
                    datetime.time(0, 11, 17), 0.78, "Surname,First"]
        rows = [["Entry ID", *ud.HEAD_HEADERS, "Stroke"],
                race("25-26", datetime.datetime(2025, 10, 25), "Dublin HOR"),
                race("25-26", datetime.datetime(2025, 10, 10), "Pieces"),
                race("26-27", datetime.datetime(2026, 11, 14), "Dublin Head")]
        files, excluded = ud.export_heads(rows, {"Pieces"})
        self.assertEqual(sorted(files), ["heads/2025-26.json", "heads/2026-27.json"])
        self.assertEqual(files["heads/2025-26.json"]["rows"],
                         [["2025-10-25", "QUB 1st VIII", "Inter", "Dublin HOR", 3300, 677]])
        self.assertEqual(excluded, 1)

    def test_targets_come_from_the_championship_averages(self):
        master = [[*ud.BENCH_HEADERS, None, *ud.RATE_HEADERS],
                  ["BM8+", "RI", None, None, "5:21", None, 2000, None, "BM8+", 38]]
        irish = [ud.TARGET_HEADERS, ["BM8+", 0.90657, 0.90397, 0, 0.8277]]
        bench = ud.export_bench(master, irish, "BM8+")
        self.assertEqual(bench["headTargets"], {"Senior": 0.9066, "Inter": 0.904})
        self.assertEqual(bench["rows"], [["BM8+", "RI", "", "", 321, None, 2000, 38]])
        with self.assertRaises(ud.ImportFailed):
            ud.export_bench(master, irish, "BW8+")

    def test_lineups_group_seats_by_entry(self):
        entry, day = "25-26|Dublin HOR|QUB 1st VIII|Inter", datetime.datetime(2025, 10, 25)
        rows = [ud.SEAT_HEADERS,
                [entry, day, "Dublin HOR", "QUB 1st VIII", "Stroke", "Moore,Henry", 1, "QUBBC", 580],
                [entry, day, "Dublin HOR", "QUB 1st VIII", "Cox", "Smith,Ann", 2, "QUBBC", None]]
        self.assertEqual(ud.export_lineups(rows)["rows"], [
            ["2025-26", "2025-10-25", "Dublin HOR", "QUB 1st VIII", "Inter",
             [["Stroke", "Moore,Henry", "QUBBC", 580], ["Cox", "Smith,Ann", "QUBBC", None]]]])

    def test_points_merge_lists_and_clubs(self):
        def rower(season, club, sweep):
            return [season, datetime.datetime(2026, 1, 1), club, "Moore,Henry", "Male", "Rower", 10, "", "",
                    sweep, "", "", 7]
        rows = [ud.POINTS_HEADERS, rower("25-26", "Lee", 20), rower("26-27", "Lee", 30), rower("26-27", "UCC", 30)]
        points = ud.export_points(rows, [ud.LIMIT_HEADERS, ["Club", 2000, 1000, None, 250], [None] * 5])
        self.assertEqual(points["rows"], [[7, "Moore,Henry", "Male", ["Lee", "UCC"],
                                           {"2025-26": [10, 20], "2026-27": [10, 30]}]])
        self.assertEqual(points["limits"], {"Club": {"8+": 2000, "4+": 1000, "2x/-": None, "1x": 250}})


class ValidationTests(unittest.TestCase):
    def test_report(self):
        rows = [[None, *ud.RESULT_HEADERS], result_row(Day=None)]
        good = ud.export_results(rows, "irl", "Irish Event Data")
        self.assertEqual(ud.validate(good, "w.xlsm", 0)["status"], "ok")
        repeated = ud.export_results(rows + [rows[1], result_row(Level=None)], "irl", "Irish Event Data")
        report = ud.validate(repeated, "w.xlsm", 0)
        self.assertEqual((report["status"], len(report["duplicates"]), len(report["missingRequired"])),
                         ("review", 1, 1))


if __name__ == "__main__":
    unittest.main()
