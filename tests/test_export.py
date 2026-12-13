"""Exportación a results/: los archivos que se entregan."""
import csv
import json
from pathlib import Path

import pytest

from bocm_consol import db, export, pipeline

ROOT = Path(__file__).parent.parent


@pytest.fixture(scope="module")
def out(tmp_path_factory):
    d = tmp_path_factory.mktemp("exp")
    result = pipeline.build(d / "t.db", ROOT / "data" / "raw", pipeline.read_scope(ROOT / "data" / "scope_ids.txt"))
    conn = db.connect(d / "t.db")
    summary = export.export(conn, d / "results", ROOT / "data" / "boe", {op for a in result.applied for op, _ in a.skipped})
    conn.close()
    return d / "results", summary


def test_one_json_and_one_markdown_per_norm(out):
    path, _ = out
    assert sorted(p.name for p in (path / "norms").glob("*.json")) == [
        f"law-{n}.json" for n in ("1-2015", "12-2022", "2-2012", "4-2012", "5-2016", "6-2016", "9-2017")]
    assert len(list((path / "norms").glob("*.md"))) == 7


def test_json_has_history_and_sources(out):
    path, _ = out
    norm = json.loads((path / "norms" / "law-6-2016.json").read_text(encoding="utf-8"))
    art = next(a for a in norm["articles"] if a["name"] == "Artículo 13")
    assert [p["from_"] for p in art["points"]] == ["2017-06-15", "2022-12-23", "2023-04-16"]
    assert all(p["sources"] for p in art["points"])


def test_markdown_is_readable_and_marks_review(out):
    path, _ = out
    md = (path / "norms" / "law-4-2012.md").read_text(encoding="utf-8")
    assert "## Artículo 13" in md and "por revisar" in md and "⚠ Pendiente de revisión" in md
    assert "ya suprimido" in md                                              # artículo 22, derogado


def test_verification_csv_has_no_unexplained_difference(out):
    path, _ = out
    rows = list(csv.DictReader((path / "verification.csv").open(encoding="utf-8")))
    assert {r["result"] for r in rows} <= {"ok", "known", "source_defect"}
    assert {r["check"] for r in rows} == {"change_dates", "modified_articles", "new_text", "full_text"}


def test_summary(out):
    _, s = out
    assert s["norms"] == 7 and s["full_text_comparisons"] == 283 and s["full_text_identical"] == 271
    assert s["verification_failures"] == 0 and s["in_review"] == 30
