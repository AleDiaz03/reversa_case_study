"""Cola de revisión: todo lo que el sistema no ha decidido solo y una persona tiene que mirar.

Cuatro orígenes, siempre con el motivo:
  * operaciones `pending_review` (el extractor entendió la instrucción pero algo no cuadra);
  * operaciones que el aplicador tuvo que saltar;
  * derogaciones genéricas («cuantas disposiciones se opongan»): se avisan, nunca se aplican;
  * defectos conocidos del XML del BOCM.
"""
import csv
import sqlite3
from dataclasses import dataclass
from pathlib import Path

from .verify import SOURCE_DEFECTS

COLUMNS = ["kind", "norm", "source_pub_id", "op_id", "op_type", "target", "effect_from", "reason", "instruction"]


@dataclass
class Item:
    kind: str            # pending_review | skipped | generic_repeal | source_defect
    norm: str
    source_pub_id: str
    op_id: str
    op_type: str
    target: str
    effect_from: str
    reason: str
    instruction: str

    def row(self) -> list[str]:
        return [getattr(self, c) for c in COLUMNS]


def build_queue(conn: sqlite3.Connection, skipped: dict[str, str] | None = None,
                generic_repeals: dict[str, int] | None = None) -> list[Item]:
    """`skipped`: op_id → motivo (lo da el aplicador). `generic_repeals`: pub_id → nº de derogaciones genéricas."""
    skipped = skipped or {}
    items: list[Item] = []
    for o in conn.execute("SELECT * FROM operation WHERE op_type != 'create' OR status = 'pending_review' ORDER BY op_id"):
        norm = o["target"].split(" › ")[0]
        if o["status"] == "pending_review":
            items.append(Item("pending_review", norm, o["source_pub_id"], o["op_id"], o["op_type"], o["target"],
                              o["effect_from"] or "", o["note"] or "sin nota", o["instruction"]))
        elif o["op_id"] in skipped:
            items.append(Item("skipped", norm, o["source_pub_id"], o["op_id"], o["op_type"], o["target"],
                              o["effect_from"] or "", skipped[o["op_id"]], o["instruction"]))
    for pub, n in sorted((generic_repeals or {}).items()):
        if n:
            items.append(Item("generic_repeal", "", pub, "", "repeal", "", "",
                              f"{n} derogación(es) genérica(s) («cuantas disposiciones se opongan…»): no se sabe qué derogan; no se aplican", ""))
    for (norm_id, unit), why in sorted(SOURCE_DEFECTS.items()):
        if conn.execute("SELECT 1 FROM norm WHERE norm_id = ?", (norm_id,)).fetchone():
            items.append(Item("source_defect", norm_id, "", "", "", unit, "", why, ""))
    return items


def write_csv(items: list[Item], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(COLUMNS)
        w.writerows(i.row() for i in items)
