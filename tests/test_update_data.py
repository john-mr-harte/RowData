import importlib.util
import datetime
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("update_data", ROOT / "tools" / "update_data.py")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class UpdateDataTests(unittest.TestCase):
    def test_seconds_supports_excel_time_and_text(self):
        self.assertEqual(MODULE.seconds(datetime.time(0, 5, 21)), 321)
        self.assertEqual(MODULE.seconds("6:05.2"), 365.2)

    def test_result_export_contains_new_fields(self):
        rows = [
            MODULE.EVENT_HEAD,
            ["Irish Championships", "Friday", "Senior", datetime.datetime(2026, 7, 10),
             "BM8+", "A Final", 1, "", "UGBC", "Club", 1, "5:21", 2000],
        ]
        out = {}
        MODULE.event_files(rows, "irl", out)
        doc = next(iter(out.values()))
        self.assertEqual(doc["date"], "2026-07-12")
        self.assertIn("riProg", doc["cols"])

    def test_slug_is_stable(self):
        self.assertEqual(MODULE.slug("Irish Championships"), "irish-championships")


if __name__ == "__main__":
    unittest.main()
