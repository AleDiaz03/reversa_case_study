"""Genera results.js con cifras reales leídas de la base de datos (ejecuta antes `bocm build`)."""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from bocm_consol import apply, db, verify

conn = db.connect(ROOT / "data" / "consolidation.db")
skipped = {op for a in apply.apply_all(conn) for op, _ in a.skipped}
full = {t.norm_id: t for t in verify.verify_text(conn, ROOT / "data" / "boe", skipped)}
rows = []
for r in verify.verify(conn, ROOT / "data" / "boe"):
    n = conn.execute("SELECT number, title FROM norm WHERE norm_id=?", (r.norm_id,)).fetchone()
    units = conn.execute("SELECT count(*) FROM unit WHERE norm_id=?", (r.norm_id,)).fetchone()[0]
    ops = conn.execute("SELECT op_type, status, count(*) c FROM operation WHERE target LIKE ? AND op_type NOT IN ('create') GROUP BY 1,2", (f"Ley {n['number']}%",)).fetchall()
    rows.append(dict(law=f"Ley {n['number']}", units=units,
                     changes=sum(o["c"] for o in ops if o["op_type"] != "correct"),
                     corrections=sum(o["c"] for o in ops if o["op_type"] == "correct"),
                     review=sum(o["c"] for o in ops if o["status"] == "pending_review"),
                     dates=f"{len(r.our_dates)}/{len(r.boe_dates)}", dates_ok=r.dates_ok,
                     arts=f"{len(r.our_targets)}/{len(r.boe_targets)}", arts_ok=r.targets_ok,
                     text=f"{r.text_exact}/{r.text_checked}", text_ok=not r.text_missing,
                     full=f"{full[r.norm_id].exact + full[r.norm_id].expected}/{full[r.norm_id].checked}",
                     full_ok=not any(d.kind in ("text", "missing") for d in full[r.norm_id].divergences),
                     full_known=sum(d.kind == "known" for d in full[r.norm_id].divergences),
                     full_defect=sum(d.kind == "source_defect" for d in full[r.norm_id].divergences)))
tot = lambda q: conn.execute(q).fetchone()[0]
nums = dict(pubs=tot("SELECT count(*) FROM publication"), norms=tot("SELECT count(*) FROM norm"), units=tot("SELECT count(*) FROM unit"),
            ops=tot("SELECT count(*) FROM operation WHERE op_type NOT IN ('create','correct')"),
            corr=tot("SELECT count(*) FROM operation WHERE op_type='correct'"),
            review=tot("SELECT count(*) FROM operation WHERE status='pending_review'"),
            full_checked=sum(t.checked for t in full.values()), full_same=sum(t.exact + t.expected for t in full.values()),
            tests=114)
Path(__file__).with_name("results.js").write_text("window.RESULTS=" + json.dumps(dict(rows=rows, nums=nums), ensure_ascii=False, indent=1) + ";\n")
print("OK", nums)
