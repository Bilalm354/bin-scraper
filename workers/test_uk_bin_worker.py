import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))

import uk_bin_worker  # noqa: E402


class UkBinWorkerTests(unittest.TestCase):
    def test_blocks_boston_scraping(self) -> None:
        called = False

        def fake_runner(**_kwargs):
            nonlocal called
            called = True
            return {"bins": []}

        res = uk_bin_worker.run_worker(
            module="BostonBoroughCouncil",
            url="https://www.boston.gov.uk/findwastecollections",
            runner=fake_runner,
        )
        self.assertFalse(res["ok"])
        self.assertIn("disabled", res["error"])
        self.assertFalse(called)

    def test_blocks_rochdale_scraping(self) -> None:
        called = False

        def fake_runner(**_kwargs):
            nonlocal called
            called = True
            return {"bins": []}

        res = uk_bin_worker.run_worker(
            module="RochdaleCouncil",
            url="https://www.rochdale.gov.uk/bins-recycling/bins-collected",
            runner=fake_runner,
        )
        self.assertFalse(res["ok"])
        self.assertIn("disabled", res["error"])
        self.assertFalse(called)

    def test_normalizes_and_merges_same_day_collections(self) -> None:
        raw_json = json.dumps(
            {
                "bins": [
                    {"type": "Green Bin", "collectionDate": "14/12/2026"},
                    {"type": "Food Caddy", "collectionDate": "14/12/2026"},
                    {"type": "Food Caddy", "collectionDate": "14/12/2026"},
                    {"type": "Past Bin", "collectionDate": "01/12/2026"},
                    {"type": "Blue Bin", "collectionDate": "21/12/2026"},
                ]
            }
        )

        res = uk_bin_worker.run_worker(
            module="StHelensBC",
            url="https://www.sthelens.gov.uk/",
            from_date="2026-12-10",
            runner=lambda **_kw: raw_json,
        )

        self.assertTrue(res["ok"])
        self.assertEqual(
            res["collections"],
            [
                {
                    "collectionDate": "2026-12-14",
                    "binTypes": ["Food Caddy", "Green Bin"],
                },
                {
                    "collectionDate": "2026-12-21",
                    "binTypes": ["Blue Bin"],
                },
            ],
        )

    def test_rolls_january_dates_into_next_year_for_yearless_councils(self) -> None:
        raw = {
            "bins": [
                {"type": "Black bin", "collectionDate": "02/01/2026"},
                {"type": "Food bin", "collectionDate": "31/12/2026"},
                {"type": "Old bin", "collectionDate": "23/12/2026"},
            ]
        }
        res = uk_bin_worker.run_worker(
            module="WestSuffolkCouncil",
            url="https://example.gov.uk",
            from_date="2026-12-24",
            runner=lambda **_kw: raw,
        )
        self.assertEqual(
            [c["collectionDate"] for c in res["collections"]],
            ["2026-12-31", "2027-01-02"],
        )

    def test_keeps_old_dates_past_for_councils_that_publish_a_year(self) -> None:
        raw = {"bins": [{"type": "Bin", "collectionDate": "02/01/2026"}]}
        res = uk_bin_worker.run_worker(
            module="StHelensBC",
            url="https://example.gov.uk",
            from_date="2026-12-24",
            runner=lambda **_kw: raw,
        )
        self.assertEqual(res["collections"], [])

    def test_returns_structured_error_on_exception(self) -> None:
        def failing_runner(**_kwargs):
            raise RuntimeError("Upstream timeout")

        res = uk_bin_worker.run_worker(
            module="SouthOxfordshireCouncil",
            url="https://example.gov.uk",
            runner=failing_runner,
        )
        self.assertFalse(res["ok"])
        self.assertIn("Upstream timeout", res["error"])
        self.assertEqual(res["collections"], [])


if __name__ == "__main__":
    unittest.main()
