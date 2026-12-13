import json
import shutil
from pathlib import Path

import pytest

from bocm_consol import db, ingest as ing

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
    yield conn, raw
    conn.close()


def count(conn):
    return conn.execute("SELECT count(*) FROM ingested_publication").fetchone()[0]


def test_url():
    assert ing.xml_url(A) == "https://www.bocm.es/boletin/CM_Orden_BOCM/2012/06/15/BOCM-20120615-1.xml"
    with pytest.raises(ValueError):
        ing.xml_url("../etc/passwd")


def test_registers_existing_files_offline(env):
    conn, raw = env
    res = ing.ingest(conn, [A, B], raw, fetch=None)
    assert [r.status for r in res] == ["registered", "registered"]
    row = conn.execute("SELECT * FROM ingested_publication WHERE pub_id = ?", (A,)).fetchone()
    assert len(row["sha256"]) == 64 and row["fetched_at"] is None
    assert row["file_path"].endswith(f"{A}.xml")
    assert conn.execute("SELECT count(*) FROM publication").fetchone()[0] == 0  # la ingesta no clasifica


def test_idempotent(env):
    conn, raw = env
    ing.ingest(conn, [A, B], raw, fetch=None)
    res = ing.ingest(conn, [A, B, A], raw, fetch=None)  # repetido y con duplicado en la lista
    assert [r.status for r in res] == ["unchanged", "unchanged"]
    assert count(conn) == 2


def test_modified_file_is_detected_not_overwritten(env):
    conn, raw = env
    ing.ingest(conn, [A], raw, fetch=None)
    (raw / f"{A}.xml").write_bytes((raw / f"{A}.xml").read_bytes() + b"\n<!-- alterado -->")
    [r] = ing.ingest(conn, [A], raw, fetch=None)
    assert r.status == "changed" and not r.ok
    assert count(conn) == 1


def test_downloads_missing_file(env):
    conn, raw = env
    missing = "BOCM-20121229-2"
    calls = []

    def fake(url):
        calls.append(url)
        return (REAL / f"{missing}.xml").read_bytes()

    [r] = ing.ingest(conn, [missing], raw, fetch=fake)
    assert r.status == "downloaded"
    assert calls == [ing.xml_url(missing)]
    assert (raw / f"{missing}.xml").read_bytes() == (REAL / f"{missing}.xml").read_bytes()
    [r2] = ing.ingest(conn, [missing], raw, fetch=fake)  # ya existe: no vuelve a descargar
    assert r2.status == "unchanged" and len(calls) == 1
    manifest = json.loads((raw / "manifest.json").read_text())
    assert manifest[missing]["fetched_at"] and manifest[missing]["sha256"]
    assert conn.execute("SELECT fetched_at FROM ingested_publication WHERE pub_id=?", (missing,)).fetchone()[0]


def test_offline_missing(env):
    conn, raw = env
    [r] = ing.ingest(conn, ["BOCM-20121229-2"], raw, fetch=None)
    assert r.status == "missing" and count(conn) == 0


def test_rejects_non_bocm_response(env):
    conn, raw = env
    [r] = ing.ingest(conn, ["BOCM-20261212-27"], raw, fetch=lambda u: b"<!DOCTYPE html><html><body>404</body></html>")
    assert r.status == "error"
    assert not (raw / "BOCM-20261212-27.xml").exists() and count(conn) == 0


def test_rejects_mismatched_id(env):
    conn, raw = env
    [r] = ing.ingest(conn, ["BOCM-20121229-2"], raw, fetch=lambda u: (REAL / f"{A}.xml").read_bytes())
    assert r.status == "error" and "BOCM-20120615-1" in r.detail


def test_fetch_error_is_reported(env):
    conn, raw = env

    def boom(url):
        raise ing.FetchError("HTTP 404")

    [r] = ing.ingest(conn, ["BOCM-20261212-27"], raw, fetch=boom)
    assert r.status == "error"


def test_polite_fetcher_waits_between_requests():
    class Resp:
        status_code = 200
        content = b"<documento/>"

    class Client:
        def get(self, url):
            return Resp()

    t = {"now": 0.0}
    sleeps = []
    f = ing.PoliteFetcher(10.0, client=Client(), clock=lambda: t["now"], sleep=lambda s: (sleeps.append(s), t.__setitem__("now", t["now"] + s)))
    f("u1")
    t["now"] += 3          # pasan 3 s desde la primera petición
    f("u2")
    assert sleeps == [pytest.approx(7.0)]


def test_manifest_has_no_machine_specific_paths(tmp_path):
    """El manifiesto va al repositorio: guarda nombres de archivo, nunca rutas absolutas del ordenador de quien lo generó."""
    from bocm_consol import db as _db
    raw = tmp_path / "raw"
    raw.mkdir()
    src = next((Path(__file__).parent.parent / "data" / "raw").glob("BOCM-*.xml"))
    (raw / src.name).write_bytes(src.read_bytes())
    _db.init_db(tmp_path / "t.db")
    with _db.connect(tmp_path / "t.db") as conn:
        ing.ingest(conn, [src.stem], raw, None)
    entry = json.loads((raw / "manifest.json").read_text())[src.stem]
    assert entry["file"] == src.name and str(tmp_path) not in json.dumps(entry)
