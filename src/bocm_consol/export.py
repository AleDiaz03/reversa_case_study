"""Exportación de resultados a `results/`: lo que se entrega, legible sin ejecutar nada.

  results/norms/<norma>.json   historial de cada artículo: fechas de cambio, texto, fuentes, avisos
  results/norms/<norma>.md     lo mismo en Markdown, para leer
  results/verification.csv     una fila por comprobación contra el BOE (fechas, artículos, texto nuevo, texto completo)
  results/review_queue.csv     lo que una persona tiene que revisar (lo escribe `review`)
  results/summary.json         las cifras principales
"""
import csv
import json
import sqlite3
from pathlib import Path

from . import verify as verify_mod
from .site import build_data

STATUS = {"verified": "idéntico al BOE", "review": "por revisar", "defect": "defecto del XML del BOCM", "auto": "automático"}


def _markdown(norm: dict, pubs: dict) -> str:
    out = [f"# {norm['name']}", "", norm["title"], ""]
    if norm["modified_by"]:
        out += ["**Modificada o corregida por:** " + ", ".join(f"{m['pub']} ({', '.join(m['ops'])})" for m in norm["modified_by"]), ""]
    for a in norm["articles"]:
        last = next((p for p in reversed(a["points"]) if p["text"] is not None), None)
        out += [f"## {a['name']}", "", f"*Estado: {STATUS[a['status']]}*", ""]
        if last is None:
            out += ["(Sin texto vigente.)", ""]
        else:
            suppressed = a["points"][-1]["text"] is None
            out += [f"**{'Último texto (ya suprimido)' if suppressed else 'Texto vigente'}, desde {last['from_']}:**", ""]
            out += ["> " + ln if ln else ">" for ln in last["text"].split("\n")] + [""]
        for w in {w for p in a["points"] for w in p["warnings"]}:
            out += [f"⚠ Pendiente de revisión: {w}", ""]
        out += ["**Historial**", ""]
        for p in a["points"]:
            srcs = sorted({f"{s['pub']} ({'texto original' if s['op'] == 'create' else s['op']})" for s in p["sources"]})
            out.append(f"- {p['from_']}: {'suprimido' if p['text'] is None else 'texto'} — " + (", ".join(srcs) or "—"))
        out.append("")
    return "\n".join(out)


def verification_rows(conn: sqlite3.Connection, boe_dir: Path, skipped: set[str]) -> list[list[str]]:
    rows = [["norm", "check", "unit", "date", "result", "detail"]]
    for r in verify_mod.verify(conn, boe_dir):
        rows += [[r.norm_id, "change_dates", "", "", "ok" if r.dates_ok else "differs",
                  f"ours={sorted(r.our_dates)} boe={sorted(r.boe_dates)}"],
                 [r.norm_id, "modified_articles", "", "", "ok" if r.targets_ok else "differs",
                  f"ours={sorted(r.our_targets)} boe={sorted(r.boe_targets)}"],
                 [r.norm_id, "new_text", "", "", "ok" if not r.text_missing else "differs", f"{r.text_exact}/{r.text_checked} identical"]]
    for t in verify_mod.verify_text(conn, boe_dir, skipped):
        rows.append([t.norm_id, "full_text", "", "", "ok", f"{t.exact + t.expected}/{t.checked} identical"])
        rows += [[t.norm_id, "full_text", d.unit, d.on, d.kind, d.detail] for d in t.divergences]
    return rows


def export(conn: sqlite3.Connection, out_dir: Path, boe_dir: Path, skipped: set[str] = frozenset()) -> dict:
    data = build_data(conn, boe_dir, set(skipped))
    (out_dir / "norms").mkdir(parents=True, exist_ok=True)
    for n in data["norms"]:
        (out_dir / "norms" / f"{n['id']}.json").write_text(
            json.dumps({**n, "publications": {m["pub"]: data["pubs"][m["pub"]] for m in n["modified_by"]}}, ensure_ascii=False, indent=1),
            encoding="utf-8")
        (out_dir / "norms" / f"{n['id']}.md").write_text(_markdown(n, data["pubs"]), encoding="utf-8")
    rows = verification_rows(conn, boe_dir, set(skipped))
    with (out_dir / "verification.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    count = lambda q: conn.execute(q).fetchone()[0]
    status = {}
    for n in data["norms"]:
        for a in n["articles"]:
            status[a["status"]] = status.get(a["status"], 0) + 1
    full = [r for r in rows if r[1] == "full_text" and r[2] == ""]
    summary = dict(norms=count("SELECT count(*) FROM norm"), publications=count("SELECT count(*) FROM publication"),
                   units=count("SELECT count(*) FROM unit"),
                   operations=count("SELECT count(*) FROM operation WHERE op_type NOT IN ('create', 'correct')"),
                   corrections=count("SELECT count(*) FROM operation WHERE op_type = 'correct'"),
                   in_review=count("SELECT count(*) FROM operation WHERE status = 'pending_review'"),
                   articles_by_status=status,
                   full_text_comparisons=sum(int(r[5].split("/")[1].split()[0]) for r in full),
                   full_text_identical=sum(int(r[5].split("/")[0]) for r in full),
                   verification_failures=sum(r[4] in ("differs", "text", "missing") for r in rows[1:]))
    (out_dir / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    return summary
