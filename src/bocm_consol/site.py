"""Visor estático: un único HTML (sin servidor) generado desde la base de datos.

Para cada artículo o disposición se guardan sus «puntos de cambio»: las fechas en que cambia el texto de él o de
cualquier cosa que cuelgue de él, con el texto completo desde esa fecha, las publicaciones de las que sale y los avisos.
El navegador solo tiene que elegir el último punto anterior a la fecha pedida; no calcula nada de derecho.
"""
import json
import sqlite3
from datetime import date, timedelta
from pathlib import Path

from .apply import _sort_key, unit_text
from .ingest import xml_url
from .verify import BOE_IDS, SOURCE_DEFECTS, boe_versions

TOP_TYPES = ("article", "additional_provision", "transitional_provision", "repealing_provision", "final_provision", "annex")
NORM_NAMES = {"law": "Ley", "decree": "Decreto", "legislative_decree": "Decreto Legislativo", "order": "Orden"}
TEMPLATE = Path(__file__).parent / "templates" / "viewer.html"


def _change_points(conn: sqlite3.Connection, unit_id: str) -> list[str]:
    rows = conn.execute(
        "WITH RECURSIVE sub(unit_id) AS (SELECT ? UNION ALL SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) "
        "SELECT v.valid_from, v.valid_until FROM sub JOIN unit_version v USING (unit_id)", (unit_id,)).fetchall()
    pts = set()
    for r in rows:
        pts.add(r["valid_from"])
        if r["valid_until"]:
            pts.add((date.fromisoformat(r["valid_until"]) + timedelta(days=1)).isoformat())
    return sorted(pts)


def build_data(conn: sqlite3.Connection, boe_dir: Path | None = None, skipped: set[str] = frozenset()) -> dict:
    pubs = {r["pub_id"]: dict(title=r["title"], date=r["date_published"], url=xml_url(r["pub_id"]))
            for r in conn.execute("SELECT pub_id, title, date_published FROM publication")}
    ops = {r["op_id"]: r for r in conn.execute("SELECT * FROM operation")}
    boe_titles: dict[str, set[str]] = {}
    verified_bad: dict[str, set[str]] = {}
    if boe_dir is not None:
        from .verify import verify_text
        for norm_id, boe_id in BOE_IDS.items():
            if (boe_dir / f"{boe_id}.texto.xml").exists():
                boe_titles[norm_id] = {t for t, _, _ in boe_versions(boe_dir, boe_id)}
        for rep in verify_text(conn, boe_dir, set(skipped)):
            verified_bad[rep.norm_id] = {d.unit for d in rep.divergences}
    norms = []
    for n in conn.execute("SELECT * FROM norm ORDER BY norm_id"):
        modified_by: dict[str, set[str]] = {}
        for o in ops.values():
            if o["op_type"] != "create" and f" {n['number']} ›" in f" {o['target']}":
                modified_by.setdefault(o["source_pub_id"], set()).add(o["op_type"])
        articles = []
        for u in conn.execute("SELECT u.unit_id, u.position, u.parent_id FROM unit u WHERE u.norm_id = ? AND u.unit_type IN (%s) "
                              "ORDER BY u.parent_id, u.position" % ",".join("?" * len(TOP_TYPES)), (n["norm_id"], *TOP_TYPES)).fetchall():
            points, designation = [], ""
            for d in _change_points(conn, u["unit_id"]):
                t = unit_text(conn, n["norm_id"], u["unit_id"], d)
                designation = t.designation if t else designation
                points.append(dict(from_=d, text=t.text if t else None,
                                   sources=[dict(pub=s.pub_id, op=s.op_type, unit=s.unit, instruction=ops[s.op_id]["instruction"][:300])
                                            for s in (t.sources if t else [])
                                            if s.op_type != "create" or s.unit == t.designation],
                                   warnings=t.warnings if t else []))
            if not points:
                continue
            titles = boe_titles.get(n["norm_id"])
            has_review = any(p["warnings"] for p in points)
            status = ("defect" if (n["norm_id"], designation) in SOURCE_DEFECTS else "review" if has_review else "verified" if titles and designation in titles
                      and designation not in verified_bad.get(n["norm_id"], set()) else "auto")
            articles.append(dict(id=u["unit_id"], name=designation, status=status, points=points))
        articles.sort(key=lambda a: (0, _sort_key("article", a["name"]) or (0, 0)) if a["name"].lower().startswith("art") else (1, (0, 0)))
        norms.append(dict(id=n["norm_id"], name=f"{NORM_NAMES.get(n['norm_type'], n['norm_type'])} {n['number']}", title=n["title"],
                          modified_by=[dict(pub=p, ops=sorted(v)) for p, v in sorted(modified_by.items())], articles=articles))
    return dict(norms=norms, pubs=pubs)


def write_viewer(data: dict, out: Path) -> None:
    html = TEMPLATE.read_text(encoding="utf-8")
    payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html.replace("/*DATA*/null", payload), encoding="utf-8")
