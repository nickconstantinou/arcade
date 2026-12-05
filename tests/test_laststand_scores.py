"""Last Stand v2 cutover: never mix retired scores or lose owner-bound retries."""
from uuid import uuid4

import server
from test_competitive_identity import CompetitiveHttpCase


class LastStandScoreTests(CompetitiveHttpCase):
    def test_old_rows_block_new_scores_without_deleting_data(self):
        for legacy in ({"id": str(uuid4()), "name": "OLD", "score": 100,
                        "t": 1, "date": "2026-01-01"},
                       {"id": str(uuid4()), "name": "OLD", "score": 150,
                        "t": 1, "date": "2026-01-01", "rulesVersion": 1}):
            server.save("laststand", [legacy])
            submission = str(uuid4())
            status, result = self.score(self.alice, "ALICE", 200, game="laststand",
                                        submissionId=submission, rulesVersion=2, expectedOwner=self.alice_id)
            self.assertEqual(status, 503)
            self.assertIn("reset required", result["error"])
            self.assertEqual(server.load("laststand"), [legacy])

    def test_only_explicit_v2_after_reset(self):
        submission = str(uuid4())
        args = dict(game="laststand", submissionId=submission, expectedOwner=self.alice_id)
        for version in (0, 1, "2", True, None):
            with self.subTest(version=version):
                status, result = self.score(self.alice, "ALICE", 200, rulesVersion=version, **args)
                self.assertEqual(status, 400)
                self.assertIn("unsupported", result["error"])
        self.assertEqual(self.score(self.alice, "ALICE", 200, **args)[0], 400)
        self.assertEqual(server.load("laststand"), [])
        status, result = self.score(self.alice, "ALICE", 200, rulesVersion=2, **args)
        self.assertEqual(status, 200)
        self.assertEqual(result["id"], submission)
        self.assertEqual(server.load("laststand")[0]["rulesVersion"], 2)
        self.assertEqual(self.score(self.alice, "ALICE", 200, rulesVersion=2, **args)[0], 200)
        self.assertEqual(len(server.load("laststand")), 1)

    def test_durable_owner_required_before_publication_and_retry(self):
        submission = str(uuid4())
        args = dict(game="laststand", submissionId=submission,
                    rulesVersion=2, expectedOwner=self.alice_id, requireTopTen=True)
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
                    rulesVersion=2, expectedOwner=guest_id, requireTopTen=True)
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
                                            rulesVersion=2, expectedOwner=owner)[0], 400)
        self.assertEqual(self.score(self.alice, "ALICE", 300, game="laststand", rulesVersion=2)[0], 400)
        self.assertEqual(server.load("laststand"), [])
