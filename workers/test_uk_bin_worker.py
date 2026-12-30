import datetime as dt
import json
import os
import sys
import types
import unittest

sys.path.insert(0, os.path.dirname(__file__))

import uk_bin_worker  # noqa: E402


def run_fortnight_library(page_dates, today):
    """Reads dates the way the pinned library does for South Oxfordshire."""
    council_module = types.SimpleNamespace(datetime=dt.datetime)

    def library():
        bins = []
        for raw in page_dates:
            bin_date = council_module.datetime.strptime(
                f"{raw} {today.year}", "%A %d %B - %Y"
            ).date()
            while bin_date < today:
                bin_date += dt.timedelta(days=14)
            bins.append(
                {"type": "Food bin", "collectionDate": bin_date.strftime("%d/%m/%Y")}
            )
        return json.dumps({"bins": bins})

    res = uk_bin_worker.run_with_stated_years(council_module, library)
    assert council_module.datetime is dt.datetime
    return [b["collectionDate"] for b in res["bins"]]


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

    def test_south_oxfordshire_january_date_is_not_moved_a_day_early(self) -> None:
        # The library alone gives 04/01/2027 and 12/01/2027.
        self.assertEqual(
            run_fortnight_library(
                ["Tuesday 29 December -", "Tuesday 5 January -"], dt.date(2026, 12, 30)
            ),
            ["05/01/2027"],
        )

    def test_south_oxfordshire_december_date_stays_past_in_january(self) -> None:
        self.assertEqual(
            run_fortnight_library(
                ["Tuesday 29 December -", "Tuesday 5 January -"], dt.date(2027, 1, 1)
            ),
            ["05/01/2027"],
        )

    def test_south_oxfordshire_drops_guesses_made_from_a_festive_date(self) -> None:
        self.assertEqual(
            run_fortnight_library(
                ["Monday 11 January -", "Saturday 16 January -"], dt.date(2027, 1, 12)
            ),
            ["16/01/2027"],
        )

    def test_south_oxfordshire_still_rolls_forward_in_a_normal_fortnight(self) -> None:
        self.assertEqual(
            run_fortnight_library(
                ["Friday 5 March -", "Friday 12 March -"], dt.date(2027, 3, 8)
            ),
            ["19/03/2027", "12/03/2027"],
        )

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
