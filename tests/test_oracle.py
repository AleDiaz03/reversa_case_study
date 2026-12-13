"""Prueba de extremo a extremo: reconstruye la base de datos desde los XML guardados y la compara con lo esperado.

Lo esperado sale de las anotaciones del BOE consolidado (guardadas en data/boe/): qué actos modifican cada ley, qué
artículos tocan y desde qué fecha. El BOE solo comprueba; el sistema nunca lo usa para producir resultados.
"""
from pathlib import Path

import pytest

from bocm_consol import db, pipeline, verify

ROOT = Path(__file__).parent.parent
L2, L4, L5, L6, L1, L9 = ("Ley 2/2012", "Ley 4/2012", "Ley 5/2016", "Ley 6/2016", "Ley 1/2015", "Ley 9/2017")

# (acto, operación, destino, fecha de efecto)
EXPECTED = [
    ("20121229-2", "add", f"{L2} › Capítulo II › Artículo 2 bis", "2013-01-01"),
    *[("20151231-1", "delete", f"{L4} › Artículo 13 › apartado Dos › punto {n}", "2016-01-01") for n in (1, 2, 3)],
    *[("20190306-1", "replace", f"{L6} › Artículo 14 › apartado {n}", "2019-03-07") for n in (1, 2, 3, 5)],
    ("20190306-1", "replace", f"{L6} › Artículo 20", "2019-03-07"),
    ("20190306-1", "replace", f"{L6} › Disposición adicional segunda › apartado 2", "2019-03-07"),
    *[("20221222-1", "add", f"{L6} › Artículo 2 › apartado {n}", "2022-12-23") for n in (6, 7, 8)],
    ("20221222-1", "replace", f"{L6} › Artículo 5 › apartado 1", "2022-12-23"),
    ("20221222-1", "replace", f"{L6} › Artículo 13 › apartado 2", "2022-12-23"),
    ("20221222-1", "replace", f"{L6} › Artículo 25 › apartado 1", "2022-12-23"),
    ("20221222-1", "add", f"{L6} › Artículo 25 › apartado 5", "2022-12-23"),
    ("20221222-1", "replace", f"{L6} › Artículo 27 › apartado 1", "2022-12-23"),
    ("20221222-1", "add", f"{L6} › Artículo 28 › apartado 2 › letra c", "2022-12-23"),
    ("20221222-1", "add", f"{L6} › Artículo 28 › apartado 3 › letra g", "2022-12-23"),
    ("20221222-1", "replace", f"{L6} › Disposición transitoria primera › apartado 4", "2022-12-23"),
    ("20221222-1", "repeal", f"{L5} › Disposición transitoria segunda › apartado 2", "2022-12-23"),
    ("20221222-1", "repeal", f"{L4} › Artículo 22", "2022-12-23"),
    ("20230327-1", "add", f"{L6} › Artículo 13 › apartado 3", "2023-04-16"),
    ("20230327-1", "add", f"{L1} › Artículo 7 bis", "2023-04-16"),
    ("20241227-1", "repeal", f"{L9} › Artículo 1 › letra b", "2024-12-28"),
    ("20241227-1", "replace", f"{L9} › Artículo 3", "2024-12-28"),
]


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    path = tmp_path_factory.mktemp("oracle") / "t.db"
    result = pipeline.build(path, ROOT / "data" / "raw", pipeline.read_scope(ROOT / "data" / "scope_ids.txt"))
    conn = db.connect(path)
    yield result, conn
    conn.close()


def test_nothing_fails_or_is_left_unrecognized(built):
    result, _ = built
    assert result.problems == 0
    assert [u for e in result.extracted for u in e.unrecognized] == []


def test_the_seven_laws_are_loaded(built):
    result, conn = built
    assert sorted(r["norm_id"] for r in conn.execute("SELECT norm_id FROM norm")) == [
        "law-1-2015", "law-12-2022", "law-2-2012", "law-4-2012", "law-5-2016", "law-6-2016", "law-9-2017"]
    assert all(l.status == "loaded" for l in result.loaded)


def test_every_expected_operation_is_extracted_and_nothing_else(built):
    _, conn = built
    got = sorted((r["source_pub_id"][-10:], r["op_type"], r["target"], r["effect_from"]) for r in conn.execute(
        "SELECT * FROM operation WHERE op_type NOT IN ('create', 'correct')"))
    assert got == sorted(EXPECTED)


def test_only_the_unnumbered_points_need_review(built):
    _, conn = built
    review = [r["target"] for r in conn.execute(
        "SELECT target FROM operation WHERE status = 'pending_review' AND op_type NOT IN ('create', 'correct') ORDER BY op_id")]
    assert review == [f"{L4} › Artículo 13 › apartado Dos › punto {n}" for n in (1, 2, 3)]
    note = conn.execute("SELECT note FROM operation WHERE target LIKE '%punto 1'").fetchone()[0]
    assert "no llevan número" in note


def test_deferred_unit_of_the_base_law(built):
    _, conn = built
    row = conn.execute("SELECT v.valid_from FROM unit u JOIN unit_version v USING (unit_id) "
                       "WHERE u.norm_id = 'law-4-2012' AND v.designation = 'Disposición adicional tercera'").fetchone()
    assert row[0] == "2013-01-01"
    assert conn.execute("SELECT count(*) FROM unit_version v JOIN unit u USING (unit_id) "
                        "WHERE u.norm_id = 'law-4-2012' AND v.valid_from = '2012-07-10'").fetchone()[0] == 159


def test_corrections_are_retroactive_and_keep_their_source(built):
    _, conn = built
    rows = conn.execute("SELECT source_pub_id, effect_from, effect_type FROM operation WHERE op_type = 'correct'").fetchall()
    assert len(rows) == 36
    assert {(r["effect_from"], r["effect_type"]) for r in rows} == {("2023-01-11", "retroactive")}
    assert {r["source_pub_id"] for r in rows} == {"BOCM-20230111-1", "BOCM-20230112-1"}


def test_matches_the_boe_oracle(built):
    _, conn = built
    reports = verify.verify(conn, ROOT / "data" / "boe")
    assert len(reports) == 7
    for r in reports:
        assert r.dates_ok, (r.norm_id, r.boe_dates, r.our_dates)
        assert r.targets_ok, (r.norm_id, r.boe_targets, r.our_targets)
        assert r.text_missing == [], r.text_missing
    assert sum(r.text_checked for r in reports) == 21


def test_scope_file_sections():
    scope = pipeline.read_scope(ROOT / "data" / "scope_ids.txt")
    assert len(scope.base) == 7 and len(scope.acts) == 8 and "BOCM-20120615-1" in scope.base
