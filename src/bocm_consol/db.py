"""Base de datos SQLite del prototipo: esquema, creación y conexión."""
import sqlite3
from enum import StrEnum
from pathlib import Path

from .enums import Category, EffectType, Method, NormType, OpType, Status, UnitType

DEFAULT_DB = Path("data/consolidation.db")


def _in(col: str, enum: type[StrEnum]) -> str:
    vals = ", ".join(f"'{m.value}'" for m in enum)
    return f"CHECK ({col} IN ({vals}))"


SCHEMA = f"""
CREATE TABLE ingested_publication (
    pub_id      TEXT PRIMARY KEY,                     -- BOCM-AAAAMMDD-K
    file_path   TEXT NOT NULL,                        -- XML descargado, tal cual
    sha256      TEXT NOT NULL CHECK (length(sha256) = 64),
    fetched_at  TEXT                                  -- NULL si el archivo ya estaba en disco
);

CREATE TABLE publication (
    pub_id          TEXT PRIMARY KEY REFERENCES ingested_publication (pub_id),
    doc_type        TEXT NOT NULL DEFAULT '',         -- valor crudo del BOCM (LEY, DECRETO...; vacío en anuncios)
    date_published  TEXT NOT NULL,                    -- AAAA-MM-DD
    date_signed     TEXT,                             -- AAAA-MM-DD
    title           TEXT NOT NULL,
    category        TEXT NOT NULL {_in('category', Category)}
);

CREATE TABLE norm (
    norm_id      TEXT PRIMARY KEY,
    norm_type    TEXT NOT NULL {_in('norm_type', NormType)},
    number       TEXT NOT NULL,                       -- p. ej. 2/2012
    title        TEXT NOT NULL,
    base_pub_id  TEXT NOT NULL REFERENCES publication (pub_id),
    eli          TEXT,
    UNIQUE (norm_type, number)
);

CREATE TABLE unit (
    unit_id    TEXT PRIMARY KEY,                      -- estable, no cambia al renumerar
    norm_id    TEXT NOT NULL REFERENCES norm (norm_id),
    unit_type  TEXT NOT NULL {_in('unit_type', UnitType)},
    parent_id  TEXT REFERENCES unit (unit_id),        -- NULL = cuelga de la norma
    position   INTEGER NOT NULL                       -- orden dentro del padre
);

CREATE TABLE operation (
    op_id          TEXT PRIMARY KEY,
    source_pub_id  TEXT NOT NULL REFERENCES publication (pub_id),
    instruction    TEXT NOT NULL,                     -- frase original, literal
    op_type        TEXT NOT NULL {_in('op_type', OpType)},
    target         TEXT NOT NULL,                     -- de lo grande a lo pequeño
    new_text       TEXT,                              -- literal de lo que va entre « »
    effect_from    TEXT,                              -- AAAA-MM-DD; NULL si es desconocida
    effect_type    TEXT NOT NULL {_in('effect_type', EffectType)},
    effect_ref     TEXT,                              -- disposición o frase que lo justifica
    method         TEXT NOT NULL {_in('method', Method)},
    status         TEXT NOT NULL {_in('status', Status)},
    note           TEXT                               -- por qué requiere revisión (NULL si no hace falta)
);

CREATE TABLE unit_version (
    version_id   TEXT PRIMARY KEY,
    unit_id      TEXT NOT NULL REFERENCES unit (unit_id),
    designation  TEXT NOT NULL,                       -- p. ej. «Artículo 2 bis»
    content      TEXT NOT NULL,
    valid_from   TEXT NOT NULL,                       -- primer día en vigor
    valid_until  TEXT,                                -- último día en vigor; NULL = sigue vigente
    CHECK (valid_until IS NULL OR valid_until >= valid_from)
);

CREATE TABLE version_operation (
    version_id  TEXT NOT NULL REFERENCES unit_version (version_id),
    op_id       TEXT NOT NULL REFERENCES operation (op_id),
    PRIMARY KEY (version_id, op_id)
);

CREATE INDEX idx_unit_norm        ON unit (norm_id);
CREATE INDEX idx_operation_source ON operation (source_pub_id);
CREATE INDEX idx_version_lookup   ON unit_version (unit_id, valid_from);

-- Regla de integridad: la base de una norma es una publicación 'new' o 'restated_text'.
CREATE TRIGGER norm_base_ins BEFORE INSERT ON norm
WHEN (SELECT category FROM publication WHERE pub_id = NEW.base_pub_id) NOT IN ('new', 'restated_text')
BEGIN SELECT RAISE(ABORT, 'norm.base_pub_id must be a publication with category new or restated_text'); END;

CREATE TRIGGER norm_base_upd BEFORE UPDATE OF base_pub_id ON norm
WHEN (SELECT category FROM publication WHERE pub_id = NEW.base_pub_id) NOT IN ('new', 'restated_text')
BEGIN SELECT RAISE(ABORT, 'norm.base_pub_id must be a publication with category new or restated_text'); END;

-- Regla de integridad: las versiones de una misma unidad no se solapan.
CREATE TRIGGER version_overlap_ins BEFORE INSERT ON unit_version
WHEN EXISTS (
    SELECT 1 FROM unit_version v
    WHERE v.unit_id = NEW.unit_id
      AND v.valid_from <= COALESCE(NEW.valid_until, '9999-12-31')
      AND COALESCE(v.valid_until, '9999-12-31') >= NEW.valid_from)
BEGIN SELECT RAISE(ABORT, 'overlapping versions for the same unit'); END;

CREATE TRIGGER version_overlap_upd BEFORE UPDATE OF valid_from, valid_until ON unit_version
WHEN EXISTS (
    SELECT 1 FROM unit_version v
    WHERE v.unit_id = NEW.unit_id AND v.version_id <> NEW.version_id
      AND v.valid_from <= COALESCE(NEW.valid_until, '9999-12-31')
      AND COALESCE(v.valid_until, '9999-12-31') >= NEW.valid_from)
BEGIN SELECT RAISE(ABORT, 'overlapping versions for the same unit'); END;
"""


def connect(path: Path = DEFAULT_DB) -> sqlite3.Connection:
    conn = sqlite3.connect(path)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.row_factory = sqlite3.Row
    return conn


def init_db(path: Path = DEFAULT_DB, *, overwrite: bool = False) -> None:
    """Crea la base de datos vacía. Es idempotente: si ya existe y no se pide overwrite, no toca nada."""
    path = Path(path)
    if path.exists():
        if not overwrite:
            return
        path.unlink()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = connect(path)
    try:
        with conn:
            conn.executescript(SCHEMA)
    finally:
        conn.close()
