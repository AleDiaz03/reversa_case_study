"""Lectura segura de publicaciones BOCM en XML (los archivos descargados no son de confianza)."""
from pathlib import Path

from lxml import etree
from pydantic import BaseModel

# Sin entidades externas, sin DTD y sin red: solo parseamos el texto.
_PARSER = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False, huge_tree=False)


class Publicacion(BaseModel):
    id: str
    rango: str
    fecha_publicacion: str
    fecha_disposicion: str
    titulo: str
    texto: str


def _t(root: etree._Element, tag: str) -> str:
    el = root.find(f".//{tag}")
    return " ".join((el.text or "").split()) if el is not None else ""


def parse_publicacion(data: bytes) -> Publicacion:
    """Parsea los bytes de un XML del BOCM. Lanza ValueError si no es un documento del BOCM."""
    try:
        root = etree.fromstring(data, _PARSER)
    except etree.XMLSyntaxError as e:
        raise ValueError(f"XML no válido: {e}") from e
    if root.tag != "documento" or root.find(".//identificador") is None:
        raise ValueError("no es un documento del BOCM (falta <documento>/<identificador>)")
    texto_el = root.find(".//texto")
    texto = "".join(texto_el.itertext()) if texto_el is not None else ""
    return Publicacion(
        id=_t(root, "identificador"),
        rango=_t(root, "rango"),
        fecha_publicacion=_t(root, "fecha_publicacion"),
        fecha_disposicion=_t(root, "fecha_disposicion"),
        titulo=_t(root, "titulo"),
        texto=texto,
    )


def leer_publicacion(path: Path) -> Publicacion:
    return parse_publicacion(Path(path).read_bytes())
