import sqlite3

import pytest

from bocm_consol import db

PUB = ("BOCM-20120615-1", "LEY", "2012-06-15", "2012-06-12", "Ley 2/2012", "new")


def add_ingested(c, pub_id, sha="a"):
    c.execute("INSERT INTO ingested_publication VALUES (?,?,?,NULL)", (pub_id, f"data/raw/{pub_id}.xml", sha * 64))


@pytest.fixture
def conn(tmp_path):
    path = tmp_path / "t.db"
    db.init_db(path)
    c = db.connect(path)
    add_ingested(c, "BOCM-20120615-1")
    add_ingested(c, "BOCM-20261212-1", "b")
    c.execute("INSERT INTO publication VALUES (?,?,?,?,?,?)", PUB)
    c.execute("INSERT INTO publication VALUES (?,?,?,?,?,?)",
              ("BOCM-20261212-1", "", "2026-12-12", None, "Convenio", "ignore"))
    yield c
    c.close()


def test_seven_tables(tmp_path):
    p = tmp_path / "t.db"
    db.init_db(p)
    with db.connect(p) as c:
        names = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert names == {"ingested_publication", "publication", "norm", "unit", "operation", "unit_version", "version_operation"}


def test_init_is_idempotent(tmp_path):
    p = tmp_path / "t.db"
    db.init_db(p)
    with db.connect(p) as c:
        add_ingested(c, "BOCM-20120615-1")
    db.init_db(p)  # no debe borrar nada
    with db.connect(p) as c:
        assert c.execute("SELECT count(*) FROM ingested_publication").fetchone()[0] == 1


def test_example_flow(conn):
    conn.execute("INSERT INTO norm VALUES ('N1','law','2/2012','Dinamización…','BOCM-20120615-1',NULL)")
    conn.execute("INSERT INTO unit VALUES ('u-002','N1','article',NULL,2)")
    conn.execute("INSERT INTO operation VALUES ('op-000','BOCM-20120615-1','(texto original)','create','Ley 2/2012',NULL,'2012-07-15','entry_into_force_clause','DF 7ª','rule','applied',NULL)")
    conn.execute("INSERT INTO unit_version VALUES ('v-001','u-002','Artículo 2','Ámbito de aplicación…','2012-07-15',NULL)")
    conn.execute("INSERT INTO version_operation VALUES ('v-001','op-000')")
    row = conn.execute("""SELECT p.pub_id FROM unit_version v JOIN version_operation vo USING (version_id)
                          JOIN operation o USING (op_id) JOIN publication p ON p.pub_id = o.source_pub_id
                          WHERE v.unit_id='u-002' AND v.valid_from <= '2013-01-01'
                            AND (v.valid_until IS NULL OR v.valid_until >= '2013-01-01')""").fetchone()
    assert row["pub_id"] == "BOCM-20120615-1"


def test_invalid_category_rejected(conn):
    with pytest.raises(sqlite3.IntegrityError):
        add_ingested(conn, "X", "c")
        conn.execute("INSERT INTO publication VALUES ('X','LEY','2020-01-01',NULL,'t','NUEVA')")


def test_norm_base_must_be_new(conn):
    with pytest.raises(sqlite3.DatabaseError, match="base_pub_id"):
        conn.execute("INSERT INTO norm VALUES ('N9','law','9/2026','t','BOCM-20261212-1',NULL)")


def test_foreign_keys_enforced(conn):
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO unit VALUES ('u-1','NOPE','article',NULL,1)")


def test_versions_cannot_overlap(conn):
    conn.execute("INSERT INTO norm VALUES ('N1','law','2/2012','t','BOCM-20120615-1',NULL)")
    conn.execute("INSERT INTO unit VALUES ('u-002','N1','article',NULL,2)")
    conn.execute("INSERT INTO unit_version VALUES ('v-1','u-002','Artículo 2','a','2012-07-15','2012-12-31')")
    conn.execute("INSERT INTO unit_version VALUES ('v-2','u-002','Artículo 2','b','2013-01-01',NULL)")
    with pytest.raises(sqlite3.DatabaseError, match="overlapping"):
        conn.execute("INSERT INTO unit_version VALUES ('v-3','u-002','Artículo 2','c','2012-12-01','2012-12-20')")


def test_publication_requires_ingested_row(conn):
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO publication VALUES ('BOCM-20000101-1','LEY','2000-01-01',NULL,'t','new')")


def test_sha256_must_be_64_chars(conn):
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO ingested_publication VALUES ('Z','f','abc',NULL)")
