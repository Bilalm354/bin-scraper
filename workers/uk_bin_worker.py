#!/usr/bin/env python3
"""
Thin worker wrapper around uk_bin_collection outputting normalized JSON on stdout.
Never logs or prints PII (postcodes, house numbers, UPRNs) to stdout/stderr.
"""

from __future__ import annotations

import argparse
import contextlib
import datetime as dt
import io
import json
import sys
from typing import Any, Callable, Dict, List, Optional, Set

BLOCKED_MODULES = {"BostonBoroughCouncil", "RochdaleCouncil"}

# These councils publish dates without a year and the library stamps the current
# one on them, so in December "2 January" comes back as last January.
YEARLESS_MODULES = {"WestSuffolkCouncil"}
YEAR_ROLLOVER_DAYS = 180

# Also yearless, but the library adds fortnights to any date that looks past, so
# "Tuesday 5 January" read in December becomes Monday 4 January. Its output is
# already wrong by then, so the year is corrected while it reads the page.
FORTNIGHT_ROLLING_MODULES = {"SouthOxfordshireCouncil"}
FORTNIGHT_DAYS = 14


def roll_past_year_forward(iso_date: str, today: str) -> str:
    """Move a date that is over half a year old to the same day next year."""
    value = dt.date.fromisoformat(iso_date)
    if (dt.date.fromisoformat(today) - value).days <= YEAR_ROLLOVER_DAYS:
        return iso_date
    return value.replace(year=value.year + 1).isoformat()


def weekday_year_datetime(stated: Set[dt.date]) -> type:
    """A datetime that picks the year in which a date falls on its stated weekday.

    Every date read this way is added to `stated`.
    """

    class WeekdayYearDatetime(dt.datetime):
        @classmethod
        def strptime(cls, value: str, fmt: str) -> dt.datetime:
            parsed = dt.datetime.strptime(value, fmt)
            if "%A" not in fmt:
                return parsed
            weekday = value.split()[0].lower()
            for year in (parsed.year, parsed.year + 1, parsed.year - 1):
                candidate = parsed.replace(year=year)
                if candidate.strftime("%A").lower() == weekday:
                    stated.add(candidate.date())
                    return candidate
            raise ValueError("No nearby year matches the stated weekday")

    return WeekdayYearDatetime


def is_festive(value: dt.date) -> bool:
    """Same dates as `isFestivePeriod` in validateSchedule.ts."""
    return (value.month, value.day) >= (12, 18) or (value.month, value.day) <= (1, 16)


def is_festive_guess(value: dt.date, stated: Set[dt.date]) -> bool:
    """True for a date the library worked out by adding fortnights to a past one
    around Christmas, when collections do not keep to a fortnight."""
    if value in stated:
        return False
    return is_festive(value) or any(
        is_festive(s) and s < value and (value - s).days % FORTNIGHT_DAYS == 0
        for s in stated
    )


def run_with_stated_years(council_module: Any, run: Callable[[], Any]) -> Any:
    """Run the library with the year fix, and drop dates the council never gave."""
    stated: Set[dt.date] = set()
    original = council_module.datetime
    council_module.datetime = weekday_year_datetime(stated)
    try:
        raw = run()
    finally:
        council_module.datetime = original

    payload = json.loads(raw) if isinstance(raw, str) else raw
    payload["bins"] = [
        entry
        for entry in payload["bins"]
        if not is_festive_guess(
            dt.date.fromisoformat(parse_collection_date(entry["collectionDate"])),
            stated,
        )
    ]
    return payload


def parse_collection_date(raw: str) -> str:
    value = (raw or "").strip()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(value, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    raise ValueError(f"Unsupported collectionDate format: {value!r}")


def normalize_ukbcd_payload(
    raw_output: Any,
    from_date: Optional[str] = None,
    yearless: bool = False,
) -> List[Dict[str, Any]]:
    payload = json.loads(raw_output) if isinstance(raw_output, str) else raw_output
    if not isinstance(payload, dict) or not isinstance(payload.get("bins"), list):
        raise ValueError("Unexpected uk_bin_collection payload shape")

    grouped: Dict[str, set[str]] = {}
    for entry in payload["bins"]:
        if not isinstance(entry, dict):
            continue
        bin_type = str(entry.get("type") or "").strip()
        raw_date = str(entry.get("collectionDate") or "").strip()
        if not bin_type or not raw_date:
            continue
        iso_date = parse_collection_date(raw_date)
        if yearless:
            iso_date = roll_past_year_forward(
                iso_date, from_date or dt.date.today().isoformat()
            )
        if from_date and iso_date < from_date:
            continue
        grouped.setdefault(iso_date, set()).add(bin_type)

    return [
        {
            "collectionDate": date_str,
            "binTypes": sorted(types),
        }
        for date_str, types in sorted(grouped.items())
    ]


def invoke_ukbcd(
    *,
    module: str,
    url: str,
    postcode: Optional[str] = None,
    number: Optional[str] = None,
    uprn: Optional[str] = None,
    skip_get_url: bool = True,
    webdriver_url: Optional[str] = None,
    local_browser: bool = False,
) -> Any:
    from uk_bin_collection.uk_bin_collection.collect_data import (
        UKBinCollectionApp,
        import_council_module,
    )

    cli_args: List[str] = [module, url]
    if postcode:
        cli_args.extend(["--postcode", postcode])
    if number:
        cli_args.extend(["--number", number])
    if uprn:
        cli_args.extend(["--uprn", uprn])
    if skip_get_url:
        cli_args.append("--skip_get_url")
    if webdriver_url:
        cli_args.extend(["--web_driver", webdriver_url, "--headless"])
    elif local_browser:
        cli_args.extend(["--local_browser", "--headless"])

    app = UKBinCollectionApp()
    app.set_args(cli_args)

    # Prevent third-party print() statements from polluting stdout JSON or leaking PII
    captured = io.StringIO()
    with contextlib.redirect_stdout(captured):
        if module in FORTNIGHT_ROLLING_MODULES:
            return run_with_stated_years(import_council_module(module), app.run)
        return app.run()


def run_worker(
    *,
    module: str,
    url: str,
    postcode: Optional[str] = None,
    number: Optional[str] = None,
    uprn: Optional[str] = None,
    skip_get_url: bool = True,
    webdriver_url: Optional[str] = None,
    local_browser: bool = False,
    from_date: Optional[str] = None,
    runner: Callable[..., Any] = invoke_ukbcd,
) -> Dict[str, Any]:
    if module in BLOCKED_MODULES:
        return {
            "ok": False,
            "error": f"Scraping module '{module}' is disabled; use recurrence provider instead.",
            "collections": [],
        }

    try:
        raw = runner(
            module=module,
            url=url,
            postcode=postcode,
            number=number,
            uprn=uprn,
            skip_get_url=skip_get_url,
            webdriver_url=webdriver_url,
            local_browser=local_browser,
        )
        collections = normalize_ukbcd_payload(
            raw, from_date=from_date, yearless=module in YEARLESS_MODULES
        )
        return {
            "ok": True,
            "collections": collections,
        }
    except Exception as exc:
        return {
            "ok": False,
            "error": f"{type(exc).__name__}: {exc}",
            "collections": [],
        }


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Bin Day UKBinCollection worker")
    parser.add_argument("--module", required=True)
    parser.add_argument("--url", required=True)
    parser.add_argument("--postcode")
    parser.add_argument("--number")
    parser.add_argument("--uprn")
    parser.add_argument("--skip-get-url", action="store_true", default=False)
    parser.add_argument("--webdriver-url")
    parser.add_argument("--local-browser", action="store_true", default=False)
    parser.add_argument("--from-date")
    args = parser.parse_args(argv)

    result = run_worker(
        module=args.module,
        url=args.url,
        postcode=args.postcode,
        number=args.number,
        uprn=args.uprn,
        skip_get_url=args.skip_get_url,
        webdriver_url=args.webdriver_url,
        local_browser=args.local_browser,
        from_date=args.from_date,
    )
    sys.stdout.write(json.dumps(result) + "\n")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
