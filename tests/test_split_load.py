from collections import Counter
from datetime import date
from pathlib import Path

import pytest

from bocm_consol import classify, db, effect, ingest as ing, load
from bocm_consol.enums import EffectType
from bocm_consol.split import split_norm
from bocm_consol.xmlio import leer_publicacion

RAW = Path(__file__).parent.parent / "data" / "raw"
LEY2 = "BOCM-20120615-1"


@pytest.fixture(scope="module")
def ley2():
    return split_norm(leer_publicacion(RAW / f"{LEY2}.xml").texto)


def by_designation(res, d):
    return next(n for n in res.nodes if n.designation == d)


def children(res, node):
    return [n for n in res.nodes if n.parent == node.idx]


def test_counts_ley_2_2012(ley2):
    c = Counter(n.unit_type.value for n in ley2.nodes)
    assert c == {"chapter": 4, "article": 10, "paragraph": 18, "letter": 19, "additional_provision": 3,
                 "transitional_provision": 1, "repealing_provision": 1, "final_provision": 7, "annex": 1}
    assert ley2.warnings == []


def test_article_titles_and_parents(ley2):
    art2 = by_designation(ley2, "Artículo 2")
    assert art2.heading == "Ámbito de aplicación"
    assert ley2.nodes[art2.parent].designation == "Capítulo I"
    assert [p.designation for p in children(ley2, art2)] == ["1", "2"]


def test_letters_hang_from_the_right_parent(ley2):
    art3 = by_designation(ley2, "Artículo 3")           # letras directamente bajo el artículo
    assert [n.designation for n in children(ley2, art3)] == ["a", "b", "c"]
    art8 = by_designation(ley2, "Artículo 8")           # letras bajo cada apartado
    ap = {p.designation: [n.designation for n in children(ley2, p)] for p in children(ley2, art8)}
    assert ap == {"1": [], "2": ["a", "b", "c", "d"], "3": ["a", "b", "c", "d", "e"], "4": ["a", "b"]}


def test_quoted_text_in_a_final_provision_is_not_split(ley2):
    df3 = by_designation(ley2, "Disposición final tercera")
    kids = children(ley2, df3)                            # «Uno… Cuatro»: apartados de la propia disposición
    assert [k.designation for k in kids] == ["Uno", "Dos", "Tres", "Cuatro"]
    assert all(children(ley2, k) == [] for k in kids)      # los apartados entre « » son de OTRA ley: no se trocean
    assert "Las Corporaciones Locales serán competentes" in kids[-1].content


def test_signature_is_dropped_and_annex_kept(ley2):
    assert "Por tanto, ordeno" not in "".join(n.content for n in ley2.nodes)
    assert "GRUPO 975" in by_designation(ley2, "Anexo").content


def test_paragraph_numbers_must_be_sequential():
    r = split_norm("Artículo 1\nObjeto\n1.  Uno.\n3.  Esto no es el apartado 3, es texto.\n2.  Dos.")
    art = r.nodes[0]
    assert [n.designation for n in r.nodes if n.parent == art.idx] == ["1", "2"]
    assert "Esto no es el apartado 3" in r.nodes[1].content


def test_entry_into_force_patterns():
    d = date(2012, 6, 15)
    assert effect.entry_into_force("entrará en vigor al mes de su publicación", d).date == date(2012, 7, 15)
    assert effect.entry_into_force("al mes de su publicación", date(2012, 12, 31)).date == date(2013, 1, 31)
    assert effect.entry_into_force("al mes de su publicación", date(2013, 1, 31)).date == date(2013, 2, 28)
    assert effect.entry_into_force("el día siguiente al de su publicación", d).date == date(2012, 6, 16)
    assert effect.entry_into_force("el mismo día de su publicación", d).date == d
    assert effect.entry_into_force("a los veinte días de su publicación", d).date == date(2012, 7, 5)
    assert effect.entry_into_force("a los seis meses de su publicación", d).date == date(2012, 12, 15)
    assert effect.entry_into_force("entrará en vigor el día uno de enero de 2012", d).date == date(2012, 1, 1)
    assert effect.entry_into_force("a los veinte", d).type == EffectType.UNKNOWN


@pytest.fixture
def conn(tmp_path):
    path = tmp_path / "t.db"
    db.init_db(path)
    c = db.connect(path)
    ing.ingest(c, [LEY2], RAW, fetch=None)
    classify.classify(c)
    yield c
    c.close()


def test_load_norm_writes_everything(conn):
    r = load.load_norm(conn, LEY2)
    assert (r.status, r.norm_id, r.units) == ("loaded", "law-2-2012", 64)
    q = lambda sql: conn.execute(sql).fetchall()
    assert q("SELECT count(*) FROM unit")[0][0] == q("SELECT count(*) FROM unit_version")[0][0] == 64
    op = q("SELECT * FROM operation")[0]
    assert (op["op_type"], op["effect_from"], op["effect_type"], op["status"]) == ("create", "2012-07-15", "entry_into_force_clause", "applied")
    v = q("SELECT designation, valid_from, valid_until FROM unit_version v JOIN unit USING (unit_id) WHERE designation = 'Artículo 2'")[0]
    assert (v["valid_from"], v["valid_until"]) == ("2012-07-15", None)
    # procedencia: versión → operación → publicación
    src = q("SELECT DISTINCT o.source_pub_id FROM version_operation vo JOIN operation o USING (op_id)")
    assert [r[0] for r in src] == [LEY2]


def test_load_norm_is_idempotent(conn):
    load.load_norm(conn, LEY2)
    assert load.load_norm(conn, LEY2).status == "exists"
    assert conn.execute("SELECT count(*) FROM unit").fetchone()[0] == 64


def test_load_requires_classified_publication(tmp_path):
    path = tmp_path / "t.db"
    db.init_db(path)
    c = db.connect(path)
    assert load.load_norm(c, LEY2).status == "error"


def test_multi_paragraph_quote_opens_each_paragraph_but_closes_once():
    text = ("Artículo 1\nObjeto\nSe añade:\n“1.  Primero.\n“2.  Segundo.\n“3.  Tercero.”.\nArtículo 2\nOtro\nTexto")
    r = split_norm(text)
    assert [n.designation for n in r.nodes if n.unit_type.value == "article"] == ["Artículo 1", "Artículo 2"]
    assert r.warnings == []


def test_single_article_law():
    r = split_norm("Artículo único\nModificación de la Ley 9/2010\nSe modifica el artículo 3.")
    assert [(n.designation, n.heading) for n in r.nodes] == [("Artículo único", "Modificación de la Ley 9/2010")]


def test_guillemet_quotes_and_word_numbered_articles():
    text = ("ÍNDICE\nArtículo uno.  Modificación de la Ley 9/1990\nEXPOSICIÓN DE MOTIVOS\nTexto del preámbulo.\n"
            "Artículo uno.  Modificación de la Ley 9/1990\nSe añade:\n«Artículo 5.  Nuevo.\nArtículo 6.  Otro.»\n"
            "Artículo dos.  Modificación de la Ley 2/1991\nSe suprime el artículo 3.")
    r = split_norm(text)
    assert [(n.designation, n.heading) for n in r.nodes] == [
        ("Artículo uno", "Modificación de la Ley 9/1990"), ("Artículo dos", "Modificación de la Ley 2/1991")]


def test_preamble_after_index_is_used_as_start():
    text = "PREÁMBULO\nTÍTULO I\nÍndice\nArtículo 1\nEn el índice.\nPREÁMBULO\nTexto.\nArtículo 1\nObjeto\nCuerpo."
    r = split_norm(text)
    assert [n.designation for n in r.nodes] == ["Artículo 1"] and r.nodes[0].heading == "Objeto"


def test_provision_with_inline_title():
    r = split_norm("Artículo 1\nObjeto\nTexto.\nDisposición Final Décima. Entrada en vigor.\nEntra al día siguiente.")
    prov = r.nodes[1]
    assert (prov.designation, prov.heading) == ("Disposición final décima", "Entrada en vigor")


def test_unclosed_quote_does_not_swallow_following_provisions():
    text = ("Artículo 1\nObjeto\nSe añade:\n“Texto con “comilla suelta sin cerrar.\n"
            "DISPOSICIÓN FINAL PRIMERA\nDesarrollo\nSe autoriza.")
    r = split_norm(text)
    assert [n.designation for n in r.nodes] == ["Artículo 1", "Disposición final primera"]


def test_prose_starting_with_articulo_is_not_a_heading():
    r = split_norm("Artículo 1\nObjeto\nArtículo 4 de la presente ley se aplicará siempre.")
    assert len(r.nodes) == 1 and "se aplicará siempre" in r.nodes[0].content


def test_word_numbered_paragraphs():
    r = split_norm("Artículo único\nModificación\nUno.  Se modifica A.\nDos.  Se modifica B.\nTreinta y ocho.  X.")
    art = r.nodes[0]
    assert [n.designation for n in r.nodes if n.parent == art.idx] == ["Uno", "Dos"]   # «Treinta y ocho» no es el 3
    assert r.nodes[1].content == "Se modifica A."


def test_word_to_int():
    from bocm_consol.split import word_to_int
    assert [word_to_int(w) for w in ("uno", "Treinta y ocho", "veintiuno", "noventa", "cien")] == [1, 38, 21, 90, None]
