import pytest

from bocm_consol.enums import OpType as Op
from bocm_consol.refs import parse_path, parse_targets, path_label

A = lambda n: ("article", f"Artículo {n}")


def got(sentence):
    return [(t.op, path_label(t.path)) for t in parse_targets(sentence)]


def test_simple_replace():
    assert got("Se modifica el apartado 1 del artículo 5 que queda redactado de la siguiente manera:") == [
        (Op.REPLACE, "Artículo 5 › apartado 1")]


def test_whole_article():
    assert got("El artículo 20 queda redactado del siguiente modo:") == [(Op.REPLACE, "Artículo 20")]


def test_several_paragraphs_in_one_mention():
    assert got("Los apartados 1, 2, 3 y 5 del artículo 14 quedan redactados del siguiente modo:") == [
        (Op.REPLACE, f"Artículo 14 › apartado {n}") for n in (1, 2, 3, 5)]


def test_add_several_paragraphs():
    assert got("Se añaden los apartados 6, 7 y 8 al artículo 2, que queda redactado de la siguiente manera:") == [
        (Op.ADD, f"Artículo 2 › apartado {n}") for n in (6, 7, 8)]


def test_two_verbs_in_one_sentence():
    assert got("Se modifica el apartado 1 y se añade un apartado 5 al artículo 25, que queda redactado de la siguiente manera:") == [
        (Op.REPLACE, "Artículo 25 › apartado 1"), (Op.ADD, "Artículo 25 › apartado 5")]


def test_letters_attach_to_their_own_paragraph():
    assert got("Se añade una letra c) al apartado 2 y una letra g) al apartado 3 del artículo 28, que queda redactado de la siguiente manera:") == [
        (Op.ADD, "Artículo 28 › apartado 2 › letra c"), (Op.ADD, "Artículo 28 › apartado 3 › letra g")]


def test_provision_container():
    assert got("Se modifica el apartado 4 de la disposición transitoria primera, que queda redactado de la siguiente manera:") == [
        (Op.REPLACE, "Disposición transitoria primera › apartado 4")]


def test_new_article_and_new_paragraph():
    assert got("Se introduce un nuevo artículo 7 bis con la siguiente redacción:") == [(Op.ADD, "Artículo 7 bis")]
    assert got("Se introduce un nuevo apartado 3 en el artículo 13 de la Ley 6/2016, de 24 de noviembre, con la siguiente redacción:") == [
        (Op.ADD, "Artículo 13 › apartado 3")]


def test_article_with_word_apartado_suffix():
    assert got("Se suprimen los puntos 1, 2 y 3, del artículo 13 Dos de la Ley 4/2012, de 4 de julio") == [
        (Op.DELETE, f"Artículo 13 › apartado Dos › punto {n}") for n in (1, 2, 3)]


def test_article_with_letter_suffix_and_lowercase_law():
    assert got("Se deroga el artículo 1 b de la ley 9/2017, en el que se suprimía la tipología") == [
        (Op.REPEAL, "Artículo 1 › letra b")]


def test_same_law_phrase_and_passive_replace():
    assert got("Se modifica el artículo 3 de la misma ley, quedando redactado como sigue:") == [(Op.REPLACE, "Artículo 3")]


def test_repeal_items_from_derogation_lists():
    assert got("Se deroga el apartado 2 de la disposición transitoria segunda de la Ley 5/2016, de 22 de julio") == [
        (Op.REPEAL, "Disposición transitoria segunda › apartado 2")]
    assert got("Se deroga el artículo 22 de la Ley 4/2012, de 4 de julio") == [(Op.REPEAL, "Artículo 22")]


def test_dotted_article_reference():
    assert got("Se modifica el artículo 13.2 de la Ley") == [(Op.REPLACE, "Artículo 13 › apartado 2")]


def test_no_verb_or_no_target():
    assert got("Modificación de la Ley 6/2016, de 24 de noviembre") == []
    assert got("Se modifica la denominación de la tasa") == []


@pytest.mark.parametrize("label", ["Artículo 13 › apartado 2 › letra c", "Disposición final tercera", "Artículo 2 bis"])
def test_path_label_round_trip(label):
    assert path_label(parse_path(label)) == label
