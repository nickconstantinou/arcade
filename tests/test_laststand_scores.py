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
                                    submissionId=submission, rulesVersion=1, requireTopTen=True)
        self.assertEqual(status, 200)
        self.assertEqual(result["id"], submission)
        self.assertEqual([row["score"] for row in result["scores"]], [200, 100])
        self.assertEqual(server.load("laststand")[0]["rulesVersion"], 1)
        self.assertEqual(server.load("laststand")[1], legacy)
        # A retry after a response was lost must be accepted before requalification.
        status, retry = self.score(self.alice, "ALICE", 200, game="laststand",
                                   submissionId=submission, rulesVersion=1, requireTopTen=True)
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
