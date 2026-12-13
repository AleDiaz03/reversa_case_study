"""Cola de revisión: todo lo dudoso, con su motivo, y avisos al consultar un artículo afectado."""
import csv
from pathlib import Path

import pytest

from bocm_consol import apply, db, pipeline, review

ROOT = Path(__file__).parent.parent


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    path = tmp_path_factory.mktemp("rv") / "t.db"
    result = pipeline.build(path, ROOT / "data" / "raw", pipeline.read_scope(ROOT / "data" / "scope_ids.txt"))
    conn = db.connect(path)
    items = review.build_queue(conn, {op: why for a in result.applied for op, why in a.skipped},
                               {e.pub_id: e.generic_repeals for e in result.extracted})
    yield conn, items
    conn.close()


def test_queue_has_every_pending_operation_with_a_reason(built):
    conn, items = built
    pending = [i for i in items if i.kind == "pending_review"]
    assert len(pending) == conn.execute("SELECT count(*) FROM operation WHERE status = 'pending_review'").fetchone()[0] == 30
    assert all(i.reason and i.reason != "sin nota" for i in pending)


def test_queue_contains_every_kind_of_doubt(built):
    _, items = built
    kinds = {i.kind for i in items}
    assert {"pending_review", "generic_repeal", "source_defect"} <= kinds
    assert [i.target for i in items if i.kind == "source_defect"] == ["Artículo 23"]


def test_clean_operations_are_not_in_the_queue(built):
    _, items = built
    assert not any("Artículo 14" in i.target and i.norm == "Ley 6/2016" for i in items)


def test_csv_roundtrip(built, tmp_path):
    _, items = built
    out = tmp_path / "q.csv"
    review.write_csv(items, out)
    rows = list(csv.DictReader(out.open(encoding="utf-8")))
    assert len(rows) == len(items) and list(rows[0]) == review.COLUMNS


def test_text_at_warns_when_the_article_has_a_pending_operation(built):
    conn, _ = built
    t = apply.text_at(conn, "Ley 4/2012", "13", "2016-01-01")
    assert t.warnings and "puntos" in t.warnings[0]
    assert apply.text_at(conn, "Ley 6/2016", "13", "2023-04-16").warnings == []
