"""Durable competitive events, recovery, and acknowledgement fences."""
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
from uuid import uuid4
from test_competitive_identity import CompetitiveHttpCase
import players
import server


class RivalAlertTests(CompetitiveHttpCase):
    def acknowledge(self, token, alert, dismiss=False):
        return self.request("/api/players/competition", token,
                            {"game":alert["game"],"category":alert["category"],"id":alert["id"],"dismiss":dismiss})

    def test_cross_game_overtake_persists_and_reclaims(self):
        self.score(self.alice, "ALICE", 100, "regrummy")
        self.assertEqual(self.summary(self.alice)["alerts"], [])
        self.score(self.bob, "BOB", 90, "regrummy")
        alert, = self.summary(self.alice)["alerts"]
        self.assertEqual((alert["kind"],alert["rival"],alert["fromPosition"],alert["toPosition"]),
                         ("overtake","Bob",1,2))
        self.assertTrue(alert["lostCrown"])
        self.assertEqual(self.summary(self.alice)["unread"], 1)
        self.assertEqual(self.summary(self.bob)["alerts"], [])
        second = players.ensure_guest(server.DATA_DIR, None)
        self.assertTrue(players.name_guest(server.DATA_DIR, second, "Alice"))
        self.assertEqual(self.summary(second)["alerts"], [alert])
        self.assertEqual(self.acknowledge(second, alert)[0], 200)
        self.assertEqual(self.summary(self.alice)["unread"], 0)
        self.score(self.alice, "ALICE", 80, "regrummy")
        reclaimed, = self.summary(second)["alerts"]
        self.assertEqual((reclaimed["kind"],reclaimed["position"]), ("reclaimed",1))
        self.assertEqual(self.acknowledge(self.alice, alert, True)[0], 200)
        self.assertEqual(self.summary(second)["unread"], 1)
        self.assertEqual(self.acknowledge(self.alice, reclaimed, True)[0], 200)
        self.assertEqual(self.summary(second)["alerts"], [])

    def test_first_visit_ties_and_self_do_not_alert(self):
        self.score(self.alice,"ALICE",100)
        self.score(self.bob,"BOB",110)
        self.assertEqual(self.summary(self.alice)["alerts"], [])
        self.score(self.alice,"ALICE",120)
        self.score(self.bob,"BOB",120)
        self.score(self.alice,"ALICE",130)
        self.score(None,"BOB",140)
        self.assertEqual(self.summary(self.alice)["alerts"], [])

    def test_top_ten_exit_and_multiple_overtakes_consolidated(self):
        self.score(self.alice,"ALICE",100)
        self.summary(self.alice)
        self.score(self.bob,"BOB",110)
        alert, = self.summary(self.alice)["alerts"]
        for i in range(8):
            code = players.create(server.DATA_DIR, f"Rival {i}")
            self.score(code,f"RIVAL {i}",120+i)
        # Ninth verified rival makes Alice tenth; another pushes her outside the displayed board.
        server.recent.clear()
        code = players.create(server.DATA_DIR, "Rival Nine")
        self.score(code,"RIVAL NINE",150)
        latest, = self.summary(self.alice)["alerts"]
        self.assertEqual(latest["fromPosition"],1)
        self.assertTrue(latest["lostCrown"])
        self.assertTrue(latest["leftTopTen"])
        self.assertIsNone(latest["toPosition"])
        self.assertEqual(self.acknowledge(self.alice, alert, True)[0],200)
        self.assertEqual(self.summary(self.alice)["unread"],1)

    def test_recovery_after_score_write_and_idempotent_retry(self):
        self.score(self.alice,"ALICE",100)
        self.summary(self.alice)
        submission_id = str(uuid4())
        real_recover = server.recover_competition
        calls = 0
        def recover(db, game, scores):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise sqlite3.OperationalError("simulated failure after score replacement")
            return real_recover(db,game,scores)
        with patch.object(server,"recover_competition",side_effect=recover):
            self.assertEqual(self.score(self.bob,"BOB",110,submissionId=submission_id)[0],503)
        self.assertEqual(self.score(self.bob,"BOB",110,submissionId=submission_id)[0],200)
        self.assertEqual(len(server.load("shutbox")),2)
        alert, = self.summary(self.alice)["alerts"]
        self.assertEqual(alert["id"],submission_id)
        self.acknowledge(self.alice,alert,True)
        self.assertEqual(self.score(self.bob,"BOB",110,submissionId=submission_id)[0],200)
        self.assertEqual(self.summary(self.alice)["alerts"],[])

    def test_recovery_before_score_write_does_not_fabricate_alert(self):
        self.score(self.alice,"ALICE",100)
        self.summary(self.alice)
        with patch.object(server,"save",side_effect=OSError("simulated failure before replacement")):
            self.assertEqual(self.score(self.bob,"BOB",110)[0],503)
        self.assertEqual(self.summary(self.alice)["alerts"],[])
        self.assertEqual(len(server.load("shutbox")),1)
        self.score(self.bob,"BOB",110)
        self.assertEqual(self.summary(self.alice)["unread"],1)

    def test_personal_best_is_not_a_published_score(self):
        players.personal_best(server.DATA_DIR,self.alice,"regrummy",100,True)
        self.assertEqual(self.summary(self.alice)["alerts"],[])
        players.personal_best(server.DATA_DIR,self.alice,"regrummy",110,True)
        self.assertEqual(self.summary(self.alice)["alerts"],[])
        players.personal_best(server.DATA_DIR,self.alice,"regrummy",90,True)
        summary = self.summary(self.alice)
        alert, = summary["alerts"]
        self.assertEqual((alert["kind"],alert["score"]),("best",90))
        self.assertEqual(summary["standings"],{})
        self.assertEqual(self.acknowledge(self.bob,alert,True)[0],200)
        self.assertEqual(self.summary(self.alice)["unread"],1)

    def test_concurrent_retry_has_one_score_and_one_event(self):
        self.score(self.alice,"ALICE",100)
        self.summary(self.alice)
        ident = str(uuid4())
        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = [executor.submit(self.score,self.bob,"BOB",110,submissionId=ident) for _ in range(2)]
            self.assertEqual([future.result()[0] for future in futures],[200,200])
        self.assertEqual(len(server.load("shutbox")),2)
        self.assertEqual(self.summary(self.alice)["unread"],1)

    def test_unreadable_board_does_not_discard_pending_event(self):
        self.score(self.alice,"ALICE",100)
        self.summary(self.alice)
        real_recover = server.recover_competition
        calls = 0
        def recover(db, game, scores):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise sqlite3.OperationalError("simulated failure after score replacement")
            return real_recover(db,game,scores)
        with patch.object(server,"recover_competition",side_effect=recover):
            self.assertEqual(self.score(self.bob,"BOB",110)[0],503)
        path = server.path_for("shutbox")
        with open(path) as file:
            saved = file.read()
        with open(path,"w") as file:
            file.write("{bad")
        self.assertEqual(self.request("/api/players/me",self.alice)[0],503)
        with players.database(server.DATA_DIR) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM competition_pending").fetchone()[0],1)
        with open(path,"w") as file:
            file.write(saved)
        self.assertEqual(self.summary(self.alice)["unread"],1)
