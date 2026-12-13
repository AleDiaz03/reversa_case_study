"""Línea de comandos `bocm`. Por ahora solo `inspect`; se irán añadiendo ingest, run, at, verify."""
import json
from pathlib import Path

import typer

from . import classify as classify_mod
from . import extract as extract_mod
from . import ingest as ingest_mod
from . import verify as verify_mod
from . import apply as apply_mod
from . import export as export_mod
from . import review as review_mod
from . import site as site_mod
from . import pipeline
from . import load as load_mod

from . import db
from .xmlio import leer_publicacion

app = typer.Typer(help="Consolidación de normas a partir del BOCM", no_args_is_help=True)


@app.callback()
def main() -> None:
    """Consolidación de normas a partir del BOCM."""


@app.command()
def inspect(directorio: Path = typer.Argument(Path("data/raw"), help="Carpeta con XML del BOCM")) -> None:
    """Lista las publicaciones guardadas: id, rango, fecha y título."""
    archivos = sorted(directorio.glob("BOCM-*.xml"))
    if not archivos:
        typer.echo(f"No hay XML en {directorio}")
        raise typer.Exit(1)
    for f in archivos:
        p = leer_publicacion(f)
        titulo = p.titulo.replace("\n", " ")[:80]
        typer.echo(f"{p.id:18} {p.rango:11} {p.fecha_publicacion}  {len(p.texto):>7} car.  {titulo}")
    typer.echo(f"\n{len(archivos)} publicaciones")


@app.command("init-db")
def init_db(
    ruta: Path = typer.Option(db.DEFAULT_DB, help="Archivo SQLite"),
    overwrite: bool = typer.Option(False, help="Borra y recrea la base si ya existe"),
) -> None:
    """Crea la base de datos vacía con sus 6 tablas (idempotente)."""
    existia = ruta.exists()
    db.init_db(ruta, overwrite=overwrite)
    if existia and not overwrite:
        typer.echo(f"{ruta} ya existe; no se ha tocado (usa --overwrite para recrearla)")
        return
    with db.connect(ruta) as conn:
        tablas = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
    typer.echo(f"{ruta} creada con las tablas: {', '.join(tablas)}")


def _read_ids(path: Path) -> list[str]:
    lines = (l.split("#")[0].strip() for l in path.read_text().splitlines())
    return [l for l in lines if l]


@app.command("ingest")
def ingest_cmd(
    ids: list[str] = typer.Argument(None, help="Identificadores BOCM-AAAAMMDD-K (si no se dan, se leen de --file)"),
    file: Path = typer.Option(Path("data/scope_ids.txt"), help="Lista de identificadores, uno por línea"),
    raw: Path = typer.Option(Path("data/raw"), help="Carpeta de XML crudos"),
    db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite"),
    offline: bool = typer.Option(False, help="No usar la red: solo registrar lo que ya está en disco"),
    delay: float = typer.Option(ingest_mod.MIN_INTERVAL, help="Segundos entre peticiones (el BOCM pide 10)"),
) -> None:
    """Descarga (si falta) y registra publicaciones del BOCM. Idempotente: repetirlo no duplica nada."""
    lista = ids or _read_ids(file)
    db.init_db(db_path)
    fetch = None if offline else ingest_mod.PoliteFetcher(min_interval=delay)
    with db.connect(db_path) as conn:
        resultados = ingest_mod.ingest(conn, lista, raw, fetch)
    for r in resultados:
        typer.echo(f"{r.status:11} {r.pub_id}  {r.detail}".rstrip())
    malos = [r for r in resultados if not r.ok]
    typer.echo(f"\n{len(resultados)} publicaciones: {len(resultados) - len(malos)} correctas, {len(malos)} con problemas")
    if malos:
        raise typer.Exit(1)


@app.command("classify")
def classify_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite")) -> None:
    """Clasifica las publicaciones ingeridas y las promueve a la tabla `publication`. Idempotente."""
    db.init_db(db_path)
    with db.connect(db_path) as conn:
        resultados = classify_mod.classify(conn)
    for r in resultados:
        typer.echo(f"{r.category or 'error':11} {r.pub_id}  {r.error}".rstrip())
    typer.echo(f"\n{len(resultados)} publicaciones clasificadas ahora")
    if any(r.category is None for r in resultados):
        raise typer.Exit(1)


@app.command("load")
def load_cmd(ids: list[str] = typer.Argument(..., help="Publicaciones de normas base, p. ej. BOCM-20120615-1"),
             db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite")) -> None:
    """Trocea una norma base y guarda su norma, sus unidades y su primera versión. Idempotente."""
    db.init_db(db_path)
    problemas = 0
    with db.connect(db_path) as conn:
        for pub_id in ids:
            r = load_mod.load_norm(conn, pub_id)
            problemas += r.status == "error"
            typer.echo(f"{r.status:7} {pub_id}  {r.norm_id}  {r.units or ''} unidades  {r.detail}".rstrip())
    if problemas:
        raise typer.Exit(1)


@app.command("extract")
def extract_cmd(ids: list[str] = typer.Argument(..., help="Actos modificadores, p. ej. BOCM-20121229-2"),
                db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite")) -> None:
    """Lee las instrucciones de cambio de un acto y las guarda en `operation`. Informa de lo que no entiende."""
    db.init_db(db_path)
    problemas = 0
    with db.connect(db_path) as conn:
        for pub_id in ids:
            r = extract_mod.extract(conn, pub_id)
            problemas += r.status == "error"
            typer.echo(f"{r.status} {pub_id}: {len(r.operations)} operaciones, {r.out_of_scope} fuera de alcance, "
                       f"{len(r.unrecognized)} sin entender {r.detail}".rstrip())
            for o in r.operations:
                typer.echo(f"  + {o}")
            for u in r.unrecognized:
                typer.echo(f"  ? {u}")
    if problemas:
        raise typer.Exit(1)


@app.command("build")
def build_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite (se recrea)"),
              raw: Path = typer.Option(Path("data/raw"), "--raw", help="Carpeta con los XML guardados"),
              scope: Path = typer.Option(Path("data/scope_ids.txt"), "--scope", help="Alcance: leyes base y actos")) -> None:
    """Reconstruye la base de datos entera desde los XML guardados (sin red): ingesta → clasificar → trocear → extraer."""
    r = pipeline.build(db_path, raw, pipeline.read_scope(scope))
    typer.echo(f"{len(r.ingested)} publicaciones registradas, {sum(x.status == 'loaded' for x in r.loaded)} leyes troceadas")
    for e in r.extracted:
        review = len(e.to_review)
        typer.echo(f"{e.pub_id}: {len(e.operations)} operaciones ({review} en revisión), {e.out_of_scope} fuera de alcance, "
                   f"{len(e.unrecognized)} sin entender")
    for a in r.applied:
        typer.echo(f"{a.norm_id}: {a.applied} operaciones aplicadas, {len(a.skipped)} saltadas")
    with db.connect(db_path) as conn:
        items = review_mod.build_queue(conn, {op: why for a in r.applied for op, why in a.skipped},
                                       {e.pub_id: e.generic_repeals for e in r.extracted})
    review_mod.write_csv(items, Path("results/review_queue.csv"))
    typer.echo(f"Cola de revisión: {len(items)} elementos en results/review_queue.csv")
    skipped = {op for a in r.applied for op, _ in a.skipped}
    with db.connect(db_path) as conn:
        site_mod.write_viewer(site_mod.build_data(conn, Path("data/boe"), skipped), Path("results/viewer/index.html"))
        summary = export_mod.export(conn, Path("results"), Path("data/boe"), skipped)
    typer.echo("Visor: results/viewer/index.html (ábrelo en el navegador)")
    typer.echo(f"Resultados en results/: {summary['norms']} normas, {summary['full_text_identical']}/"
               f"{summary['full_text_comparisons']} comparaciones de texto completo idénticas al BOE, "
               f"{summary['verification_failures']} fallos sin explicar")
    if r.problems:
        raise typer.Exit(1)


@app.command("verify")
def verify_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite"),
               boe: Path = typer.Option(Path("data/boe"), "--boe", help="Respuestas del BOE guardadas (solo para comprobar)")) -> None:
    """Compara con el BOE consolidado: fechas de cambio, artículos modificados y texto nuevo. Solo comprueba."""
    bad = 0
    with db.connect(db_path) as conn:
        for r in verify_mod.verify(conn, boe):
            bad += not (r.dates_ok and r.targets_ok and not r.text_missing)
            mark = lambda ok: "✓" if ok else "✗"
            typer.echo(f"{r.norm_id:12} fechas {mark(r.dates_ok)} ({len(r.our_dates)} de {len(r.boe_dates)})  "
                       f"artículos tocados {mark(r.targets_ok)} ({len(r.our_targets)} de {len(r.boe_targets)})  "
                       f"texto nuevo {r.text_exact}/{r.text_checked}")
            if not r.dates_ok:
                typer.echo(f"    BOE {sorted(r.boe_dates)}  nosotros {sorted(r.our_dates)}")
            if not r.targets_ok:
                typer.echo(f"    BOE {sorted(r.boe_targets)}  nosotros {sorted(r.our_targets)}")
            for m in r.text_missing:
                typer.echo(f"    texto no encontrado en el BOE: {m}")
        skipped = {op for a in apply_mod.apply_all(conn) for op, _ in a.skipped}
        typer.echo("\nTexto completo, artículo por artículo y versión por versión:")
        for t in verify_mod.verify_text(conn, boe, skipped):
            unexplained = [d for d in t.divergences if d.kind in ("text", "missing")]
            bad += bool(unexplained)
            typer.echo(f"{t.norm_id:12} {t.exact + t.expected}/{t.checked} idénticos"
                       f"  ({sum(d.kind == 'known' for d in t.divergences)} en revisión,"
                       f" {sum(d.kind == 'source_defect' for d in t.divergences)} defecto de la fuente,"
                       f" {len(unexplained)} sin explicar)")
            for d in t.divergences:
                typer.echo(f"    [{d.kind}] {d.unit} desde {d.on}: {d.detail[:150]}")
    if bad:
        raise typer.Exit(1)


@app.command("apply")
def apply_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite")) -> None:
    """Reproduce las operaciones sobre cada norma y rehace sus versiones. Informa de lo que no pudo aplicar."""
    with db.connect(db_path) as conn:
        for a in apply_mod.apply_all(conn):
            typer.echo(f"{a.norm_id}: {a.applied} aplicadas, {len(a.skipped)} saltadas")
            for op_id, why in a.skipped:
                typer.echo(f"    {op_id}: {why}")


@app.command("text")
def text_cmd(norm: str = typer.Argument(..., help="p. ej. «Ley 6/2016»"), article: str = typer.Argument(..., help="p. ej. 13"),
             on: str = typer.Argument(..., help="fecha AAAA-MM-DD"),
             as_of: str = typer.Option(None, "--as-of", help="solo publicaciones hasta esta fecha"),
             db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite")) -> None:
    """Texto en vigor de un artículo en una fecha, con las publicaciones de las que sale."""
    with db.connect(db_path) as conn:
        r = apply_mod.text_at(conn, norm, article, on, as_of)
    if r is None:
        typer.echo("No existe esa norma o ese artículo, o no estaba en vigor en esa fecha.")
        raise typer.Exit(1)
    typer.echo(r.text)
    for w in r.warnings:
        typer.echo(f"\n⚠ Este artículo tiene una operación pendiente de revisión: {w}")
    typer.echo("\nProcede de:")
    groups: dict[tuple[str, str, str], list[str]] = {}
    for s in r.sources:
        groups.setdefault((s.pub_id, s.op_type, s.valid_from), []).append(s.unit)
    for (pub, op_type, since), units in groups.items():
        typer.echo(f"  {pub}  ({op_type}, desde {since}: {len(units)} unidad(es), p. ej. {units[0]})")


@app.command("review")
def review_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite"),
               out: Path = typer.Option(Path("results/review_queue.csv"), "--out", help="CSV de salida")) -> None:
    """Lista lo que una persona tiene que revisar y lo guarda en CSV (las derogaciones genéricas solo salen con `build`)."""
    with db.connect(db_path) as conn:
        skipped = {op: why for a in apply_mod.apply_all(conn) for op, why in a.skipped}
        items = review_mod.build_queue(conn, skipped)
    review_mod.write_csv(items, out)
    from collections import Counter
    for kind, n in sorted(Counter(i.kind for i in items).items()):
        typer.echo(f"{kind:15} {n}")
    typer.echo(f"{len(items)} elementos en {out}")


@app.command("site")
def site_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite"),
             out: Path = typer.Option(Path("results/viewer/index.html"), "--out", help="HTML de salida"),
             boe: Path = typer.Option(Path("data/boe"), "--boe", help="Respuestas del BOE guardadas (marca «idéntico al BOE»)")) -> None:
    """Genera el visor HTML estático: norma + fecha + artículo → texto en vigor, fuentes y avisos."""
    with db.connect(db_path) as conn:
        skipped = {op for a in apply_mod.apply_all(conn) for op, _ in a.skipped}
        data = site_mod.build_data(conn, boe, skipped)
    site_mod.write_viewer(data, out)
    typer.echo(f"{sum(len(n['articles']) for n in data['norms'])} artículos y disposiciones en {out}")


@app.command("export")
def export_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, "--db", help="Archivo SQLite"),
               out: Path = typer.Option(Path("results"), "--out", help="Carpeta de resultados"),
               boe: Path = typer.Option(Path("data/boe"), "--boe", help="Respuestas del BOE guardadas")) -> None:
    """Escribe results/: JSON y Markdown por norma, verification.csv y summary.json."""
    with db.connect(db_path) as conn:
        skipped = {op for a in apply_mod.apply_all(conn) for op, _ in a.skipped}
        summary = export_mod.export(conn, out, boe, skipped)
    typer.echo(json.dumps(summary, ensure_ascii=False, indent=1))
