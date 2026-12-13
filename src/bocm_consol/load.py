"""Carga de una norma base: crea la norma, sus unidades, la operación `create` y la primera versión de cada unidad.

Parte de una publicación ya clasificada (`publication`) cuyo XML está en disco. Es idempotente:
si la norma ya existe, no hace nada.
"""
import re
import sqlite3
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from .effect import Effect, deferred_effects, effect_for
from .enums import EffectType, Method, NormType, OpType, Status
from .split import SplitResult, split_norm
from .xmlio import parse_publicacion

RE_NORM = re.compile(r"^(Ley|Decreto Legislativo|Decreto|Orden)\s+(\d+/\d{4})\b", re.I)
# `position` es una clave de orden, no un contador: deja huecos para poder insertar entre dos unidades
# (artículo 2 bis entre el 2 y el 3) sin reescribir ninguna fila.
POSITION_STEP = 1000
NORM_TYPES = {"ley": NormType.LAW, "decreto legislativo": NormType.LEGISLATIVE_DECREE,
              "decreto": NormType.DECREE, "orden": NormType.ORDER}

@dataclass
class Loaded:
    pub_id: str
    status: str            # loaded | exists | error
    norm_id: str = ""
    units: int = 0
    detail: str = ""


@dataclass
class Plan:
    """Todo lo que sale de trocear una ley base, listo para guardarse."""
    norm_id: str
    ntype: NormType
    number: str
    kind: str                  # «Ley», «Decreto»… tal como se escribe
    title: str
    pub_id: str
    res: SplitResult
    eff: Effect
    uid: dict[int, str]
    deferred_rows: list
    deferred_op: dict[int, tuple[str, str]]
    status: Status
    note: str | None

    @property
    def op_id(self) -> str:
        return f"op-create-{self.norm_id}"


def _plan(conn: sqlite3.Connection, pub_id: str) -> Plan | Loaded:
    row = conn.execute(
        "SELECT p.title, p.date_published, i.file_path FROM publication p JOIN ingested_publication i USING (pub_id) "
        "WHERE p.pub_id = ?", (pub_id,)).fetchone()
    if row is None:
        return Loaded(pub_id, "error", detail="la publicación no está clasificada (ejecuta bocm classify)")
    m = RE_NORM.match(row["title"])
    if not m:
        return Loaded(pub_id, "error", detail=f"el título no empieza por «Ley N/AAAA»…: {row['title'][:60]!r}")
    ntype = NORM_TYPES[m.group(1).lower()]
    number = m.group(2)
    norm_id = f"{ntype.value}-{number.replace('/', '-')}"
    published = date.fromisoformat(row["date_published"])
    res = split_norm(parse_publicacion(Path(row["file_path"]).read_bytes()).texto)
    eff, _ = effect_for(res.nodes, published)
    op_id = f"op-create-{norm_id}"
    uid = {n.idx: f"{norm_id}:u{n.idx + 1:03d}" for n in res.nodes}
    # excepciones de la propia norma: la unidad nombrada entra en vigor en otra fecha y con su propia operación `create`
    deferred_op: dict[int, tuple[str, str]] = {}                       # idx de unidad -> (op_id, fecha)
    deferred_rows, unassigned = [], []
    for k, (subject, deff, node) in enumerate(deferred_effects(res.nodes, published), 1):
        if node is None:
            unassigned.append(subject)
            continue
        dop = f"{op_id}-d{k}"
        deferred_rows.append((dop, deff, subject))
        stack = [node.idx]
        while stack:
            i = stack.pop()
            deferred_op[i] = (dop, deff.date.isoformat())
            stack += [n.idx for n in res.nodes if n.parent == i]
    status = Status.APPLIED if eff.type != EffectType.UNKNOWN and not unassigned else Status.PENDING_REVIEW
    note = ("excepción de entrada en vigor sin unidad clara: " + "; ".join(unassigned)) if unassigned else None
    return Plan(norm_id, ntype, number, m.group(1).capitalize(), row["title"], pub_id, res, eff, uid,
                deferred_rows, deferred_op, status, note)


def _insert_units(conn: sqlite3.Connection, plan: Plan) -> None:
    """Una fila `unit` por unidad y su primera versión, enlazada a la operación `create` de la que sale."""
    for n in plan.res.nodes:
        conn.execute("INSERT INTO unit (unit_id, norm_id, unit_type, parent_id, position) VALUES (?,?,?,?,?)",
                     (plan.uid[n.idx], plan.norm_id, n.unit_type.value,
                      plan.uid[n.parent] if n.parent is not None else None, n.position * POSITION_STEP))
        vid = f"v-{plan.uid[n.idx]}-1"
        this_op, valid_from = plan.deferred_op.get(n.idx, (plan.op_id, plan.eff.date.isoformat()))
        conn.execute("INSERT INTO unit_version (version_id, unit_id, designation, content, valid_from, valid_until) "
                     "VALUES (?,?,?,?,?,NULL)", (vid, plan.uid[n.idx], n.designation, n.content, valid_from))
        conn.execute("INSERT INTO version_operation (version_id, op_id) VALUES (?,?)", (vid, this_op))


def load_norm(conn: sqlite3.Connection, pub_id: str) -> Loaded:
    plan = _plan(conn, pub_id)
    if isinstance(plan, Loaded):
        return plan
    if conn.execute("SELECT 1 FROM norm WHERE norm_id = ?", (plan.norm_id,)).fetchone():
        return Loaded(pub_id, "exists", plan.norm_id)
    name = f"{plan.kind} {plan.number}"
    with conn:
        conn.execute("INSERT INTO norm (norm_id, norm_type, number, title, base_pub_id, eli) VALUES (?,?,?,?,?,NULL)",
                     (plan.norm_id, plan.ntype.value, plan.number, plan.title, pub_id))
        insert_op = ("INSERT INTO operation (op_id, source_pub_id, instruction, op_type, target, new_text, effect_from, "
                     "effect_type, effect_ref, method, status, note) VALUES (?,?,?,?,?,NULL,?,?,?,?,?,?)")
        conn.execute(insert_op, (plan.op_id, pub_id, plan.title, OpType.CREATE.value, name, plan.eff.date.isoformat(),
                                 plan.eff.type.value, plan.eff.ref, Method.RULE.value, plan.status.value, plan.note))
        for dop, deff, subject in plan.deferred_rows:
            conn.execute(insert_op, (dop, pub_id, subject, OpType.CREATE.value, name, deff.date.isoformat(),
                                     deff.type.value, deff.ref, Method.RULE.value, Status.APPLIED.value, None))
        _insert_units(conn, plan)
    detail = "; ".join(plan.res.warnings)
    if plan.eff.type == EffectType.UNKNOWN:
        detail = ("entrada en vigor desconocida; " + detail).strip("; ")
    return Loaded(pub_id, "loaded", plan.norm_id, len(plan.res.nodes), detail)


def reset_units(conn: sqlite3.Connection, norm_id: str) -> None:
    """Deja las unidades y versiones de la norma como recién cargadas (sin aplicar ninguna modificación).

    Las versiones son datos derivados: se pueden borrar y rehacer cuando haga falta. No se toca `operation`.
    No hace commit: lo hace quien llama.
    """
    base = conn.execute("SELECT base_pub_id FROM norm WHERE norm_id = ?", (norm_id,)).fetchone()
    if base is None:
        raise ValueError(f"la norma {norm_id} no existe")
    plan = _plan(conn, base["base_pub_id"])
    if isinstance(plan, Loaded):
        raise ValueError(plan.detail)
    conn.execute("DELETE FROM version_operation WHERE version_id IN "
                 "(SELECT v.version_id FROM unit_version v JOIN unit u USING (unit_id) WHERE u.norm_id = ?)", (norm_id,))
    conn.execute("DELETE FROM unit_version WHERE unit_id IN (SELECT unit_id FROM unit WHERE norm_id = ?)", (norm_id,))
    conn.execute("DELETE FROM unit WHERE norm_id = ?", (norm_id,))
    _insert_units(conn, plan)
