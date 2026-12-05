"""Check the public routes, game registry, and release assets agree."""
from functools import partial
from http.server import ThreadingHTTPServer
import importlib.util
import json
from pathlib import Path
import re
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
spec = importlib.util.spec_from_file_location("arcade_server", ROOT / "server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class RegistryTests(unittest.TestCase):
    def test_games_registered_across_services(self):
        arcade = (PUBLIC / "arcade.js").read_text(encoding="utf-8")
        menu = (PUBLIC / "menu.js").read_text(encoding="utf-8")
        worker = (PUBLIC / "hidden-atlas-worker.js").read_text(encoding="utf-8")
        games = dict(re.findall(r'id: "(\w+)", name: "[^"]+", url: "([^"]+)"', arcade))
        roots = re.search(r"const gameRoots = \[(.*?)\]", worker, re.S)[1]
        self.assertEqual(set(games), set(server.GAMES))
        self.assertIn("/hidden-atlas-worker.js", server.NO_CACHE_PATHS)
        self.assertEqual(
            {url.split("#")[0] for url in games.values()},
            set(re.findall(r'"(/[^"]+/)"', roots)),
        )
        for game, url in games.items():
            with self.subTest(game=game):
                path = url.split("#")[0]
                self.assertEqual(server.SOCIAL_ROUTES[path], game)
                self.assertIn(path, server.NO_CACHE_PATHS)
                self.assertRegex(menu, rf"\b{game}: \[")
                folder = PUBLIC / path.strip("/")
                self.assertTrue((folder / "index.html").is_file())
                manifest = json.loads((folder / "app.webmanifest").read_text())
                self.assertEqual(manifest["start_url"], f"/?game={game}")
                for icon in manifest["icons"]:
                    self.assertTrue((folder / icon["src"]).is_file())
                preview = "find/social-card.jpg" if game == "hiddenatlas" else f"social/{game}.jpg"
                self.assertTrue((PUBLIC / preview).is_file())

    def test_preserves_existing_score_files_and_ordering(self):
        self.assertEqual(server.GAMES["shutbox"], "scores.json")
        self.assertEqual(server.GAMES["mahjong"], "scores-mahjong.json")
        data = [{"score": 7, "t": 1}, {"score": 2, "t": 2}]
        self.assertEqual(server.ranked(data, "regrummy")[0]["score"], 2)
        self.assertEqual(server.ranked(data, "mahjong")[0]["score"], 7)
        self.assertEqual(server.GAMES["laststand"], "scores-laststand.json")
        self.assertEqual(server.ranked(data, "laststand")[0]["score"], 7)
        self.assertEqual(server.SCORE_CAPS["laststand"], 9999999)

    def test_score_validation_and_caps(self):
        with tempfile.TemporaryDirectory() as tmp:
            old_data = server.DATA_DIR
            server.DATA_DIR = tmp
            server.recent.clear()
            httpd = ThreadingHTTPServer(("127.0.0.1", 0), partial(server.Handler, directory=str(PUBLIC)))
            port = httpd.server_address[1]
            thread = threading.Thread(target=httpd.serve_forever, daemon=True)
            thread.start()
            try:
                def post(payload):
                    raw = json.dumps(payload).encode() if payload is not None else b""
                    req = Request(f"http://127.0.0.1:{port}/api/scores", data=raw,
                                  headers={"Content-Type": "application/json"}, method="POST")
                    try:
                        with urlopen(req) as resp:
                            return resp.status, json.loads(resp.read())
                    except HTTPError as err:
                        return err.code, json.loads(err.read())

                self.assertEqual(post(None)[0], 400)
                self.assertEqual(post({"game": "mahjong", "name": None, "score": 100})[0], 400)
                self.assertEqual(post({"game": "mahjong", "name": 123, "score": 100})[0], 400)
                self.assertEqual(post({"game": "mahjong", "name": "ALICE", "score": True})[0], 400)
                self.assertEqual(post({"game": "mahjong", "name": "ALICE", "score": 14201})[0], 400)
                self.assertEqual(post({"game": "laststand", "name": "ALICE", "score": 10000000})[0], 400)
                status, body = post({"game": "mahjong", "name": "ALICE", "score": 14200})
                self.assertEqual(status, 200)
                self.assertEqual(body["scores"][0]["score"], 14200)
                for game in ("shutbox", "regrummy"):
                    server.save(game, [{"id": str(i), "name": "FAMILY", "date": "2026-01-01",
                                        "score": 67 + i, "t": i} for i in range(10)])
                self.assertEqual(post({"name":"NICK", "score":41, "requireTopTen":True})[0], 409)
                self.assertEqual(post({"game":"regrummy", "name":"NICK", "score":76, "requireTopTen":True})[0], 409)
                self.assertEqual(post({"name":"NICK", "score":77, "requireTopTen":True})[0], 200)
                with urlopen(f"http://127.0.0.1:{port}/hidden-atlas-worker.js") as resp:
                    self.assertEqual(resp.headers.get("Cache-Control"), "no-cache")
            finally:
                httpd.shutdown()
                httpd.server_close()
                server.DATA_DIR = old_data


if __name__ == "__main__":
    unittest.main()
