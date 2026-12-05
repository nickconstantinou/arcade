"""Competitive score identity and standings on the existing HTTP API."""
from functools import partial
from http.server import ThreadingHTTPServer
import json
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import players
import server


class CompetitiveHttpCase(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        old_data = server.DATA_DIR
        server.DATA_DIR = self.directory.name
        self.addCleanup(setattr, server, "DATA_DIR", old_data)
        server.recent.clear()
        self.addCleanup(server.recent.clear)
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), partial(server.Handler, directory=server.PUBLIC))
        self.addCleanup(self.httpd.server_close)
        thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.httpd.shutdown)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        self.alice = players.create(server.DATA_DIR, "Alice")
        self.bob = players.create(server.DATA_DIR, "Bob")
        with players.database(server.DATA_DIR) as db:
            self.alice_id = players.current(db, self.alice)["id"]
            self.bob_id = players.current(db, self.bob)["id"]

    def request(self, path, token=None, payload=None, **headers):
        if token:
            headers["Cookie"] = f"{players.COOKIE}={token}"
        data = None if payload is None else json.dumps(payload).encode()
        req = Request(self.url + path, data=data, headers=headers)
        try:
            with urlopen(req) as response:
                return response.status, json.load(response)
        except HTTPError as error:
            return error.code, json.load(error)

    def score(self, token, name, score, game="shutbox", **extra):
        return self.request("/api/scores", token, dict(game=game, name=name, score=score, **extra))

    def summary(self, token):
        status, data = self.request("/api/players/me", token)
        self.assertEqual(status, 200)
        return data["competition"]


class CompetitiveIdentityTests(CompetitiveHttpCase):
    def test_cookie_owns_score_not_submitted_name_or_owner(self):
        status, response = self.score(self.alice, "BOB", 100, player=self.bob_id)
        self.assertEqual(status, 200)
        self.assertEqual(response["scores"][0]["name"], "ALICE")
        self.assertNotIn("player", response["scores"][0])
        self.assertEqual(server.load("shutbox")[0]["player"], self.alice_id)
        self.assertEqual(self.score(None, "ALICE", 200, player=self.alice_id)[0], 200)
        self.assertNotIn("player", server.load("shutbox")[0])
        self.assertEqual(self.summary(self.alice)["standings"]["shutbox"], {"position": 2, "score": 100})
        self.assertEqual(self.summary(self.bob)["standings"], {})
        public = self.request("/api/scores?game=shutbox")[1]["scores"]
        self.assertTrue(all("player" not in row for row in public))

    def test_competitive_positions_dedupe_and_lower_score_wins(self):
        players.settings(server.DATA_DIR, self.alice, True, None, server.GAMES)
        self.score(self.alice, "ALICE", 100)
        self.score(self.alice, "ALICE", 90)
        self.score(self.bob, "BOB", 80)
        self.score(self.bob, "BOB", 20, "regrummy")
        self.score(self.alice, "ALICE", 50, "regrummy")
        alice = self.summary(self.alice)
        bob = self.summary(self.bob)
        self.assertEqual(alice["standings"], {"shutbox":{"position":1,"score":100},
                                               "regrummy":{"position":2,"score":50}})
        self.assertEqual(bob["standings"]["shutbox"], {"position":2,"score":80})
        self.assertEqual(alice["crowns"], 1)
        self.assertEqual(bob["crowns"], 1)
        self.assertEqual(alice["topTen"], 2)
        self.assertEqual(alice["ranking"], [{"id":self.alice_id,"name":"Alice","crowns":1}])
        public = self.request("/api/players/profile?id=" + self.alice_id)[1]
        self.assertNotIn("competition", public)
        self.assertNotIn("competition", public["profile"])

    def test_guest_attribution_survives_explicit_profile_link(self):
        guest = players.ensure_guest(server.DATA_DIR, None)
        with players.database(server.DATA_DIR) as db:
            guest_id = players.current(db, guest)["id"]
        self.assertEqual(self.score(guest, "GUEST", 40)[0], 200)
        self.assertEqual(server.load("shutbox")[0]["player"], guest_id)
        self.assertEqual(self.summary(self.alice)["standings"], {})
        self.assertTrue(players.name_guest(server.DATA_DIR, guest, "Alice"))
        self.assertEqual(self.summary(guest)["standings"]["shutbox"], {"position":1,"score":40})
        self.assertEqual(self.summary(self.alice)["crowns"], 1)

    def test_cross_origin_cannot_write_owned_score(self):
        status, _ = self.request("/api/scores", self.alice, {"name":"ALICE","score":100},
                                 **{"Sec-Fetch-Site":"cross-site", "Origin":"https://other.example"})
        self.assertEqual(status, 403)
        self.assertEqual(server.load("shutbox"), [])

    def test_ties_keep_original_board_order_and_legacy_stays_unowned(self):
        server.save("shutbox", [
            {"id":"old","name":"ALICE","score":100,"t":1,"date":"2026-01-01"},
            {"id":"bob","name":"BOB","score":100,"t":2,"date":"2026-01-01","player":self.bob_id},
            {"id":"alice","name":"ALICE","score":100,"t":3,"date":"2026-01-01","player":self.alice_id},
        ])
        self.assertEqual(self.summary(self.alice)["standings"]["shutbox"]["position"], 3)
        self.assertEqual(self.summary(self.bob)["standings"]["shutbox"]["position"], 2)
        self.assertEqual(self.summary(self.alice)["crowns"], 0)


if __name__ == "__main__":
    unittest.main()
