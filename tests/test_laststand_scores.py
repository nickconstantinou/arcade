"""Last Stand's existing competitive board permanently represents rules v1."""
from uuid import uuid4

import server
from test_competitive_identity import CompetitiveHttpCase


class LastStandScoreTests(CompetitiveHttpCase):
    def test_legacy_and_explicit_v1_share_one_board(self):
        legacy = {"id": str(uuid4()), "name": "OLD", "score": 100,
                  "t": 1, "date": "2026-01-01"}
        server.save("laststand", [legacy])
        submission = str(uuid4())
        status, result = self.score(self.alice, "ALICE", 200, game="laststand",
                                    submissionId=submission, rulesVersion=1, expectedOwner=self.alice_id, requireTopTen=True)
        self.assertEqual(status, 200)
        self.assertEqual(result["id"], submission)
        self.assertEqual([row["score"] for row in result["scores"]], [200, 100])
        self.assertEqual(server.load("laststand")[0]["rulesVersion"], 1)
        self.assertEqual(server.load("laststand")[1], legacy)
        # A retry after a response was lost must be accepted before requalification.
        status, retry = self.score(self.alice, "ALICE", 200, game="laststand",
                                   submissionId=submission, rulesVersion=1, expectedOwner=self.alice_id, requireTopTen=True)
        self.assertEqual(status, 200)
        self.assertEqual(retry["id"], submission)
        self.assertEqual(len(server.load("laststand")), 2)

    def test_unsupported_rules_cannot_publish_or_reuse_an_id(self):
        submission = str(uuid4())
        self.assertEqual(self.score(self.alice, "ALICE", 200, game="laststand",
                                    submissionId=submission)[0], 200)
        before = server.load("laststand")
        for version in (0, 2, "1", True, None):
            with self.subTest(version=version):
                status, result = self.score(self.alice, "ALICE", 200, game="laststand",
                                            submissionId=submission, rulesVersion=version)
                self.assertEqual(status, 400)
                self.assertIn("unsupported", result["error"])
        self.assertEqual(server.load("laststand"), before)

    def test_durable_owner_required_before_publication_and_retry(self):
        submission = str(uuid4())
        args = dict(game="laststand", submissionId=submission,
                    rulesVersion=1, expectedOwner=self.alice_id, requireTopTen=True)
        for token in (None, self.bob, "x" * 32):
            with self.subTest(token=token):
                self.assertEqual(self.score(token, "ALICE", 300, **args)[0], 403)
                self.assertEqual(server.load("laststand"), [])
        self.assertEqual(self.score(self.alice, "ALICE", 300, **args)[0], 200)
        before = server.load("laststand")
        for token in (None, self.bob):
            self.assertEqual(self.score(token, "ALICE", 300, **args)[0], 403)
        self.assertEqual(self.score(self.alice, "ALICE", 300, **args)[0], 200)
        self.assertEqual(server.load("laststand"), before)

    def test_linked_guest_expected_owner_and_retry(self):
        import players
        guest = players.ensure_guest(server.DATA_DIR, None)
        with players.database(server.DATA_DIR) as db:
            guest_id = players.current(db, guest)["id"]
        args = dict(game="laststand", submissionId=str(uuid4()),
                    rulesVersion=1, expectedOwner=guest_id, requireTopTen=True)
        self.assertEqual(self.score(guest, "GUEST", 250, **args)[0], 200)
        self.assertTrue(players.name_guest(server.DATA_DIR, guest, "Alice"))
        self.assertEqual(self.score(self.alice, "GUEST", 250, **args)[0], 200)
        self.assertEqual(self.score(guest, "GUEST", 250, **args)[0], 200)
        self.assertEqual(self.score(self.bob, "GUEST", 250, **args)[0], 403)
        self.assertEqual(len(server.load("laststand")), 1)

    def test_versioned_publication_requires_valid_expected_owner(self):
        for owner in (None, "", "invalid"):
            with self.subTest(owner=owner):
                self.assertEqual(self.score(self.alice, "ALICE", 300, game="laststand",
                                            rulesVersion=1, expectedOwner=owner)[0], 400)
        self.assertEqual(self.score(self.alice, "ALICE", 300, game="laststand", rulesVersion=1)[0], 400)
        self.assertEqual(server.load("laststand"), [])
