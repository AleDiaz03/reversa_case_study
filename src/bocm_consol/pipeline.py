"""Pipeline completo: reconstruye la base de datos desde los archivos guardados en `data/raw/`.

Orden: crear BD → registrar archivos (sin red) → clasificar → trocear las leyes base → leer las instrucciones
de los actos modificadores (por orden de publicación) → leer las correcciones. Determinista: la misma entrada da
siempre la misma base de datos.
"""
import sqlite3
from dataclasses import dataclass, field
from pathlib import Path

from . import apply, classify, db, extract, ingest, load


@dataclass
class Scope:
    base: list[str] = field(default_factory=list)      # leyes base: se trocean
    acts: list[str] = field(default_factory=list)      # actos modificadores y correcciones: se leen sus instrucciones


def read_scope(path: Path) -> Scope:
    """`data/scope_ids.txt`: los identificadores bajo un comentario «# Leyes base» son bases; el resto, actos."""
    scope, section = Scope(), "acts"
    for raw in path.read_text().splitlines():
        line = raw.split("#")[0].strip()
        if raw.strip().startswith("#") and not line:
            section = "base" if "base" in raw.lower() else "acts"
        elif line:
            getattr(scope, section).append(line.split()[0])
    return scope


@dataclass
class BuildResult:
    ingested: list[ingest.Result]
    loaded: list[load.Loaded]
    extracted: list[extract.Report]
    applied: list[apply.ApplyReport]

    @property
    def problems(self) -> int:
        return (sum(not r.ok for r in self.ingested) + sum(r.status == "error" for r in self.loaded)
                + sum(r.status == "error" for r in self.extracted))


def build(db_path: Path, raw_dir: Path, scope: Scope) -> BuildResult:
    db.init_db(db_path, overwrite=True)
    with db.connect(db_path) as conn:
        ids = [*scope.base, *scope.acts]
        ingested = ingest.ingest(conn, ids, raw_dir, fetch=None)
        classify.classify(conn)
        loaded = [load.load_norm(conn, pub_id) for pub_id in scope.base]
        dates = dict(conn.execute("SELECT pub_id, date_published FROM publication").fetchall())
        acts = sorted(scope.acts, key=lambda p: (dates.get(p, ""), p))
        extracted = [extract.extract(conn, pub_id) for pub_id in acts]
        applied = apply.apply_all(conn)
    return BuildResult(ingested, loaded, extracted, applied)
