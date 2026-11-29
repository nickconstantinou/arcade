import tempfile
import unittest
from uuid import uuid4

import players


class PlayerTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.data = self.directory.name
        self.code = players.create(self.data, "Racing Fox")
        with players.database(self.data) as db:
            self.ident = players.current(db, self.code)["id"]
        self.run = dict(id=str(uuid4()), profile=self.ident, game="starstep", seconds=0, result=False)
        self.now = players.monday() * players.DAY + 100

    def test_private_profile_and_nickname_uniqueness(self):
        with self.assertRaises(ValueError):
            players.create(self.data, "racing fox")
        self.assertFalse(players.settings(self.data, None, True, None, {"starstep"}))
        with players.database(self.data) as db:
            private = players.current(db, self.code)
            self.assertFalse(private["listed"])
            self.assertIsNone(players.current(db, "invalid"))
            self.assertNotIn("secret", players.profile_view(db, private))

    def test_one_qualifying_play_across_resumes_and_out_of_order_updates(self):
        players.settings(self.data, self.code, True, "starstep", {"starstep"})
        for seconds, offset in [(0,0),(60,60),(120,120),(95,124),(180,180)]:
            self.assertTrue(players.credit(self.data, self.code, dict(self.run, seconds=seconds), self.now+offset))
        with players.database(self.data) as db:
            board = players.rankings(db,"week","starstep")
            self.assertEqual((board["plays"][0]["plays"], board["loyalty"][0]["points"]), (1,8))
            profile = players.profile_view(db, players.current(db,self.code))
            self.assertEqual(profile["favourite"],"starstep")
            self.assertEqual(profile["games"][0]["seconds"],180)
            self.assertEqual(len(profile["medals"]),2)

    def test_uncapped_time_and_best_score_order(self):
        self.assertFalse(players.credit(self.data,self.code,dict(self.run, profile=str(uuid4())),self.now))
        players.credit(self.data,self.code,self.run,self.now)
        players.credit(self.data,self.code,dict(self.run, seconds=15000),self.now+5)
        with players.database(self.data) as db:
            self.assertEqual(players.profile_view(db,players.current(db,self.code))["points"],0)
        players.credit(self.data,self.code,dict(self.run, seconds=15000),self.now+15000)
        for value in [80,130,90]:
            players.personal_best(self.data,self.code,"regrummy",value,True)
            players.personal_best(self.data,self.code,"starstep",value,False)
        with players.database(self.data) as db:
            profile=players.profile_view(db,players.current(db,self.code))
            self.assertEqual(profile["points"],255)
            self.assertEqual(profile["bests"],{"regrummy":80,"starstep":130})
            self.assertEqual(players.rankings(db,"all")["plays"],[])

    def test_guest_points_survive_naming_and_only_named_players_rank(self):
        session = players.ensure_guest(self.data, None)
        with players.database(self.data) as db:
            guest = players.current(db, session)
            ident = guest["id"]
            self.assertIsNone(players.profile_view(db, guest)["name"])
        run = dict(self.run, profile=ident)
        players.credit(self.data, session, run, self.now)
        players.credit(self.data, session, dict(run, seconds=8, result=True), self.now+8)
        self.assertFalse(players.settings(self.data, session, True, None, {"starstep"}))
        with players.database(self.data) as db:
            self.assertFalse(players.rankings(db, "all")["loyalty"])
        self.assertTrue(players.name_guest(self.data, session, "Sky Fox"))
        self.assertEqual(players.ensure_guest(self.data, session), session)
        with players.database(self.data) as db:
            profile = players.profile_view(db, players.current(db, session))
            self.assertEqual((profile["id"], profile["name"], profile["points"]), (ident, "Sky Fox", 5))
            self.assertEqual(players.rankings(db, "all")["loyalty"][0]["id"], ident)

    def test_second_device_reuses_name_and_merges_guest_credit_once(self):
        guest = players.ensure_guest(self.data, None)
        with players.database(self.data) as db:
            guest_id = players.current(db, guest)["id"]
        run = dict(self.run, profile=guest_id)
        players.credit(self.data, guest, run, self.now)
        players.credit(self.data, guest, dict(run, seconds=8, result=True), self.now+8)
        players.personal_best(self.data, guest, "regrummy", 80, True)
        players.personal_best(self.data, self.code, "regrummy", 110, True)
        self.assertTrue(players.name_guest(self.data, guest, " racing fox "))
        self.assertTrue(players.name_guest(self.data, guest, "RACING FOX"))
        players.credit(self.data, guest, dict(run, profile=self.ident, seconds=18, result=True), self.now+18)
        with players.database(self.data) as db:
            player = players.current(db, self.code)
            self.assertEqual(players.current(db, guest)["id"], player["id"])
            stats = players.profile_view(db, player)
            self.assertEqual(stats["points"], 5)
            self.assertEqual(stats["games"][0]["seconds"], 18)
            self.assertEqual(stats["bests"]["regrummy"], 80)
            self.assertFalse(stats["listed"])

    def test_variety_and_existing_balance_at_cutover(self):
        # Seed historical data before the first use of the new formula.
        with players.database(self.data, cutover=False) as db:
            db.execute("DELETE FROM meta WHERE key='points_v2'")
            db.execute("INSERT INTO daily VALUES (?,?,?,?,?)", (self.ident, 10, "starstep", 2, 9000))
        with players.database(self.data) as db:
            self.assertEqual(players.profile_view(db, players.current(db, self.code))["points"], 140)
            db.execute("UPDATE daily SET plays=plays+1, seconds=seconds+120 WHERE player=? AND day=10", (self.ident,))
            db.execute("INSERT INTO daily VALUES (?,?,?,?,?)", (self.ident, 10, "mahjong", 1, 60))
        with players.database(self.data) as db:
            self.assertEqual(players.profile_view(db, players.current(db, self.code))["points"], 148)

    def test_merging_devices_keeps_each_pre_cutover_balance(self):
        guest = players.ensure_guest(self.data, None)
        with players.database(self.data, cutover=False) as db:
            guest_id = players.current(db, guest)["id"]
            db.execute("DELETE FROM meta WHERE key='points_v2'")
            db.executemany("INSERT INTO daily VALUES (?,?,?,?,?)", [
                (self.ident, 10, "starstep", 1, 6000),
                (guest_id, 10, "starstep", 1, 6000),
            ])
        with players.database(self.data) as db:
            self.assertEqual(players.profile_view(db, players.current(db, self.code))["points"], 110)
            self.assertEqual(players.profile_view(db, players.current(db, guest))["points"], 110)
        self.assertTrue(players.name_guest(self.data, guest, "Racing Fox"))
        with players.database(self.data) as db:
            self.assertEqual(players.profile_view(db, players.current(db, self.code))["points"], 220)
            # Later play after merging still earns time and one variety bonus per game.
            db.execute("UPDATE daily SET seconds=seconds+120 WHERE player=? AND day=10", (self.ident,))
            db.execute("INSERT INTO daily VALUES (?,?,?,?,?)", (self.ident, 10, "mahjong", 1, 60))
        with players.database(self.data) as db:
            self.assertEqual(players.profile_view(db, players.current(db, self.code))["points"], 228)

    def test_variety_once_per_game_per_day_and_minutes_uncapped(self):
        with players.database(self.data) as db:
            db.executemany("INSERT INTO daily VALUES (?,?,?,?,?)", [
                (self.ident, 10, "starstep", 6, 900),
                (self.ident, 10, "mahjong", 1, 7200),
                (self.ident, 11, "starstep", 1, 60),
            ])
        with players.database(self.data) as db:
            self.assertEqual(players.profile_view(db, players.current(db, self.code))["points"], 151)

    def test_game_rankings_include_zero_play_games_and_respect_period(self):
        games = {"starstep": ["Starstep Trail"], "shutbox": ["Shut the Box"], "mahjong": ["Mahjong"]}
        with players.database(self.data) as db:
            db.executemany("INSERT INTO daily VALUES (?,?,?,?,?)", [
                (self.ident, players.monday() - 1, "starstep", 3, 60),
                (self.ident, players.monday(), "shutbox", 2, 40),
            ])
            weekly = players.game_rankings(db, "week", games)
            full = players.game_rankings(db, "all", games)
        self.assertEqual([(r["game"], r["plays"]) for r in weekly],
                         [("shutbox", 2), ("mahjong", 0), ("starstep", 0)])
        self.assertEqual([(r["game"], r["plays"]) for r in full],
                         [("starstep", 3), ("shutbox", 2), ("mahjong", 0)])
