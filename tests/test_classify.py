import shutil
from pathlib import Path

import pytest

from bocm_consol import classify as cl, db, ingest as ing

REAL = Path(__file__).parent.parent / "data" / "raw"
A, B = "BOCM-20120615-1", "BOCM-20230111-1"


@pytest.fixture
def env(tmp_path):
    raw = tmp_path / "raw"
    raw.mkdir()
    for pid in (A, B):
        shutil.copy(REAL / f"{pid}.xml", raw / f"{pid}.xml")
    path = tmp_path / "t.db"
    db.init_db(path)
    conn = db.connect(path)
    ing.ingest(conn, [A, B], raw, fetch=None)
    yield conn, raw
    conn.close()


def test_classify_promotes_ingested(env):
    conn, _ = env
    res = cl.classify(conn)
    assert {r.pub_id: r.category for r in res} == {A: "new", B: "correction"}
    row = conn.execute("SELECT * FROM publication WHERE pub_id = ?", (A,)).fetchone()
    assert row["doc_type"] == "LEY" and row["date_published"] == "2012-06-15" and row["date_signed"] == "2012-06-12"
    assert row["title"].startswith("Ley 2/2012, de 12 de junio")


def test_classify_is_idempotent(env):
    conn, _ = env
    cl.classify(conn)
    assert cl.classify(conn) == []
    assert conn.execute("SELECT count(*) FROM publication").fetchone()[0] == 2


def test_classify_detects_altered_file(env):
    conn, raw = env
    (raw / f"{A}.xml").write_bytes((raw / f"{A}.xml").read_bytes() + b"<!-- x -->")
    res = {r.pub_id: r for r in cl.classify(conn)}
    assert res[A].category is None and "huella" in res[A].error
    assert res[B].category == "correction"


def test_provisional_categories():
    assert cl.provisional_category("LEY").value == "new"
    assert cl.provisional_category("CORRECCIÓN").value == "correction"
    assert cl.provisional_category("").value == "ignore"
    assert cl.provisional_category("CONVENIO").value == "ignore"
