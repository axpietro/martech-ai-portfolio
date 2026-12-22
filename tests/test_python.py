import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent / "scripts"))
from import_ads import normalize, number, to_sql  # noqa: E402
from weekly_report import brl, change  # noqa: E402


@pytest.mark.parametrize("text,value", [("R$ 1.234,56", 1234.56), ("1,234.56", 1234.56), ("4.812", 4812), ("219,40", 219.4), ("10", 10)])
def test_number_formats(text, value):
    assert number(text) == value


def test_normalize_aggregates_and_rejects():
    base = {"Day": "2026-12-01", "Campaign": "abc", "Impr.": "100", "Clicks": "10", "Cost": "5"}
    rows, errors = normalize([base, base, {**base, "Campaign": "x'; drop table"}, {**base, "Clicks": "500"}])
    assert rows == [("2026-12-01", "abc", 200, 20, 10.0)]
    assert len(errors) == 2
    assert "on conflict" in to_sql(rows)


def test_report_formatting():
    assert brl(1234.5) == "R$ 1.234,50"
    assert change(110, 100) == "+10%"
    assert change(5, 0) == "—"
