from datetime import date
from pathlib import Path

import pytest

from bocm_consol import classify, db, effect, extract, ingest as ing, load
from bocm_consol.enums import EffectType
from bocm_consol.split import split_norm
from bocm_consol.xmlio import leer_publicacion

RAW = Path(__file__).parent.parent / "data" / "raw"
LEY2, LEY8 = "BOCM-20120615-1", "BOCM-20121229-2"


@pytest.fixture
def conn(tmp_path):
    path = tmp_path / "t.db"
    db.init_db(path)
    c = db.connect(path)
    ing.ingest(c, [LEY2, LEY8], RAW, fetch=None)
    classify.classify(c)
    load.load_norm(c, LEY2)
    yield c
    c.close()


def test_segments_pair_instruction_and_quote():
    segs = extract.segments("Se adiciona un nuevo artículo 2 bis:\n“Artículo 2 bis.  Licencias.\nTexto”.\nOtro párrafo")
    assert segs == [("text", "Se adiciona un nuevo artículo 2 bis:"),
                    ("quote", "Artículo 2 bis.  Licencias.\nTexto"), ("text", "Otro párrafo")]


def test_segments_nested_quotes_stay_inside():
    segs = extract.segments("Intro:\n“Dice «a» y “b” luego”.")
    assert [k for k, _ in segs] == ["text", "quote"] and segs[1][1] == "Dice «a» y “b” luego"


def test_ley_8_2012_adds_article_2_bis(conn):
    r = extract.extract(conn, LEY8)
    assert r.status == "extracted" and r.unrecognized == []
    assert r.out_of_scope == 76                      # modifican otras leyes que no están en nuestro alcance
    assert len(r.operations) == 1
    op = conn.execute("SELECT * FROM operation WHERE op_type = 'add'").fetchone()
    assert op["target"] == "Ley 2/2012 › Capítulo II › Artículo 2 bis"
    assert op["source_pub_id"] == LEY8 and op["method"] == "rule" and op["status"] == "applied"
    assert (op["effect_from"], op["effect_type"]) == ("2013-01-01", "entry_into_force_clause")
    assert "1 de enero de 2013" in op["effect_ref"] and "disposición final tercera" in op["effect_ref"].lower()
    assert op["instruction"].startswith("Se adiciona al Capítulo II de la Ley 2/2012")
    assert op["new_text"].startswith("Artículo 2 bis.  Licencias urbanísticas.")
    assert op["new_text"].endswith("regulado en el presente Capítulo de esta ley")


def test_new_text_splits_into_an_article(conn):
    extract.extract(conn, LEY8)
    new = conn.execute("SELECT new_text FROM operation WHERE op_type = 'add'").fetchone()[0]
    node = split_norm(new).nodes[0]
    assert (node.designation, node.heading) == ("Artículo 2 bis", "Licencias urbanísticas")
    assert node.content.endswith("de esta ley")


def test_extract_is_idempotent(conn):
    extract.extract(conn, LEY8)
    assert extract.extract(conn, LEY8).status == "exists"
    assert conn.execute("SELECT count(*) FROM operation WHERE op_type = 'add'").fetchone()[0] == 1


def test_extract_needs_classified_publication(tmp_path):
    path = tmp_path / "t.db"
    db.init_db(path)
    assert extract.extract(db.connect(path), LEY8).status == "error"


def test_scope_filter_skips_unknown_norms(tmp_path):
    path = tmp_path / "t.db"
    db.init_db(path)
    c = db.connect(path)
    ing.ingest(c, [LEY8], RAW, fetch=None)
    classify.classify(c)
    r = extract.extract(c, LEY8)                     # sin la Ley 2/2012 cargada, no hay nada en alcance
    assert r.operations == [] and r.out_of_scope == 77


def test_effect_general_rule_and_exceptions():
    res = split_norm(leer_publicacion(RAW / f"{LEY8}.xml").texto)
    art = lambda n: next(x for x in res.nodes if x.designation == f"Artículo {n}")
    eff, exc = effect.effect_for(res.nodes, date(2012, 12, 29), art(13))
    assert (eff.date, eff.type, exc) == (date(2013, 1, 1), EffectType.ENTRY_INTO_FORCE_CLAUSE, False)
    _, exc6 = effect.effect_for(res.nodes, date(2012, 12, 29), art(6))    # el art. 6 está en el apartado 3
    _, exc11 = effect.effect_for(res.nodes, date(2012, 12, 29), art(11))  # el art. 11 está en el apartado 2
    assert exc6 and exc11


def test_segments_multi_paragraph_quote_is_one_quote():
    segs = extract.segments("Se añade:\n“1.  Uno.\n“2.  Dos.”.\nSiguiente.")
    assert [k for k, _ in segs] == ["text", "quote", "text"]
    assert segs[1][1] == "1.  Uno.\n2.  Dos."


def test_effect_exception_in_the_same_sentence():
    res = split_norm("Artículo 1\nA\nTexto\nDisposición final única\nEntrada en vigor\n"
                     "La presente Ley entrará en vigor el día 1 de enero de 2016, salvo lo previsto en el artículo 2.Seis, "
                     "que tendrá efectos desde el 27 de junio de 2015 y lo dispuesto en el artículo 8, que producirá efectos el 30 de junio de 2016.")
    nodes = res.nodes
    mk = lambda n: type(nodes[0])(99, nodes[0].unit_type, f"Artículo {n}", None, 1)
    for n, expected in (("21", False), ("2", True), ("8", True), ("30", False), ("20", False)):
        eff, exc = effect.effect_for(nodes, date(2015, 12, 31), mk(n))
        assert (eff.date, exc) == (date(2016, 1, 1), expected), n
