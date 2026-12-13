"""Verificación de texto completo contra el BOE: artículo por artículo y versión por versión."""
from pathlib import Path

import pytest

from bocm_consol import db, pipeline, verify

ROOT = Path(__file__).parent.parent


@pytest.fixture(scope="module")
def reports(tmp_path_factory):
    path = tmp_path_factory.mktemp("vt") / "t.db"
    result = pipeline.build(path, ROOT / "data" / "raw", pipeline.read_scope(ROOT / "data" / "scope_ids.txt"))
    skipped = {op for a in result.applied for op, _ in a.skipped}
    conn = db.connect(path)
    yield {r.norm_id: r for r in verify.verify_text(conn, ROOT / "data" / "boe", skipped)}
    conn.close()


def test_no_unexplained_difference_with_the_boe(reports):
    """Todo lo que difiere del BOE está en la cola de revisión o es un defecto documentado de la fuente."""
    bad = [(d.norm_id, d.unit, d.on, d.kind, d.detail) for r in reports.values() for d in r.divergences
           if d.kind in ("text", "missing")]
    assert bad == []


def test_laws_without_review_items_match_the_boe_exactly(reports):
    for norm in ("law-2-2012", "law-5-2016", "law-6-2016", "law-1-2015", "law-9-2017"):
        r = reports[norm]
        assert r.divergences == [] and r.exact + r.expected == r.checked, norm


def test_checked_totals(reports):
    assert sum(r.checked for r in reports.values()) == 283
    assert sum(r.exact for r in reports.values()) == 270
    assert sum(r.expected for r in reports.values()) == 1


def test_known_divergences_are_exactly_the_items_under_review(reports):
    known = sorted((d.norm_id, d.unit) for r in reports.values() for d in r.divergences if d.kind == "known")
    assert ("law-4-2012", "Artículo 13") in known                       # los «puntos» sin numerar
    assert {u for n, u in known if n == "law-12-2022"} == {"Artículo 2", "Artículo 5", "Artículo 10", "Artículo 11",
        "Artículo 15", "Artículo 69", "Artículo 70", "Artículo 84", "Artículo 89", "Artículo 105"}


def test_source_defect_is_reported_not_hidden(reports):
    d = [x for x in reports["law-4-2012"].divergences if x.kind == "source_defect"]
    assert [x.unit for x in d] == ["Artículo 23"] and "«<»" in d[0].detail


def test_boe_notes_and_repealed_markers_are_not_legal_text():
    xml = ('<p class="parrafo">1. Texto.</p><p class="parrafo"><strong>(Derogado).</strong></p>'
           '<blockquote><p class="nota_pie">Se añade por la Ley X.</p></blockquote>'
           '<p class="parrafo">Téngase en cuenta que algo.</p>')
    assert verify.boe_text(xml) == "1. Texto."
