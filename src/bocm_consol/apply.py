"""Aplicador: reproduce las operaciones sobre el texto base y construye las versiones de cada unidad.

Parte de lo que dejan `load` (texto original) y `extract` (operaciones). Para cada norma:

  1. Deja las unidades como recién cargadas (`load.reset_units`): las versiones son datos derivados.
  2. Aplica las correcciones de errores (retroactivas: cambian la numeración de las versiones ya existentes).
  3. Reproduce el resto de operaciones `applied` por orden de fecha de efecto, luego de publicación, luego de id.

Cada operación se valida antes de aplicarse: el destino tiene que existir (y ser uno solo). Si no se puede
aplicar con seguridad, se salta y se anota en el informe; nunca se adivina. Cada versión nueva queda enlazada
con su operación (`version_operation`), y de ahí con la publicación del BOCM de la que sale.

`text_at` responde la pregunta del caso: texto de un artículo en una fecha, con las publicaciones de las que sale.
También acepta `as_of` («qué sabíamos entonces»): se rehace el cálculo con una copia en memoria usando solo las
publicaciones hasta esa fecha.
"""
import re
import sqlite3
from dataclasses import dataclass, field
from datetime import date, timedelta

from .enums import OpType, UnitType
from .extract import _TYPES, _canon
from .load import POSITION_STEP, reset_units
from .refs import parse_path
from .split import Node, split_fragment, word_to_int

APPLY_TYPES = (OpType.ADD, OpType.REPLACE, OpType.DELETE, OpType.REPEAL)
SUFFIXES = ("bis", "ter", "quater", "quinquies", "sexies", "septies", "octies", "nonies", "decies")
FAR_FUTURE = "9999-12-31"


class Skip(Exception):
    """La operación no se puede aplicar con seguridad: se salta y se explica por qué."""


@dataclass
class ApplyReport:
    norm_id: str
    applied: int = 0
    skipped: list[tuple[str, str]] = field(default_factory=list)     # (op_id, motivo)


# ---------------------------------------------------------------- utilidades

def _day_before(iso: str) -> str:
    return (date.fromisoformat(iso) - timedelta(days=1)).isoformat()


def _sort_key(unit_type: str, designation: str) -> tuple | None:
    """Clave para saber dónde va una unidad nueva entre sus hermanas (2 < 2 bis < 3; a < b). None = no se sabe."""
    d = designation.strip().lower()
    if unit_type == "article":
        m = re.match(r"art[ií]culo\s+(\d+)(?:\s+(\w+))?$", d)
        if m:
            suffix = m.group(2)
            return (int(m.group(1)), SUFFIXES.index(suffix) + 1 if suffix in SUFFIXES else 0)
        return None
    if unit_type == "paragraph":
        m = re.match(r"(\w+)(?:\s+(\w+))?$", d)
        if m:
            n = int(m.group(1)) if m.group(1).isdigit() else word_to_int(m.group(1))
            suffix = m.group(2)
            if n is not None:
                return (n, SUFFIXES.index(suffix) + 1 if suffix in SUFFIXES else 0)
        return None
    if unit_type == "letter" and len(d) == 1:
        return (ord(d), 0)
    return None


class Replay:
    """Estado de una norma mientras se reproducen sus operaciones (todo vive en la base de datos)."""

    def __init__(self, conn: sqlite3.Connection, norm_id: str):
        self.conn, self.norm_id = conn, norm_id

    # ---- lectura
    def open_version(self, unit_id: str):
        return self.conn.execute("SELECT * FROM unit_version WHERE unit_id = ? AND valid_until IS NULL", (unit_id,)).fetchone()

    def children(self, unit_id: str | None) -> list[sqlite3.Row]:
        """Hijas con versión vigente (no suprimidas), por orden."""
        return self.conn.execute(
            "SELECT u.unit_id, u.unit_type, u.position, v.designation, v.version_id, v.content, v.valid_from "
            "FROM unit u JOIN unit_version v ON v.unit_id = u.unit_id AND v.valid_until IS NULL "
            "WHERE u.norm_id = ? AND u.parent_id IS ? ORDER BY u.position", (self.norm_id, unit_id)).fetchall()

    def descendants(self, unit_id: str) -> list[sqlite3.Row]:
        return self.conn.execute(
            "WITH RECURSIVE sub(unit_id) AS (SELECT unit_id FROM unit WHERE parent_id = ? UNION ALL "
            "SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) "
            "SELECT u.unit_id, u.unit_type, v.designation, v.version_id FROM sub JOIN unit u USING (unit_id) "
            "JOIN unit_version v ON v.unit_id = u.unit_id AND v.valid_until IS NULL", (unit_id,)).fetchall()

    def resolve(self, path: list[tuple[str, str]]) -> str:
        """unit_id de la unidad `path` vigente, o Skip si no existe, es ambigua o no se puede numerar («punto»)."""
        parent: str | None = None
        for kind, des in path:
            types = _TYPES.get(kind)
            if types is None:
                raise Skip("el BOCM no numera los «puntos»: no se sabe a cuál se refiere")
            if parent is None:
                rows = self.conn.execute(
                    "SELECT u.unit_id, u.unit_type, v.designation FROM unit u JOIN unit_version v "
                    "ON v.unit_id = u.unit_id AND v.valid_until IS NULL WHERE u.norm_id = ?", (self.norm_id,)).fetchall()
            else:
                rows = self.descendants(parent)
            hit = [r["unit_id"] for r in rows if r["unit_type"] in types and _canon(r["designation"]) == _canon(des)]
            if len(hit) != 1:
                raise Skip(f"«{des}»: {'no existe' if not hit else f'hay {len(hit)} coincidencias'} en el texto vigente")
            parent = hit[0]
        return parent  # type: ignore[return-value]

    # ---- escritura
    def link(self, version_id: str, op_id: str) -> None:
        self.conn.execute("INSERT OR IGNORE INTO version_operation (version_id, op_id) VALUES (?,?)", (version_id, op_id))

    def new_version(self, unit_id: str, designation: str, content: str, valid_from: str, op_id: str) -> None:
        """Cierra la versión vigente el día anterior y abre otra con el texto nuevo (si cambia algo)."""
        cur = self.open_version(unit_id)
        if cur is not None:
            if cur["designation"] == designation and cur["content"] == content:
                self.link(cur["version_id"], op_id)                  # mismo texto: no hay versión nueva
                return
            if cur["valid_from"] >= valid_from:
                raise Skip(f"otra operación ya cambió esta unidad el {cur['valid_from']}")
            self.conn.execute("UPDATE unit_version SET valid_until = ? WHERE version_id = ?",
                              (_day_before(valid_from), cur["version_id"]))
        n = self.conn.execute("SELECT count(*) FROM unit_version WHERE unit_id = ?", (unit_id,)).fetchone()[0] + 1
        vid = f"v-{unit_id}-{n}"
        self.conn.execute("INSERT INTO unit_version (version_id, unit_id, designation, content, valid_from, valid_until) "
                          "VALUES (?,?,?,?,?,NULL)", (vid, unit_id, designation, content, valid_from))
        self.link(vid, op_id)

    def close(self, unit_id: str, until: str, op_id: str) -> None:
        """Suprime la unidad y todo lo que cuelga de ella: su última versión termina el día anterior."""
        for uid in [unit_id, *(r["unit_id"] for r in self.descendants(unit_id))]:
            cur = self.open_version(uid)
            if cur is None:
                continue
            if cur["valid_from"] > until:
                raise Skip(f"«{cur['designation']}» ya tenía un cambio posterior a esa fecha")
            self.conn.execute("UPDATE unit_version SET valid_until = ? WHERE version_id = ?", (until, cur["version_id"]))
            self.link(cur["version_id"], op_id)

    def container_of_neighbour(self, kind: str, designation: str) -> str | None:
        """Una unidad añadida sin decir dónde («un artículo 7 bis») va con la que le precede: mismo título y capítulo."""
        if kind != "article":
            return None
        key = _sort_key("article", designation)
        rows = self.conn.execute(
            "SELECT u.parent_id, v.designation FROM unit u JOIN unit_version v ON v.unit_id = u.unit_id AND v.valid_until IS NULL "
            "WHERE u.norm_id = ? AND u.unit_type = 'article'", (self.norm_id,)).fetchall()
        before = [(k, r["parent_id"]) for r in rows if key and (k := _sort_key("article", r["designation"])) and k < key]
        if not before:
            raise Skip("no hay un artículo anterior que indique en qué título o capítulo va")
        return max(before, key=lambda x: x[0])[1]

    def position_for(self, parent: str | None, unit_type: str, designation: str) -> int:
        sibs = self.children(parent)
        key = _sort_key(unit_type, designation)
        if key is None:
            return (sibs[-1]["position"] + POSITION_STEP) if sibs else POSITION_STEP
        before = [s for s in sibs if s["unit_type"] == unit_type and (k := _sort_key(unit_type, s["designation"])) and k < key]
        if not before:
            if not sibs:
                return POSITION_STEP
            first = sibs[0]["position"]
            if first < 2:
                raise Skip("no hay hueco de posiciones antes de la primera unidad")
            return first // 2
        prev = max(before, key=lambda s: _sort_key(unit_type, s["designation"]))
        after = [s for s in sibs if s["position"] > prev["position"]]
        if not after:
            return prev["position"] + POSITION_STEP
        pos = (prev["position"] + after[0]["position"]) // 2
        if pos == prev["position"]:
            raise Skip("no hay hueco de posiciones entre las unidades vecinas")
        return pos

    def add_unit(self, op_id: str, parent: str | None, unit_type: str, designation: str, content: str, valid_from: str) -> str:
        seq = self.conn.execute("SELECT count(*) FROM unit WHERE norm_id = ? AND unit_id LIKE ?",
                                (self.norm_id, f"{self.norm_id}:n-{op_id[3:]}-%")).fetchone()[0] + 1
        unit_id = f"{self.norm_id}:n-{op_id[3:]}-{seq}"
        pos = self.position_for(parent, unit_type, designation)
        self.conn.execute("INSERT INTO unit (unit_id, norm_id, unit_type, parent_id, position) VALUES (?,?,?,?,?)",
                          (unit_id, self.norm_id, unit_type, parent, pos))
        vid = f"v-{unit_id}-1"
        self.conn.execute("INSERT INTO unit_version (version_id, unit_id, designation, content, valid_from, valid_until) "
                          "VALUES (?,?,?,?,?,NULL)", (vid, unit_id, designation, content, valid_from))
        self.link(vid, op_id)
        return unit_id


# ---------------------------------------------------------------- texto nuevo → árbol

@dataclass
class Fragment:
    """El texto nuevo de una operación ya troceado: la unidad (`top`) y lo que cuelga de ella."""
    nodes: list[Node]
    top: int

    @property
    def own(self) -> str:
        return self.nodes[self.top].content

    def kids(self, idx: int) -> list[Node]:
        return [n for n in self.nodes if n.parent == idx]


def parse_fragment(new_text: str, unit_type: str) -> Fragment:
    nodes = split_fragment(new_text)
    root = nodes[0]
    kids = [n for n in nodes if n.parent == 0]
    if root.designation:                                   # «Artículo 2 bis.  Título»: la raíz es el artículo
        return Fragment(nodes, 0)
    if unit_type in ("paragraph", "letter") and len(kids) == 1 and not root.lines:
        return Fragment(nodes, kids[0].idx)                # «2.  Texto…»: la unidad es el apartado
    if unit_type in ("paragraph", "letter") and kids:
        raise Skip("el texto nuevo trae varias unidades para un solo destino")
    return Fragment(nodes, 0)                              # texto suelto (disposición, capítulo…)


def _set_subtree(rp: Replay, frag: Fragment, idx: int, unit_id: str, valid_from: str, op_id: str) -> None:
    """Sustituye el contenido de `unit_id` y de sus hijas por el del fragmento; lo que no esté en el fragmento se suprime."""
    cur = rp.open_version(unit_id)
    rp.new_version(unit_id, cur["designation"], frag.nodes[idx].content, valid_from, op_id)
    existing = {(c["unit_type"], _canon(c["designation"])): c for c in rp.children(unit_id)}
    seen = set()
    for kid in frag.kids(idx):
        key = (kid.unit_type.value, _canon(kid.designation))
        seen.add(key)
        if key in existing:
            _set_subtree(rp, frag, kid.idx, existing[key]["unit_id"], valid_from, op_id)
        else:
            _add_subtree(rp, frag, kid.idx, unit_id, valid_from, op_id)
    for key, c in existing.items():
        if key not in seen:
            rp.close(c["unit_id"], _day_before(valid_from), op_id)


def _add_subtree(rp: Replay, frag: Fragment, idx: int, parent: str | None, valid_from: str, op_id: str,
                 designation: str | None = None, unit_type: str | None = None) -> str:
    node = frag.nodes[idx]
    unit_id = rp.add_unit(op_id, parent, unit_type or node.unit_type.value, designation or node.designation,
                          node.content, valid_from)
    for kid in frag.kids(idx):
        _add_subtree(rp, frag, kid.idx, unit_id, valid_from, op_id)
    return unit_id


# ---------------------------------------------------------------- operaciones

def _target_path(target: str) -> list[tuple[str, str]]:
    return parse_path(target.split(" › ", 1)[1])


def _do_replace(rp: Replay, op: sqlite3.Row) -> None:
    path = _target_path(op["target"])
    unit_id = rp.resolve(path)
    if not op["new_text"]:
        raise Skip("la operación no trae texto nuevo")
    utype = rp.conn.execute("SELECT unit_type FROM unit WHERE unit_id = ?", (unit_id,)).fetchone()[0]
    frag = parse_fragment(op["new_text"], utype)
    if utype == "article" and not frag.nodes[frag.top].heading:
        # el BOCM a veces cita solo el cuerpo («El artículo 20 queda redactado así: «…»»): el título del artículo se conserva
        old_heading = rp.open_version(unit_id)["content"].split("\n", 1)[0]
        frag.nodes[frag.top].heading = old_heading
    _set_subtree(rp, frag, frag.top, unit_id, op["effect_from"], op["op_id"])


def _do_add(rp: Replay, op: sqlite3.Row) -> None:
    path = _target_path(op["target"])
    if len(path) < 2 and path[0][0] == "paragraph":
        raise Skip("falta el artículo al que se añade")
    kind, des = path[-1]
    parent = rp.resolve(path[:-1]) if len(path) > 1 else rp.container_of_neighbour(kind, des)
    if not op["new_text"]:
        raise Skip("la operación no trae texto nuevo")
    types = _TYPES[kind]
    if any(c["unit_type"] in types and _canon(c["designation"]) == _canon(des) for c in rp.children(parent)):
        raise Skip(f"«{des}» ya existe en el texto vigente")
    frag = parse_fragment(op["new_text"], types[0])
    unit_type = types[0] if kind != "provision" else _provision_type(des)
    _add_subtree(rp, frag, frag.top, parent, op["effect_from"], op["op_id"], designation=des, unit_type=unit_type)


def _provision_type(designation: str) -> str:
    d = designation.lower()
    for word, t in (("adicional", UnitType.ADDITIONAL_PROVISION), ("transitoria", UnitType.TRANSITIONAL_PROVISION),
                    ("derogatoria", UnitType.REPEALING_PROVISION), ("final", UnitType.FINAL_PROVISION)):
        if word in d:
            return t.value
    raise Skip(f"no se sabe qué tipo de disposición es «{designation}»")


def _do_remove(rp: Replay, op: sqlite3.Row) -> None:
    unit_id = rp.resolve(_target_path(op["target"]))
    rp.close(unit_id, _day_before(op["effect_from"]), op["op_id"])


def _apply_corrections(rp: Replay, ops: list[sqlite3.Row], rep: ApplyReport) -> None:
    """Corrige la numeración («Donde dice 4 debe decir 2»). Cada corrección se resuelve contra el texto original y
    se aplican todas a la vez; si dos corrigen la misma unidad, no se sabe cuál manda y se saltan las dos."""
    by_pub: dict[str, list[sqlite3.Row]] = {}
    for op in ops:
        by_pub.setdefault(op["source_pub_id"], []).append(op)
    for group in by_pub.values():
        resolved: list[tuple[sqlite3.Row, str]] = []
        for op in group:
            try:
                resolved.append((op, rp.resolve(_target_path(op["target"]))))
            except Skip as e:
                rep.skipped.append((op["op_id"], str(e)))
        count: dict[str, int] = {}
        for _, uid in resolved:
            count[uid] = count.get(uid, 0) + 1
        for op, uid in resolved:
            if count[uid] > 1:
                rep.skipped.append((op["op_id"], "otra corrección del mismo acto cambia la misma unidad: no se sabe cuál manda"))
                continue
            new = op["new_text"]
            if not new:
                rep.skipped.append((op["op_id"], "la corrección no trae el texto nuevo"))
                continue
            for v in rp.conn.execute("SELECT version_id, designation FROM unit_version WHERE unit_id = ?", (uid,)).fetchall():
                rp.conn.execute("UPDATE unit_version SET designation = ? WHERE version_id = ?", (new, v["version_id"]))
                rp.link(v["version_id"], op["op_id"])
            rep.applied += 1


def apply_norm(conn: sqlite3.Connection, norm_id: str, as_of: str | None = None) -> ApplyReport:
    """Rehace las versiones de una norma. `as_of` (AAAA-MM-DD): solo cuentan las publicaciones hasta ese día."""
    number = conn.execute("SELECT number FROM norm WHERE norm_id = ?", (norm_id,)).fetchone()
    if number is None:
        raise ValueError(f"la norma {norm_id} no existe")
    rep = ApplyReport(norm_id)
    rows = conn.execute(
        "SELECT o.*, p.date_published FROM operation o JOIN publication p ON p.pub_id = o.source_pub_id "
        "WHERE o.status = 'applied' AND o.op_type != 'create' AND o.target LIKE ? AND p.date_published <= ? "
        "ORDER BY o.effect_from, p.date_published, o.op_id", (f"% {number[0]} ›%", as_of or FAR_FUTURE)).fetchall()
    reset_units(conn, norm_id)
    rp = Replay(conn, norm_id)
    try:
        _apply_corrections(rp, [r for r in rows if r["op_type"] == OpType.CORRECT], rep)
        for op in rows:
            if op["op_type"] not in APPLY_TYPES:
                continue
            conn.execute("SAVEPOINT op")
            try:
                {"add": _do_add, "replace": _do_replace, "delete": _do_remove, "repeal": _do_remove}[op["op_type"]](rp, op)
                conn.execute("RELEASE op")
                rep.applied += 1
            except Skip as e:
                conn.execute("ROLLBACK TO op")
                conn.execute("RELEASE op")
                rep.skipped.append((op["op_id"], str(e)))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    return rep


def apply_all(conn: sqlite3.Connection) -> list[ApplyReport]:
    return [apply_norm(conn, r["norm_id"]) for r in conn.execute("SELECT norm_id FROM norm ORDER BY norm_id")]


# ---------------------------------------------------------------- consulta

@dataclass
class Source:
    pub_id: str
    op_id: str
    op_type: str
    unit: str                 # designación de la unidad que cambió
    valid_from: str


@dataclass
class TextAt:
    norm_id: str
    designation: str
    on: str
    text: str
    sources: list[Source]
    warnings: list[str] = field(default_factory=list)      # operaciones en revisión que afectan a este artículo


def _render(designation: str, unit_type: str, content: str) -> str:
    first, _, rest = content.partition("\n")
    if unit_type == "paragraph":
        head = f"{designation}.  {content}"
        return head
    if unit_type == "letter":
        return f"{designation})  {content}"
    if unit_type in ("title", "chapter", "section"):
        return f"{designation}\n{content}" if content else designation
    head = f"{designation}.  {first}" if first else designation
    return head + (f"\n{rest}" if rest else "")


def _text_from_db(conn: sqlite3.Connection, norm_id: str, article: str, on: str) -> TextAt | None:
    row = conn.execute(
        "SELECT u.unit_id, u.unit_type, v.designation FROM unit u JOIN unit_version v USING (unit_id) "
        "WHERE u.norm_id = ? AND u.unit_type IN ('article','additional_provision','transitional_provision',"
        "'repealing_provision','final_provision','annex') AND v.valid_from <= ? AND COALESCE(v.valid_until, ?) >= ?",
        (norm_id, on, FAR_FUTURE, on)).fetchall()
    want = _canon(article if re.match(r"(?i)(art[ií]culo|disposici|anexo)", article) else f"Artículo {article}")
    hit = [r for r in row if _canon(r["designation"]) == want]
    if len(hit) != 1:
        return None
    return unit_text(conn, norm_id, hit[0]["unit_id"], on)


def unit_text(conn: sqlite3.Connection, norm_id: str, unit_id: str, on: str) -> TextAt | None:
    """Texto de una unidad (y de lo que cuelga de ella) en la fecha `on`, con sus fuentes. None si no estaba en vigor."""
    lines, sources = [], []

    def walk(unit_id: str) -> None:
        v = conn.execute(
            "SELECT u.unit_type, v.* FROM unit_version v JOIN unit u USING (unit_id) WHERE v.unit_id = ? "
            "AND v.valid_from <= ? AND COALESCE(v.valid_until, ?) >= ?", (unit_id, on, FAR_FUTURE, on)).fetchone()
        if v is None:
            return
        lines.append(_render(v["designation"], v["unit_type"], v["content"]))
        for r in conn.execute("SELECT o.op_id, o.op_type, o.source_pub_id FROM version_operation vo JOIN operation o USING (op_id) "
                              "WHERE vo.version_id = ? ORDER BY o.effect_from, o.op_id", (v["version_id"],)):
            sources.append(Source(r["source_pub_id"], r["op_id"], r["op_type"], v["designation"], v["valid_from"]))
        for c in conn.execute("SELECT unit_id FROM unit WHERE parent_id = ? ORDER BY position", (unit_id,)):
            walk(c["unit_id"])
    walk(unit_id)
    if not lines:
        return None
    seen, unique = set(), []
    for s in sources:
        if (s.op_id, s.unit) not in seen:
            seen.add((s.op_id, s.unit))
            unique.append(s)
    number = conn.execute("SELECT number FROM norm WHERE norm_id = ?", (norm_id,)).fetchone()[0]
    designation = conn.execute("SELECT designation FROM unit_version WHERE unit_id = ? AND valid_from <= ? "
                               "AND COALESCE(valid_until, ?) >= ?", (unit_id, on, FAR_FUTURE, on)).fetchone()[0]
    warnings = [f"{o['op_type']} en revisión ({o['source_pub_id']}): {o['note']}" for o in conn.execute(
        "SELECT op_type, source_pub_id, note, target FROM operation WHERE status = 'pending_review' AND target LIKE ?",
        (f"% {number} › {designation}%",)) if o["target"].split(" › ")[1] == designation]
    return TextAt(norm_id, designation, on, "\n".join(lines), unique, sorted(set(warnings)))


def text_at(conn: sqlite3.Connection, norm: str, article: str, on: str, as_of: str | None = None) -> TextAt | None:
    """Texto en vigor de un artículo o disposición en la fecha `on`, y las publicaciones de las que sale.

    `norm`: «Ley 6/2016» o `law-6-2016`. `article`: «13», «Artículo 13» o «Disposición adicional segunda».
    `as_of`: solo se usan publicaciones hasta ese día (qué sabíamos entonces). Devuelve None si no existe.
    """
    r = conn.execute("SELECT norm_id FROM norm WHERE norm_id = ? OR norm_type || ' ' || number = ? "
                     "OR ? LIKE '%' || number", (norm, norm, norm)).fetchone()
    if r is None:
        return None
    if as_of is None:
        return _text_from_db(conn, r["norm_id"], article, on)
    mem = sqlite3.connect(":memory:")
    mem.row_factory = sqlite3.Row
    conn.backup(mem)
    mem.execute("PRAGMA foreign_keys = ON")
    try:
        apply_norm(mem, r["norm_id"], as_of)
        return _text_from_db(mem, r["norm_id"], article, on)
    finally:
        mem.close()
