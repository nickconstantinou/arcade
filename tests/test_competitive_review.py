"""Regressions for the independent post-merge review of #18."""
from test_competitive_identity import CompetitiveHttpCase
import players
import server
from uuid import uuid4


class CompetitiveReviewTests(CompetitiveHttpCase):
    def row(self, owner, score, t, name="BOB"):
        row = {"id":str(uuid4()),"name":name,"score":score,"t":t,"date":"2026-01-01"}
        if owner is not None:
            row["player"] = owner
        return row

    def board(self, game="shutbox", token=None):
        status, body = self.request("/api/scores?game="+game, token)
        self.assertEqual(status,200)
        return body

    def test_duplicate_rows_do_not_occupy_competitive_places_or_trigger_alerts(self):
        history = [self.row(self.bob_id,200+i,i) for i in range(9)]
        history.append(self.row(self.alice_id,100,10,"ALICE"))
        server.save("shutbox",history)
        self.assertEqual(self.summary(self.alice)["standings"]["shutbox"]["position"],2)
        self.assertEqual([r["name"] for r in self.board()["scores"]],["BOB","ALICE"])
        self.assertEqual(self.score(self.bob,"BOB",300,requireTopTen=True)[1]["rank"],1)
        self.assertEqual(self.summary(self.alice)["standings"]["shutbox"]["position"],2)
        self.assertEqual(self.summary(self.alice)["alerts"],[])
        self.assertEqual(len(server.load("shutbox")),11)

    def test_cutoff_and_own_best_use_same_competitive_board(self):
        for game, low in [("shutbox",False),("regrummy",True)]:
            with self.subTest(game=game):
                history = [self.row(self.bob_id,100 if low else 200,i) for i in range(10)]
                server.save(game,history)
                score = 150
                status, result = self.score(self.alice,"ALICE",score,game,requireTopTen=True)
                self.assertEqual(status,200)
                self.assertEqual(result["rank"],2)
                self.assertEqual(self.board(game,self.alice)["ownScore"],150)
                self.assertEqual(self.score(self.alice,"ALICE",score,game,requireTopTen=True)[0],409)
                self.assertEqual(self.score(self.alice,"ALICE",151 if low else 149,game,requireTopTen=True)[0],409)
                self.assertEqual(len(self.board(game)["scores"]),2)

    def test_raw_retention_does_not_evict_a_competitive_player(self):
        history = [self.row(self.bob_id,200+i,i) for i in range(server.KEEP-1)]
        history.append(self.row(self.alice_id,100,server.KEEP,"ALICE"))
        server.save("shutbox",history)
        self.summary(self.alice)
        self.score(self.bob,"BOB",500,requireTopTen=True)
        self.assertEqual(self.summary(self.alice)["standings"]["shutbox"]["position"],2)
        self.assertEqual(self.summary(self.alice)["alerts"],[])
        self.assertIn(history[-1]["id"],{r["id"] for r in server.load("shutbox")})

    def test_live_crown_target_is_not_latest_overtake_in_either_direction(self):
        carol = players.create(server.DATA_DIR,"Carol")
        for game, scores in [("shutbox",(100,200,110,250,260)),("regrummy",(100,20,90,10,5))]:
            with self.subTest(game=game):
                own,crown,later,improved,reclaimed = scores
                self.score(self.alice,"ALICE",own,game)
                self.summary(self.alice)
                self.score(self.bob,"BOB",crown,game)
                self.score(carol,"CAROL",later,game)
                alert = next(a for a in self.summary(self.alice)["alerts"] if a["game"]==game)
                self.assertEqual(alert["rivalScore"],later)
                self.assertEqual(alert["latestFromPosition"],2)
                self.assertEqual(alert["reclaim"],{"position":1,"target":crown,"achievable":True})
                self.score(self.bob,"BOB",improved,game)
                refreshed = next(a for a in self.summary(self.alice)["alerts"] if a["game"]==game)
                self.assertEqual(refreshed["id"],alert["id"])
                self.assertEqual(refreshed["rivalScore"],later)
                self.assertEqual(refreshed["reclaim"]["target"],improved)
                self.score(self.alice,"ALICE",reclaimed,game)
                final = next(a for a in self.summary(self.alice)["alerts"] if a["game"]==game)
                self.assertEqual(final["kind"],"reclaimed")
                self.assertIsNone(final.get("reclaim"))

    def test_unbeatable_tied_cutoff_is_not_advertised_as_achievable(self):
        self.score(self.alice,"ALICE",100,"regrummy")
        self.summary(self.alice)
        self.score(self.bob,"BOB",0,"regrummy")
        self.score(self.alice,"ALICE",0,"regrummy")
        alert, = self.summary(self.alice)["alerts"]
        self.assertEqual(alert["reclaim"],{"position":1,"target":0,"achievable":False})
        self.assertEqual(self.summary(self.alice)["standings"]["regrummy"]["position"],2)

    def test_linked_guest_deduplication_and_legacy_rows_are_conservative(self):
        guest = players.ensure_guest(server.DATA_DIR,None)
        with players.database(server.DATA_DIR) as db:
            ident = players.current(db,guest)["id"]
        self.assertTrue(players.name_guest(server.DATA_DIR,guest,"Bob"))
        server.save("shutbox",[
            self.row(ident,300,1), self.row(self.bob_id,250,2),
            self.row(None,220,3),self.row(None,210,4),self.row(self.alice_id,100,5,"ALICE")])
        self.assertEqual([r["score"] for r in self.board()["scores"]],[300,220,210,100])
        self.assertEqual(self.summary(self.alice)["standings"]["shutbox"]["position"],4)
