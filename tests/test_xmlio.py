from pathlib import Path

from bocm_consol.xmlio import leer_publicacion

RAW = Path(__file__).parent.parent / "data" / "raw"


def test_lee_ley_2_2012():
    p = leer_publicacion(RAW / "BOCM-20120615-1.xml")
    assert p.id == "BOCM-20120615-1"
    assert p.rango == "LEY"
    assert p.fecha_publicacion == "2012/06/15"
    assert "Ley 2/2012" in p.titulo
    assert len(p.texto) > 10_000


def test_lee_correccion():
    p = leer_publicacion(RAW / "BOCM-20230111-1.xml")
    assert p.rango == "CORRECCIÓN"
    assert "Ley 12/2022" in p.titulo
