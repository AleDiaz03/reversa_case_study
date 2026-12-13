"""Clasificación: promueve cada publicación ingerida a `publication`, con su categoría.

Lee el XML guardado (nunca la red), comprueba que sigue igual que cuando se ingirió y extrae
tipo, fechas y título. De momento la categoría es PROVISIONAL (según doc_type); el clasificador
real, que mira título y texto, sustituirá a `provisional_category`.
"""
import hashlib
import sqlite3
from dataclasses import dataclass
from pathlib import Path

from .enums import Category
from .xmlio import parse_publicacion


def provisional_category(doc_type: str) -> Category:
    """Categoría PROVISIONAL a partir del doc_type; se sustituirá por el clasificador completo."""
    d = doc_type.strip().upper()
    if d == "CORRECCIÓN":
        return Category.CORRECTION
    if d in {"LEY", "DECRETO", "DECRETO LEGISLATIVO", "ORDEN"}:
        return Category.NEW
    return Category.IGNORE


def _iso(date: str) -> str | None:
    return date.replace("/", "-") if date else None


def _clean_title(title: str, doc_type: str) -> str:
    """Quita el prefijo de tipo que el BOCM antepone al título («Ley – Ley 2/2012…»)."""
    head, sep, rest = title.partition(" – ")
    return rest if sep and doc_type and head.strip().lower() == doc_type.strip().lower() else title


@dataclass
class Classified:
    pub_id: str
    category: str | None
    error: str = ""


def classify(conn: sqlite3.Connection) -> list[Classified]:
    """Clasifica las publicaciones ingeridas que aún no tienen fila en `publication`. Idempotente."""
    pending = conn.execute(
        "SELECT i.pub_id, i.file_path, i.sha256 FROM ingested_publication i "
        "LEFT JOIN publication p ON p.pub_id = i.pub_id WHERE p.pub_id IS NULL ORDER BY i.pub_id").fetchall()
    out: list[Classified] = []
    for row in pending:
        try:
            data = Path(row["file_path"]).read_bytes()
        except OSError as e:
            out.append(Classified(row["pub_id"], None, f"no se puede leer el archivo: {e}"))
            continue
        if hashlib.sha256(data).hexdigest() != row["sha256"]:
            out.append(Classified(row["pub_id"], None, "el archivo ya no coincide con su huella"))
            continue
        pub = parse_publicacion(data)
        cat = provisional_category(pub.rango)
        with conn:
            conn.execute(
                "INSERT INTO publication (pub_id, doc_type, date_published, date_signed, title, category) VALUES (?,?,?,?,?,?)",
                (row["pub_id"], pub.rango, _iso(pub.fecha_publicacion), _iso(pub.fecha_disposicion),
                 _clean_title(pub.titulo, pub.rango), cat.value))
        out.append(Classified(row["pub_id"], cat.value))
    return out
