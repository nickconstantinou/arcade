import tempfile
import unittest
from uuid import uuid4

from play_metrics import DAY, report, save_snapshot, snapshot_valid


class PlayMetricsTests(unittest.TestCase):
    def setUp(self):
        self.entry = dict(id=str(uuid4()), game="starstep", stage=1,
                          seconds=0, result=False, left=False, scoreSaved=False)

    def test_only_accepts_known_fields_and_games(self):
        self.assertTrue(snapshot_valid(self.entry, {"starstep"}))
        for patch in ({"name": "Player"}, {"seconds": True}, {"stage": 101},
                      {"game": "unknown"}, {"result": "no"}, {"id": ""}):
            self.assertFalse(snapshot_valid(dict(self.entry, **patch), {"starstep"}))

    def test_retries_do_not_inflate_plays_and_out_of_order_updates_keep_progress(self):
        with tempfile.TemporaryDirectory() as data:
            save_snapshot(data, self.entry, 100)
            save_snapshot(data, dict(self.entry, stage=3, seconds=48, result=True, scoreSaved=True), 148)
            save_snapshot(data, dict(self.entry, left=True, seconds=13), 149)
            output = report(data, {"starstep": ["Starstep Trail"]}, 1, now=170)
            self.assertIn("| Starstep Trail | 1 | 1 | 0 | 0 | 48s | 1 |", output)
            self.assertIn("| Starstep Trail | 3 | 1 |", output)

    def test_short_exit_and_retention(self):
        with tempfile.TemporaryDirectory() as data:
            save_snapshot(data, self.entry, 10)
            save_snapshot(data, dict(self.entry, id=str(uuid4()), left=True, seconds=8), 91*DAY)
            output = report(data, {"starstep": ["Starstep Trail"]}, 90, now=91*DAY+20)
            self.assertIn("| Starstep Trail | 1 | 0 | 1 | 1 | 8s | 0 |", output)
