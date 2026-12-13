"""Aplicador: reproduce las operaciones y responde «texto de un artículo en una fecha, y de dónde sale»."""
from pathlib import Path

import pytest

from bocm_consol import apply, db, pipeline

ROOT = Path(__file__).parent.parent


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    path = tmp_path_factory.mktemp("apply") / "t.db"
    result = pipeline.build(path, ROOT / "data" / "raw", pipeline.read_scope(ROOT / "data" / "scope_ids.txt"))
    conn = db.connect(path)
    yield result, conn
    conn.close()


def test_every_applied_operation_of_the_amending_laws_is_replayed(built):
    result, _ = built
    by_norm = {a.norm_id: a for a in result.applied}
    assert by_norm["law-6-2016"].applied == 18 and by_norm["law-6-2016"].skipped == []
    for n in ("law-2-2012", "law-4-2012", "law-5-2016", "law-1-2015", "law-9-2017"):
        assert by_norm[n].skipped == [], n


def test_new_article_exists_only_from_its_effect_date(built):
    _, conn = built
    assert apply.text_at(conn, "Ley 2/2012", "2 bis", "2012-12-31") is None
    r = apply.text_at(conn, "Ley 2/2012", "2 bis", "2013-01-01")
    assert r.text.startswith("Artículo 2 bis.  Licencias urbanísticas")
    assert [s.pub_id for s in r.sources] == ["BOCM-20121229-2"]


def test_new_article_goes_first_in_the_chapter_it_was_added_to(built):
    _, conn = built
    rows = conn.execute("SELECT v.designation, u.position, u.parent_id FROM unit u JOIN unit_version v USING (unit_id) "
                        "WHERE u.norm_id = 'law-2-2012' AND u.unit_type = 'article' ORDER BY u.parent_id, u.position").fetchall()
    new = next(r for r in rows if r["designation"] == "Artículo 2 bis")
    chapter = conn.execute("SELECT v.designation FROM unit_version v WHERE v.unit_id = ?", (new["parent_id"],)).fetchone()[0]
    assert chapter == "Capítulo II"
    siblings = [r for r in rows if r["parent_id"] == new["parent_id"]]
    assert siblings[0]["designation"] == "Artículo 2 bis" and siblings[1]["designation"] == "Artículo 3"


def test_repealed_article_disappears_the_day_it_takes_effect(built):
    _, conn = built
    assert apply.text_at(conn, "Ley 4/2012", "22", "2022-12-22") is not None
    assert apply.text_at(conn, "Ley 4/2012", "22", "2022-12-23") is None


def test_added_paragraph_appears_and_provenance_lists_every_publication(built):
    _, conn = built
    before = apply.text_at(conn, "Ley 6/2016", "13", "2023-04-15")
    after = apply.text_at(conn, "Ley 6/2016", "13", "2023-04-16")
    assert "3.  Quienes ejerzan con niños" not in before.text and "3.  Quienes ejerzan con niños" in after.text
    assert {s.pub_id for s in before.sources} == {"BOCM-20161215-1", "BOCM-20221222-1"}
    assert {s.pub_id for s in after.sources} == {"BOCM-20161215-1", "BOCM-20221222-1", "BOCM-20230327-1"}


def test_replace_swaps_the_text_and_keeps_the_rest(built):
    _, conn = built
    old = apply.text_at(conn, "Ley 6/2016", "13", "2022-12-22").text
    new = apply.text_at(conn, "Ley 6/2016", "13", "2022-12-23").text
    assert old != new
    assert old.splitlines()[:2] == new.splitlines()[:2]          # el artículo y su apartado 1 no cambian


def test_as_of_ignores_publications_after_that_day(built):
    _, conn = built
    known = apply.text_at(conn, "Ley 6/2016", "13", "2023-04-16", as_of="2023-01-01")
    assert "3.  Quienes ejerzan con niños" not in known.text            # la Ley 4/2023 aún no se había publicado
    assert apply.text_at(conn, "Ley 6/2016", "13", "2023-04-16").text != known.text
    # as_of no modifica la base de datos
    assert "3.  Quienes ejerzan con niños" in apply.text_at(conn, "Ley 6/2016", "13", "2023-04-16").text


def test_applying_twice_gives_the_same_versions(built):
    _, conn = built
    snap = lambda: conn.execute("SELECT version_id, designation, content, valid_from, valid_until FROM unit_version "
                                "ORDER BY version_id").fetchall()
    first = [tuple(r) for r in snap()]
    apply.apply_all(conn)
    assert [tuple(r) for r in snap()] == first


def test_every_version_is_linked_to_an_operation(built):
    _, conn = built
    assert conn.execute("SELECT count(*) FROM unit_version v WHERE NOT EXISTS "
                        "(SELECT 1 FROM version_operation vo WHERE vo.version_id = v.version_id)").fetchone()[0] == 0


def test_ambiguous_corrections_stay_in_review_and_unambiguous_ones_apply(built):
    result, conn = built
    a = next(x for x in result.applied if x.norm_id == "law-12-2022")
    assert a.applied == 9 and a.skipped == []
    # una corrección sin conflicto cambia la numeración de forma retroactiva (versión única desde el principio)
    row = conn.execute("SELECT v.designation, v.valid_from FROM unit u JOIN unit_version v USING (unit_id) "
                       "WHERE u.norm_id = 'law-12-2022' AND v.version_id IN (SELECT version_id FROM version_operation "
                       "WHERE op_id = 'op-BOCM-20230111-1-002')").fetchone()
    assert row["designation"] == "3" and row["valid_from"] == "2023-01-11"


def test_two_corrections_on_the_same_unit_are_both_skipped(built):
    _, conn = built
    conn.execute("UPDATE operation SET status = 'applied' WHERE op_type = 'correct' AND note LIKE '%después de%'")
    try:
        rep = apply.apply_norm(conn, "law-12-2022")
        assert len(rep.skipped) == 8 and all("misma unidad" in why for _, why in rep.skipped)
    finally:
        conn.execute("UPDATE operation SET status = 'pending_review' WHERE op_type = 'correct' AND note LIKE '%después de%'")
        apply.apply_norm(conn, "law-12-2022")


def test_new_article_is_placed_between_its_neighbours_without_touching_them(built):
    _, conn = built
    rows = conn.execute("SELECT v.designation, u.position, u.parent_id FROM unit u JOIN unit_version v USING (unit_id) "
                        "WHERE u.norm_id = 'law-1-2015' AND u.unit_type = 'article' ORDER BY u.parent_id, u.position").fetchall()
    names = [r["designation"] for r in rows]
    i = names.index("Artículo 7 bis")
    assert names[i - 1] == "Artículo 7" and names[i + 1] == "Artículo 8"
    assert rows[i - 1]["position"] < rows[i]["position"] < rows[i + 1]["position"]
    assert rows[i - 1]["position"] % 1000 == 0 and rows[i + 1]["position"] % 1000 == 0      # los vecinos siguen igual
