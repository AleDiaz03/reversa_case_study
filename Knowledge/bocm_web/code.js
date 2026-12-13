// Generado por gen_code.py a partir de src/bocm_consol/. No editar a mano.
window.CODE = {
 "files": [
  {
   "file": "cli.py",
   "role": "La puerta de entrada",
   "one": "Los comandos que escribes en la terminal.",
   "purpose": "Aquí viven los comandos `bocm inspect`, `init-db`, `ingest`, `classify`, `load`, `extract`, `build` y `verify`. Este archivo casi no tiene lógica: lee lo que escribes en la terminal (argumentos y opciones), llama a las funciones de los otros archivos y muestra el resultado. Si quieres saber «qué ocurre cuando ejecuto un comando», empieza por aquí.",
   "lines": 264,
   "deps": [
    "apply.py",
    "classify.py",
    "db.py",
    "export.py",
    "extract.py",
    "ingest.py",
    "load.py",
    "pipeline.py",
    "review.py",
    "site.py",
    "verify.py",
    "xmlio.py"
   ],
   "parts": [
    {
     "name": "app",
     "kind": "constante",
     "lines": [
      21,
      21
     ],
     "code": "app = typer.Typer(help=\"Consolidación de normas a partir del BOCM\", no_args_is_help=True)",
     "what": "La aplicación `typer`: el objeto al que se enganchan los comandos.",
     "why": "`pyproject.toml` apunta el comando `bocm` a este objeto.",
     "steps": []
    },
    {
     "name": "main",
     "kind": "función",
     "lines": [
      24,
      26
     ],
     "code": "@app.callback()\ndef main() -> None:\n    \"\"\"Consolidación de normas a partir del BOCM.\"\"\"",
     "what": "Callback vacío que fuerza a `typer` a tratar `inspect`, `init-db` e `ingest` como subcomandos.",
     "why": "Sin él, con un solo comando `typer` lo convertiría en el comando principal y `bocm ingest` no existiría como tal.",
     "steps": []
    },
    {
     "name": "inspect",
     "kind": "comando",
     "lines": [
      29,
      40
     ],
     "code": "@app.command()\ndef inspect(directorio: Path = typer.Argument(Path(\"data/raw\"), help=\"Carpeta con XML del BOCM\")) -> None:\n    \"\"\"Lista las publicaciones guardadas: id, rango, fecha y título.\"\"\"\n    archivos = sorted(directorio.glob(\"BOCM-*.xml\"))\n    if not archivos:\n        typer.echo(f\"No hay XML en {directorio}\")\n        raise typer.Exit(1)\n    for f in archivos:\n        p = leer_publicacion(f)\n        titulo = p.titulo.replace(\"\\n\", \" \")[:80]\n        typer.echo(f\"{p.id:18} {p.rango:11} {p.fecha_publicacion}  {len(p.texto):>7} car.  {titulo}\")\n    typer.echo(f\"\\n{len(archivos)} publicaciones\")",
     "what": "`bocm inspect`: lista las publicaciones XML de una carpeta con id, rango, fecha, tamaño y título.",
     "why": "Herramienta de comprobación rápida: no usa la base de datos, solo lee los archivos.",
     "steps": []
    },
    {
     "name": "init_db",
     "kind": "comando",
     "lines": [
      43,
      56
     ],
     "code": "@app.command(\"init-db\")\ndef init_db(\n    ruta: Path = typer.Option(db.DEFAULT_DB, help=\"Archivo SQLite\"),\n    overwrite: bool = typer.Option(False, help=\"Borra y recrea la base si ya existe\"),\n) -> None:\n    \"\"\"Crea la base de datos vacía con sus 6 tablas (idempotente).\"\"\"\n    existia = ruta.exists()\n    db.init_db(ruta, overwrite=overwrite)\n    if existia and not overwrite:\n        typer.echo(f\"{ruta} ya existe; no se ha tocado (usa --overwrite para recrearla)\")\n        return\n    with db.connect(ruta) as conn:\n        tablas = [r[0] for r in conn.execute(\"SELECT name FROM sqlite_master WHERE type='table' ORDER BY name\")]\n    typer.echo(f\"{ruta} creada con las tablas: {', '.join(tablas)}\")",
     "what": "`bocm init-db`: crea `data/consolidation.db` con sus tablas y las lista. Con `--overwrite` la recrea.",
     "why": "Delega en `db.init_db`; este comando solo se ocupa de los argumentos y de mostrar el mensaje.",
     "steps": []
    },
    {
     "name": "_read_ids",
     "kind": "función",
     "lines": [
      59,
      61
     ],
     "code": "def _read_ids(path: Path) -> list[str]:\n    lines = (l.split(\"#\")[0].strip() for l in path.read_text().splitlines())\n    return [l for l in lines if l]",
     "what": "Lee un archivo de identificadores, uno por línea, ignorando los comentarios que empiezan por `#`.",
     "why": "Permite comentar cada identificador con el nombre de su ley en `data/scope_ids.txt`.",
     "steps": []
    },
    {
     "name": "ingest_cmd",
     "kind": "comando",
     "lines": [
      64,
      84
     ],
     "code": "@app.command(\"ingest\")\ndef ingest_cmd(\n    ids: list[str] = typer.Argument(None, help=\"Identificadores BOCM-AAAAMMDD-K (si no se dan, se leen de --file)\"),\n    file: Path = typer.Option(Path(\"data/scope_ids.txt\"), help=\"Lista de identificadores, uno por línea\"),\n    raw: Path = typer.Option(Path(\"data/raw\"), help=\"Carpeta de XML crudos\"),\n    db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\"),\n    offline: bool = typer.Option(False, help=\"No usar la red: solo registrar lo que ya está en disco\"),\n    delay: float = typer.Option(ingest_mod.MIN_INTERVAL, help=\"Segundos entre peticiones (el BOCM pide 10)\"),\n) -> None:\n    \"\"\"Descarga (si falta) y registra publicaciones del BOCM. Idempotente: repetirlo no duplica nada.\"\"\"\n    lista = ids or _read_ids(file)\n    db.init_db(db_path)\n    fetch = None if offline else ingest_mod.PoliteFetcher(min_interval=delay)\n    with db.connect(db_path) as conn:\n        resultados = ingest_mod.ingest(conn, lista, raw, fetch)\n    for r in resultados:\n        typer.echo(f\"{r.status:11} {r.pub_id}  {r.detail}\".rstrip())\n    malos = [r for r in resultados if not r.ok]\n    typer.echo(f\"\\n{len(resultados)} publicaciones: {len(resultados) - len(malos)} correctas, {len(malos)} con problemas\")\n    if malos:\n        raise typer.Exit(1)",
     "what": "`bocm ingest`: obtiene la lista de identificadores (argumentos o archivo), crea la base de datos si hace falta, elige descarga con pausa o modo sin red, llama a `ingest()` e imprime el resumen.",
     "why": "Si alguna publicación falla, termina con código de salida 1, para que un script o un CI detecte el problema.",
     "steps": [
      "Si no das identificadores, los lee de `data/scope_ids.txt`.",
      "Crea la base de datos si no existe.",
      "Si usas `--offline` no crea descargador (`fetch = None`); si no, crea un `PoliteFetcher`.",
      "Llama a `ingest.ingest()` y recoge los resultados.",
      "Imprime una línea por publicación y un resumen, y sale con código 1 si hubo problemas."
     ]
    },
    {
     "name": "classify_cmd",
     "kind": "comando",
     "lines": [
      87,
      97
     ],
     "code": "@app.command(\"classify\")\ndef classify_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\")) -> None:\n    \"\"\"Clasifica las publicaciones ingeridas y las promueve a la tabla `publication`. Idempotente.\"\"\"\n    db.init_db(db_path)\n    with db.connect(db_path) as conn:\n        resultados = classify_mod.classify(conn)\n    for r in resultados:\n        typer.echo(f\"{r.category or 'error':11} {r.pub_id}  {r.error}\".rstrip())\n    typer.echo(f\"\\n{len(resultados)} publicaciones clasificadas ahora\")\n    if any(r.category is None for r in resultados):\n        raise typer.Exit(1)",
     "what": "`bocm classify`: clasifica las publicaciones ingeridas que aún no están en `publication` e imprime la categoría de cada una.",
     "why": "Es un comando aparte de `ingest` para poder repetir la clasificación (por ejemplo, con un clasificador mejor) sin volver a descargar nada.",
     "steps": []
    },
    {
     "name": "load_cmd",
     "kind": "comando",
     "lines": [
      100,
      112
     ],
     "code": "@app.command(\"load\")\ndef load_cmd(ids: list[str] = typer.Argument(..., help=\"Publicaciones de normas base, p. ej. BOCM-20120615-1\"),\n             db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\")) -> None:\n    \"\"\"Trocea una norma base y guarda su norma, sus unidades y su primera versión. Idempotente.\"\"\"\n    db.init_db(db_path)\n    problemas = 0\n    with db.connect(db_path) as conn:\n        for pub_id in ids:\n            r = load_mod.load_norm(conn, pub_id)\n            problemas += r.status == \"error\"\n            typer.echo(f\"{r.status:7} {pub_id}  {r.norm_id}  {r.units or ''} unidades  {r.detail}\".rstrip())\n    if problemas:\n        raise typer.Exit(1)",
     "what": "`bocm load ID…`: trocea una ley base y guarda su norma, sus unidades y su primera versión.",
     "why": "Es un comando aparte para poder trocear una ley concreta mientras se desarrolla.",
     "steps": []
    },
    {
     "name": "extract_cmd",
     "kind": "comando",
     "lines": [
      115,
      132
     ],
     "code": "@app.command(\"extract\")\ndef extract_cmd(ids: list[str] = typer.Argument(..., help=\"Actos modificadores, p. ej. BOCM-20121229-2\"),\n                db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\")) -> None:\n    \"\"\"Lee las instrucciones de cambio de un acto y las guarda en `operation`. Informa de lo que no entiende.\"\"\"\n    db.init_db(db_path)\n    problemas = 0\n    with db.connect(db_path) as conn:\n        for pub_id in ids:\n            r = extract_mod.extract(conn, pub_id)\n            problemas += r.status == \"error\"\n            typer.echo(f\"{r.status} {pub_id}: {len(r.operations)} operaciones, {r.out_of_scope} fuera de alcance, \"\n                       f\"{len(r.unrecognized)} sin entender {r.detail}\".rstrip())\n            for o in r.operations:\n                typer.echo(f\"  + {o}\")\n            for u in r.unrecognized:\n                typer.echo(f\"  ? {u}\")\n    if problemas:\n        raise typer.Exit(1)",
     "what": "`bocm extract ID…`: lee las instrucciones de un acto modificador y las guarda en `operation`, con un informe de lo que entendió y lo que no.",
     "why": "Imprime cada operación y cada instrucción sin entender: sirve para depurar.",
     "steps": []
    },
    {
     "name": "build_cmd",
     "kind": "comando",
     "lines": [
      135,
      162
     ],
     "code": "@app.command(\"build\")\ndef build_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite (se recrea)\"),\n              raw: Path = typer.Option(Path(\"data/raw\"), \"--raw\", help=\"Carpeta con los XML guardados\"),\n              scope: Path = typer.Option(Path(\"data/scope_ids.txt\"), \"--scope\", help=\"Alcance: leyes base y actos\")) -> None:\n    \"\"\"Reconstruye la base de datos entera desde los XML guardados (sin red): ingesta → clasificar → trocear → extraer.\"\"\"\n    r = pipeline.build(db_path, raw, pipeline.read_scope(scope))\n    typer.echo(f\"{len(r.ingested)} publicaciones registradas, {sum(x.status == 'loaded' for x in r.loaded)} leyes troceadas\")\n    for e in r.extracted:\n        review = len(e.to_review)\n        typer.echo(f\"{e.pub_id}: {len(e.operations)} operaciones ({review} en revisión), {e.out_of_scope} fuera de alcance, \"\n                   f\"{len(e.unrecognized)} sin entender\")\n    for a in r.applied:\n        typer.echo(f\"{a.norm_id}: {a.applied} operaciones aplicadas, {len(a.skipped)} saltadas\")\n    with db.connect(db_path) as conn:\n        items = review_mod.build_queue(conn, {op: why for a in r.applied for op, why in a.skipped},\n                                       {e.pub_id: e.generic_repeals for e in r.extracted})\n    review_mod.write_csv(items, Path(\"results/review_queue.csv\"))\n    typer.echo(f\"Cola de revisión: {len(items)} elementos en results/review_queue.csv\")\n    skipped = {op for a in r.applied for op, _ in a.skipped}\n    with db.connect(db_path) as conn:\n        site_mod.write_viewer(site_mod.build_data(conn, Path(\"data/boe\"), skipped), Path(\"results/viewer/index.html\"))\n        summary = export_mod.export(conn, Path(\"results\"), Path(\"data/boe\"), skipped)\n    typer.echo(\"Visor: results/viewer/index.html (ábrelo en el navegador)\")\n    typer.echo(f\"Resultados en results/: {summary['norms']} normas, {summary['full_text_identical']}/\"\n               f\"{summary['full_text_comparisons']} comparaciones de texto completo idénticas al BOE, \"\n               f\"{summary['verification_failures']} fallos sin explicar\")\n    if r.problems:\n        raise typer.Exit(1)",
     "what": "`bocm build`: reconstruye toda la base de datos desde los XML guardados, en un solo paso.",
     "why": "El comando que usaría un revisor para reproducir los resultados.",
     "steps": []
    },
    {
     "name": "verify_cmd",
     "kind": "comando",
     "lines": [
      165,
      195
     ],
     "code": "@app.command(\"verify\")\ndef verify_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\"),\n               boe: Path = typer.Option(Path(\"data/boe\"), \"--boe\", help=\"Respuestas del BOE guardadas (solo para comprobar)\")) -> None:\n    \"\"\"Compara con el BOE consolidado: fechas de cambio, artículos modificados y texto nuevo. Solo comprueba.\"\"\"\n    bad = 0\n    with db.connect(db_path) as conn:\n        for r in verify_mod.verify(conn, boe):\n            bad += not (r.dates_ok and r.targets_ok and not r.text_missing)\n            mark = lambda ok: \"✓\" if ok else \"✗\"\n            typer.echo(f\"{r.norm_id:12} fechas {mark(r.dates_ok)} ({len(r.our_dates)} de {len(r.boe_dates)})  \"\n                       f\"artículos tocados {mark(r.targets_ok)} ({len(r.our_targets)} de {len(r.boe_targets)})  \"\n                       f\"texto nuevo {r.text_exact}/{r.text_checked}\")\n            if not r.dates_ok:\n                typer.echo(f\"    BOE {sorted(r.boe_dates)}  nosotros {sorted(r.our_dates)}\")\n            if not r.targets_ok:\n                typer.echo(f\"    BOE {sorted(r.boe_targets)}  nosotros {sorted(r.our_targets)}\")\n            for m in r.text_missing:\n                typer.echo(f\"    texto no encontrado en el BOE: {m}\")\n        skipped = {op for a in apply_mod.apply_all(conn) for op, _ in a.skipped}\n        typer.echo(\"\\nTexto completo, artículo por artículo y versión por versión:\")\n        for t in verify_mod.verify_text(conn, boe, skipped):\n            unexplained = [d for d in t.divergences if d.kind in (\"text\", \"missing\")]\n            bad += bool(unexplained)\n            typer.echo(f\"{t.norm_id:12} {t.exact + t.expected}/{t.checked} idénticos\"\n                       f\"  ({sum(d.kind == 'known' for d in t.divergences)} en revisión,\"\n                       f\" {sum(d.kind == 'source_defect' for d in t.divergences)} defecto de la fuente,\"\n                       f\" {len(unexplained)} sin explicar)\")\n            for d in t.divergences:\n                typer.echo(f\"    [{d.kind}] {d.unit} desde {d.on}: {d.detail[:150]}\")\n    if bad:\n        raise typer.Exit(1)",
     "what": "`bocm verify`: compara con el BOE (fechas, artículos y texto) y muestra ✓ o ✗ por ley.",
     "why": "Sale con error si algo no coincide: se puede usar en una integración continua.",
     "steps": []
    },
    {
     "name": "apply_cmd",
     "kind": "comando",
     "lines": [
      198,
      205
     ],
     "code": "@app.command(\"apply\")\ndef apply_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\")) -> None:\n    \"\"\"Reproduce las operaciones sobre cada norma y rehace sus versiones. Informa de lo que no pudo aplicar.\"\"\"\n    with db.connect(db_path) as conn:\n        for a in apply_mod.apply_all(conn):\n            typer.echo(f\"{a.norm_id}: {a.applied} aplicadas, {len(a.skipped)} saltadas\")\n            for op_id, why in a.skipped:\n                typer.echo(f\"    {op_id}: {why}\")",
     "what": "`bocm apply`: reproduce las operaciones sobre cada norma, rehace sus versiones e informa de lo que tuvo que saltarse y por qué.",
     "why": "Se puede ejecutar de nuevo sin riesgo: las versiones son datos derivados y se rehacen siempre igual.",
     "steps": []
    },
    {
     "name": "text_cmd",
     "kind": "comando",
     "lines": [
      208,
      227
     ],
     "code": "@app.command(\"text\")\ndef text_cmd(norm: str = typer.Argument(..., help=\"p. ej. «Ley 6/2016»\"), article: str = typer.Argument(..., help=\"p. ej. 13\"),\n             on: str = typer.Argument(..., help=\"fecha AAAA-MM-DD\"),\n             as_of: str = typer.Option(None, \"--as-of\", help=\"solo publicaciones hasta esta fecha\"),\n             db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\")) -> None:\n    \"\"\"Texto en vigor de un artículo en una fecha, con las publicaciones de las que sale.\"\"\"\n    with db.connect(db_path) as conn:\n        r = apply_mod.text_at(conn, norm, article, on, as_of)\n    if r is None:\n        typer.echo(\"No existe esa norma o ese artículo, o no estaba en vigor en esa fecha.\")\n        raise typer.Exit(1)\n    typer.echo(r.text)\n    for w in r.warnings:\n        typer.echo(f\"\\n⚠ Este artículo tiene una operación pendiente de revisión: {w}\")\n    typer.echo(\"\\nProcede de:\")\n    groups: dict[tuple[str, str, str], list[str]] = {}\n    for s in r.sources:\n        groups.setdefault((s.pub_id, s.op_type, s.valid_from), []).append(s.unit)\n    for (pub, op_type, since), units in groups.items():\n        typer.echo(f\"  {pub}  ({op_type}, desde {since}: {len(units)} unidad(es), p. ej. {units[0]})\")",
     "what": "`bocm text \"Ley 6/2016\" 13 2023-04-16`: muestra el texto en vigor de un artículo en una fecha y las publicaciones de las que sale. Con `--as-of` solo usa publicaciones hasta ese día.",
     "why": "Es la pregunta del caso hecha comando.",
     "steps": []
    },
    {
     "name": "review_cmd",
     "kind": "comando",
     "lines": [
      230,
      241
     ],
     "code": "@app.command(\"review\")\ndef review_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\"),\n               out: Path = typer.Option(Path(\"results/review_queue.csv\"), \"--out\", help=\"CSV de salida\")) -> None:\n    \"\"\"Lista lo que una persona tiene que revisar y lo guarda en CSV (las derogaciones genéricas solo salen con `build`).\"\"\"\n    with db.connect(db_path) as conn:\n        skipped = {op: why for a in apply_mod.apply_all(conn) for op, why in a.skipped}\n        items = review_mod.build_queue(conn, skipped)\n    review_mod.write_csv(items, out)\n    from collections import Counter\n    for kind, n in sorted(Counter(i.kind for i in items).items()):\n        typer.echo(f\"{kind:15} {n}\")\n    typer.echo(f\"{len(items)} elementos en {out}\")",
     "what": "`bocm review`: escribe la cola de revisión en `results/review_queue.csv` y cuenta los elementos por tipo.",
     "why": "`bocm build` también la escribe.",
     "steps": []
    },
    {
     "name": "site_cmd",
     "kind": "comando",
     "lines": [
      244,
      253
     ],
     "code": "@app.command(\"site\")\ndef site_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\"),\n             out: Path = typer.Option(Path(\"results/viewer/index.html\"), \"--out\", help=\"HTML de salida\"),\n             boe: Path = typer.Option(Path(\"data/boe\"), \"--boe\", help=\"Respuestas del BOE guardadas (marca «idéntico al BOE»)\")) -> None:\n    \"\"\"Genera el visor HTML estático: norma + fecha + artículo → texto en vigor, fuentes y avisos.\"\"\"\n    with db.connect(db_path) as conn:\n        skipped = {op for a in apply_mod.apply_all(conn) for op, _ in a.skipped}\n        data = site_mod.build_data(conn, boe, skipped)\n    site_mod.write_viewer(data, out)\n    typer.echo(f\"{sum(len(n['articles']) for n in data['norms'])} artículos y disposiciones en {out}\")",
     "what": "`bocm site`: genera `results/viewer/index.html`, el visor que se abre en el navegador.",
     "why": "`bocm build` también lo genera.",
     "steps": []
    },
    {
     "name": "export_cmd",
     "kind": "comando",
     "lines": [
      256,
      264
     ],
     "code": "@app.command(\"export\")\ndef export_cmd(db_path: Path = typer.Option(db.DEFAULT_DB, \"--db\", help=\"Archivo SQLite\"),\n               out: Path = typer.Option(Path(\"results\"), \"--out\", help=\"Carpeta de resultados\"),\n               boe: Path = typer.Option(Path(\"data/boe\"), \"--boe\", help=\"Respuestas del BOE guardadas\")) -> None:\n    \"\"\"Escribe results/: JSON y Markdown por norma, verification.csv y summary.json.\"\"\"\n    with db.connect(db_path) as conn:\n        skipped = {op for a in apply_mod.apply_all(conn) for op, _ in a.skipped}\n        summary = export_mod.export(conn, out, boe, skipped)\n    typer.echo(json.dumps(summary, ensure_ascii=False, indent=1))",
     "what": "`bocm export`: escribe `results/` (JSON y Markdown por norma, verification.csv y summary.json).",
     "why": "`bocm build` también lo hace.",
     "steps": []
    }
   ],
   "usedBy": []
  },
  {
   "file": "pipeline.py",
   "role": "El director de orquesta",
   "one": "Ejecuta todos los pasos en orden, de cero.",
   "purpose": "Reconstruye la base de datos entera desde los XML ya guardados: crea la BD, registra los archivos, clasifica, trocea las leyes base y lee las instrucciones de los actos modificadores y las correcciones. Es determinista: la misma entrada da siempre la misma base de datos. Lo usa el comando `bocm build`.",
   "lines": 56,
   "deps": [
    "apply.py",
    "classify.py",
    "db.py",
    "extract.py",
    "ingest.py",
    "load.py"
   ],
   "parts": [
    {
     "name": "Scope",
     "kind": "clase",
     "lines": [
      14,
      17
     ],
     "code": "@dataclass\nclass Scope:\n    base: list[str] = field(default_factory=list)      # leyes base: se trocean\n    acts: list[str] = field(default_factory=list)      # actos modificadores y correcciones: se leen sus instrucciones",
     "what": "El alcance: qué publicaciones son leyes base y cuáles son actos modificadores o correcciones.",
     "why": "Está en `data/scope_ids.txt`, a la vista de todos.",
     "steps": []
    },
    {
     "name": "read_scope",
     "kind": "función",
     "lines": [
      20,
      29
     ],
     "code": "def read_scope(path: Path) -> Scope:\n    \"\"\"`data/scope_ids.txt`: los identificadores bajo un comentario «# Leyes base» son bases; el resto, actos.\"\"\"\n    scope, section = Scope(), \"acts\"\n    for raw in path.read_text().splitlines():\n        line = raw.split(\"#\")[0].strip()\n        if raw.strip().startswith(\"#\") and not line:\n            section = \"base\" if \"base\" in raw.lower() else \"acts\"\n        elif line:\n            getattr(scope, section).append(line.split()[0])\n    return scope",
     "what": "Lee `data/scope_ids.txt`: lo que va bajo el comentario «Leyes base» son bases; el resto, actos.",
     "why": "Un archivo de texto sencillo que cualquiera puede revisar.",
     "steps": []
    },
    {
     "name": "BuildResult",
     "kind": "clase",
     "lines": [
      32,
      42
     ],
     "code": "@dataclass\nclass BuildResult:\n    ingested: list[ingest.Result]\n    loaded: list[load.Loaded]\n    extracted: list[extract.Report]\n    applied: list[apply.ApplyReport]\n\n    @property\n    def problems(self) -> int:\n        return (sum(not r.ok for r in self.ingested) + sum(r.status == \"error\" for r in self.loaded)\n                + sum(r.status == \"error\" for r in self.extracted))",
     "what": "Lo que devuelve la reconstrucción: resultados de ingesta, de carga y de extracción.",
     "why": "Permite contar problemas en un solo sitio.",
     "steps": []
    },
    {
     "name": "build",
     "kind": "función",
     "lines": [
      45,
      56
     ],
     "code": "def build(db_path: Path, raw_dir: Path, scope: Scope) -> BuildResult:\n    db.init_db(db_path, overwrite=True)\n    with db.connect(db_path) as conn:\n        ids = [*scope.base, *scope.acts]\n        ingested = ingest.ingest(conn, ids, raw_dir, fetch=None)\n        classify.classify(conn)\n        loaded = [load.load_norm(conn, pub_id) for pub_id in scope.base]\n        dates = dict(conn.execute(\"SELECT pub_id, date_published FROM publication\").fetchall())\n        acts = sorted(scope.acts, key=lambda p: (dates.get(p, \"\"), p))\n        extracted = [extract.extract(conn, pub_id) for pub_id in acts]\n        applied = apply.apply_all(conn)\n    return BuildResult(ingested, loaded, extracted, applied)",
     "what": "Reconstruye todo de cero: crea la BD, registra los XML (sin red), clasifica, carga las leyes base y extrae los actos por orden de fecha.",
     "why": "Reproducibilidad: es el comando que demuestra que todo sale de los XML guardados.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py"
   ]
  },
  {
   "file": "apply.py",
   "role": "El aplicador",
   "one": "Reproduce los cambios en orden y construye el texto de cada fecha.",
   "purpose": "Parte del texto original (`load`) y de las operaciones (`extract`) y las reproduce por orden de fecha: sustituir cambia el texto, añadir crea una unidad nueva en su sitio, suprimir y derogar cierran la unidad el día anterior. Cada cambio crea una versión nueva con su fecha de inicio y fin y la enlaza con la operación de la que sale. Si una operación no se puede aplicar con seguridad, se salta y se explica; nunca adivina. `text_at` responde la pregunta del caso: el texto de un artículo en una fecha y las publicaciones de las que sale.",
   "lines": 470,
   "deps": [
    "enums.py",
    "extract.py",
    "load.py",
    "refs.py",
    "split.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      28,
      30
     ],
     "code": "APPLY_TYPES = (OpType.ADD, OpType.REPLACE, OpType.DELETE, OpType.REPEAL)\nSUFFIXES = (\"bis\", \"ter\", \"quater\", \"quinquies\", \"sexies\", \"septies\", \"octies\", \"nonies\", \"decies\")\nFAR_FUTURE = \"9999-12-31\"",
     "what": "Qué tipos de operación se reproducen (añadir, sustituir, suprimir, derogar), los sufijos «bis, ter, quater…» y la fecha lejana usada como «sin fin».",
     "why": "Los sufijos permiten ordenar «2 bis» entre el 2 y el 3.",
     "steps": []
    },
    {
     "name": "Skip",
     "kind": "clase",
     "lines": [
      33,
      34
     ],
     "code": "class Skip(Exception):\n    \"\"\"La operación no se puede aplicar con seguridad: se salta y se explica por qué.\"\"\"",
     "what": "Error especial: «esta operación no se puede aplicar con seguridad».",
     "why": "No es un fallo del programa: se anota el motivo y se sigue con la siguiente. Es la forma de no adivinar.",
     "steps": []
    },
    {
     "name": "ApplyReport",
     "kind": "clase",
     "lines": [
      37,
      41
     ],
     "code": "@dataclass\nclass ApplyReport:\n    norm_id: str\n    applied: int = 0\n    skipped: list[tuple[str, str]] = field(default_factory=list)     # (op_id, motivo)",
     "what": "Informe de aplicar una norma: cuántas operaciones se aplicaron y cuáles se saltaron, con el motivo.",
     "why": "Alimenta la cola de revisión.",
     "steps": []
    },
    {
     "name": "_day_before",
     "kind": "función",
     "lines": [
      46,
      47
     ],
     "code": "def _day_before(iso: str) -> str:\n    return (date.fromisoformat(iso) - timedelta(days=1)).isoformat()",
     "what": "El día anterior a una fecha.",
     "why": "Una versión termina el día antes de que empiece la siguiente.",
     "steps": []
    },
    {
     "name": "_sort_key",
     "kind": "función",
     "lines": [
      50,
      69
     ],
     "code": "def _sort_key(unit_type: str, designation: str) -> tuple | None:\n    \"\"\"Clave para saber dónde va una unidad nueva entre sus hermanas (2 < 2 bis < 3; a < b). None = no se sabe.\"\"\"\n    d = designation.strip().lower()\n    if unit_type == \"article\":\n        m = re.match(r\"art[ií]culo\\s+(\\d+)(?:\\s+(\\w+))?$\", d)\n        if m:\n            suffix = m.group(2)\n            return (int(m.group(1)), SUFFIXES.index(suffix) + 1 if suffix in SUFFIXES else 0)\n        return None\n    if unit_type == \"paragraph\":\n        m = re.match(r\"(\\w+)(?:\\s+(\\w+))?$\", d)\n        if m:\n            n = int(m.group(1)) if m.group(1).isdigit() else word_to_int(m.group(1))\n            suffix = m.group(2)\n            if n is not None:\n                return (n, SUFFIXES.index(suffix) + 1 if suffix in SUFFIXES else 0)\n        return None\n    if unit_type == \"letter\" and len(d) == 1:\n        return (ord(d), 0)\n    return None",
     "what": "Clave de orden de una unidad nueva entre sus hermanas: artículo 2 < 2 bis < 3; apartado «Dos» = 2; letra a < b.",
     "why": "Con ella se decide dónde se inserta lo añadido.",
     "steps": []
    },
    {
     "name": "Replay",
     "kind": "clase",
     "lines": [
      72,
      193
     ],
     "code": "class Replay:\n    \"\"\"Estado de una norma mientras se reproducen sus operaciones (todo vive en la base de datos).\"\"\"\n\n    def __init__(self, conn: sqlite3.Connection, norm_id: str):\n        self.conn, self.norm_id = conn, norm_id\n\n    # ---- lectura\n    def open_version(self, unit_id: str):\n        return self.conn.execute(\"SELECT * FROM unit_version WHERE unit_id = ? AND valid_until IS NULL\", (unit_id,)).fetchone()\n\n    def children(self, unit_id: str | None) -> list[sqlite3.Row]:\n        \"\"\"Hijas con versión vigente (no suprimidas), por orden.\"\"\"\n        return self.conn.execute(\n            \"SELECT u.unit_id, u.unit_type, u.position, v.designation, v.version_id, v.content, v.valid_from \"\n            \"FROM unit u JOIN unit_version v ON v.unit_id = u.unit_id AND v.valid_until IS NULL \"\n            \"WHERE u.norm_id = ? AND u.parent_id IS ? ORDER BY u.position\", (self.norm_id, unit_id)).fetchall()\n\n    def descendants(self, unit_id: str) -> list[sqlite3.Row]:\n        return self.conn.execute(\n            \"WITH RECURSIVE sub(unit_id) AS (SELECT unit_id FROM unit WHERE parent_id = ? UNION ALL \"\n            \"SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) \"\n            \"SELECT u.unit_id, u.unit_type, v.designation, v.version_id FROM sub JOIN unit u USING (unit_id) \"\n            \"JOIN unit_version v ON v.unit_id = u.unit_id AND v.valid_until IS NULL\", (unit_id,)).fetchall()\n\n    def resolve(self, path: list[tuple[str, str]]) -> str:\n        \"\"\"unit_id de la unidad `path` vigente, o Skip si no existe, es ambigua o no se puede numerar («punto»).\"\"\"\n        parent: str | None = None\n        for kind, des in path:\n            types = _TYPES.get(kind)\n            if types is None:\n                raise Skip(\"el BOCM no numera los «puntos»: no se sabe a cuál se refiere\")\n            if parent is None:\n                rows = self.conn.execute(\n                    \"SELECT u.unit_id, u.unit_type, v.designation FROM unit u JOIN unit_version v \"\n                    \"ON v.unit_id = u.unit_id AND v.valid_until IS NULL WHERE u.norm_id = ?\", (self.norm_id,)).fetchall()\n            else:\n                rows = self.descendants(parent)\n            hit = [r[\"unit_id\"] for r in rows if r[\"unit_type\"] in types and _canon(r[\"designation\"]) == _canon(des)]\n            if len(hit) != 1:\n                raise Skip(f\"«{des}»: {'no existe' if not hit else f'hay {len(hit)} coincidencias'} en el texto vigente\")\n            parent = hit[0]\n        return parent  # type: ignore[return-value]\n\n    # ---- escritura\n    def link(self, version_id: str, op_id: str) -> None:\n        self.conn.execute(\"INSERT OR IGNORE INTO version_operation (version_id, op_id) VALUES (?,?)\", (version_id, op_id))\n\n    def new_version(self, unit_id: str, designation: str, content: str, valid_from: str, op_id: str) -> None:\n        \"\"\"Cierra la versión vigente el día anterior y abre otra con el texto nuevo (si cambia algo).\"\"\"\n        cur = self.open_version(unit_id)\n        if cur is not None:\n            if cur[\"designation\"] == designation and cur[\"content\"] == content:\n                self.link(cur[\"version_id\"], op_id)                  # mismo texto: no hay versión nueva\n                return\n            if cur[\"valid_from\"] >= valid_from:\n                raise Skip(f\"otra operación ya cambió esta unidad el {cur['valid_from']}\")\n            self.conn.execute(\"UPDATE unit_version SET valid_until = ? WHERE version_id = ?\",\n                              (_day_before(valid_from), cur[\"version_id\"]))\n        n = self.conn.execute(\"SELECT count(*) FROM unit_version WHERE unit_id = ?\", (unit_id,)).fetchone()[0] + 1\n        vid = f\"v-{unit_id}-{n}\"\n        self.conn.execute(\"INSERT INTO unit_version (version_id, unit_id, designation, content, valid_from, valid_until) \"\n                          \"VALUES (?,?,?,?,?,NULL)\", (vid, unit_id, designation, content, valid_from))\n        self.link(vid, op_id)\n\n    def close(self, unit_id: str, until: str, op_id: str) -> None:\n        \"\"\"Suprime la unidad y todo lo que cuelga de ella: su última versión termina el día anterior.\"\"\"\n        for uid in [unit_id, *(r[\"unit_id\"] for r in self.descendants(unit_id))]:\n            cur = self.open_version(uid)\n            if cur is None:\n                continue\n            if cur[\"valid_from\"] > until:\n                raise Skip(f\"«{cur['designation']}» ya tenía un cambio posterior a esa fecha\")\n            self.conn.execute(\"UPDATE unit_version SET valid_until = ? WHERE version_id = ?\", (until, cur[\"version_id\"]))\n            self.link(cur[\"version_id\"], op_id)\n\n    def container_of_neighbour(self, kind: str, designation: str) -> str | None:\n        \"\"\"Una unidad añadida sin decir dónde («un artículo 7 bis») va con la que le precede: mismo título y capítulo.\"\"\"\n        if kind != \"article\":\n            return None\n        key = _sort_key(\"article\", designation)\n        rows = self.conn.execute(\n            \"SELECT u.parent_id, v.designation FROM unit u JOIN unit_version v ON v.unit_id = u.unit_id AND v.valid_until IS NULL \"\n            \"WHERE u.norm_id = ? AND u.unit_type = 'article'\", (self.norm_id,)).fetchall()\n        before = [(k, r[\"parent_id\"]) for r in rows if key and (k := _sort_key(\"article\", r[\"designation\"])) and k < key]\n        if not before:\n            raise Skip(\"no hay un artículo anterior que indique en qué título o capítulo va\")\n        return max(before, key=lambda x: x[0])[1]\n\n    def position_for(self, parent: str | None, unit_type: str, designation: str) -> int:\n        sibs = self.children(parent)\n        key = _sort_key(unit_type, designation)\n        if key is None:\n            return (sibs[-1][\"position\"] + POSITION_STEP) if sibs else POSITION_STEP\n        before = [s for s in sibs if s[\"unit_type\"] == unit_type and (k := _sort_key(unit_type, s[\"designation\"])) and k < key]\n        if not before:\n            if not sibs:\n                return POSITION_STEP\n            first = sibs[0][\"position\"]\n            if first < 2:\n                raise Skip(\"no hay hueco de posiciones antes de la primera unidad\")\n            return first // 2\n        prev = max(before, key=lambda s: _sort_key(unit_type, s[\"designation\"]))\n        after = [s for s in sibs if s[\"position\"] > prev[\"position\"]]\n        if not after:\n            return prev[\"position\"] + POSITION_STEP\n        pos = (prev[\"position\"] + after[0][\"position\"]) // 2\n        if pos == prev[\"position\"]:\n            raise Skip(\"no hay hueco de posiciones entre las unidades vecinas\")\n        return pos\n\n    def add_unit(self, op_id: str, parent: str | None, unit_type: str, designation: str, content: str, valid_from: str) -> str:\n        seq = self.conn.execute(\"SELECT count(*) FROM unit WHERE norm_id = ? AND unit_id LIKE ?\",\n                                (self.norm_id, f\"{self.norm_id}:n-{op_id[3:]}-%\")).fetchone()[0] + 1\n        unit_id = f\"{self.norm_id}:n-{op_id[3:]}-{seq}\"\n        pos = self.position_for(parent, unit_type, designation)\n        self.conn.execute(\"INSERT INTO unit (unit_id, norm_id, unit_type, parent_id, position) VALUES (?,?,?,?,?)\",\n                          (unit_id, self.norm_id, unit_type, parent, pos))\n        vid = f\"v-{unit_id}-1\"\n        self.conn.execute(\"INSERT INTO unit_version (version_id, unit_id, designation, content, valid_from, valid_until) \"\n                          \"VALUES (?,?,?,?,?,NULL)\", (vid, unit_id, designation, content, valid_from))\n        self.link(vid, op_id)\n        return unit_id",
     "what": "El estado de una norma mientras se reproducen sus cambios: busca unidades, abre y cierra versiones, calcula posiciones y crea unidades nuevas.",
     "why": "Todo vive en la base de datos, así que cada paso es una consulta o escritura y se puede deshacer si algo falla.",
     "steps": []
    },
    {
     "name": "Fragment",
     "kind": "clase",
     "lines": [
      198,
      209
     ],
     "code": "@dataclass\nclass Fragment:\n    \"\"\"El texto nuevo de una operación ya troceado: la unidad (`top`) y lo que cuelga de ella.\"\"\"\n    nodes: list[Node]\n    top: int\n\n    @property\n    def own(self) -> str:\n        return self.nodes[self.top].content\n\n    def kids(self, idx: int) -> list[Node]:\n        return [n for n in self.nodes if n.parent == idx]",
     "what": "El texto nuevo de una operación ya troceado: la unidad y lo que cuelga de ella.",
     "why": "Un artículo nuevo puede traer apartados y letras: hay que crear cada unidad.",
     "steps": []
    },
    {
     "name": "parse_fragment",
     "kind": "función",
     "lines": [
      212,
      222
     ],
     "code": "def parse_fragment(new_text: str, unit_type: str) -> Fragment:\n    nodes = split_fragment(new_text)\n    root = nodes[0]\n    kids = [n for n in nodes if n.parent == 0]\n    if root.designation:                                   # «Artículo 2 bis.  Título»: la raíz es el artículo\n        return Fragment(nodes, 0)\n    if unit_type in (\"paragraph\", \"letter\") and len(kids) == 1 and not root.lines:\n        return Fragment(nodes, kids[0].idx)                # «2.  Texto…»: la unidad es el apartado\n    if unit_type in (\"paragraph\", \"letter\") and kids:\n        raise Skip(\"el texto nuevo trae varias unidades para un solo destino\")\n    return Fragment(nodes, 0)                              # texto suelto (disposición, capítulo…)",
     "what": "Trocea el texto nuevo y averigua cuál es la unidad que sustituye o se añade (un artículo, un apartado suelto…).",
     "why": "Si el texto trae varias unidades para un solo destino, se salta: no se sabe cuál es.",
     "steps": []
    },
    {
     "name": "_set_subtree",
     "kind": "función",
     "lines": [
      225,
      240
     ],
     "code": "def _set_subtree(rp: Replay, frag: Fragment, idx: int, unit_id: str, valid_from: str, op_id: str) -> None:\n    \"\"\"Sustituye el contenido de `unit_id` y de sus hijas por el del fragmento; lo que no esté en el fragmento se suprime.\"\"\"\n    cur = rp.open_version(unit_id)\n    rp.new_version(unit_id, cur[\"designation\"], frag.nodes[idx].content, valid_from, op_id)\n    existing = {(c[\"unit_type\"], _canon(c[\"designation\"])): c for c in rp.children(unit_id)}\n    seen = set()\n    for kid in frag.kids(idx):\n        key = (kid.unit_type.value, _canon(kid.designation))\n        seen.add(key)\n        if key in existing:\n            _set_subtree(rp, frag, kid.idx, existing[key][\"unit_id\"], valid_from, op_id)\n        else:\n            _add_subtree(rp, frag, kid.idx, unit_id, valid_from, op_id)\n    for key, c in existing.items():\n        if key not in seen:\n            rp.close(c[\"unit_id\"], _day_before(valid_from), op_id)",
     "what": "Sustituye el texto de una unidad y de sus hijas: lo que coincide se cambia, lo nuevo se añade y lo que ya no está se suprime.",
     "why": "Sustituir un artículo entero sustituye también sus apartados.",
     "steps": []
    },
    {
     "name": "_add_subtree",
     "kind": "función",
     "lines": [
      243,
      250
     ],
     "code": "def _add_subtree(rp: Replay, frag: Fragment, idx: int, parent: str | None, valid_from: str, op_id: str,\n                 designation: str | None = None, unit_type: str | None = None) -> str:\n    node = frag.nodes[idx]\n    unit_id = rp.add_unit(op_id, parent, unit_type or node.unit_type.value, designation or node.designation,\n                          node.content, valid_from)\n    for kid in frag.kids(idx):\n        _add_subtree(rp, frag, kid.idx, unit_id, valid_from, op_id)\n    return unit_id",
     "what": "Crea una unidad nueva con todo lo que cuelga de ella.",
     "why": "Una letra o un artículo añadido pueden traer sus propios apartados.",
     "steps": []
    },
    {
     "name": "_target_path",
     "kind": "función",
     "lines": [
      255,
      256
     ],
     "code": "def _target_path(target: str) -> list[tuple[str, str]]:\n    return parse_path(target.split(\" › \", 1)[1])",
     "what": "Lee el destino guardado («Ley 6/2016 › Artículo 13 › apartado 2») como camino.",
     "why": "Vuelve a entender lo que escribió el extractor.",
     "steps": []
    },
    {
     "name": "_do_replace",
     "kind": "función",
     "lines": [
      259,
      270
     ],
     "code": "def _do_replace(rp: Replay, op: sqlite3.Row) -> None:\n    path = _target_path(op[\"target\"])\n    unit_id = rp.resolve(path)\n    if not op[\"new_text\"]:\n        raise Skip(\"la operación no trae texto nuevo\")\n    utype = rp.conn.execute(\"SELECT unit_type FROM unit WHERE unit_id = ?\", (unit_id,)).fetchone()[0]\n    frag = parse_fragment(op[\"new_text\"], utype)\n    if utype == \"article\" and not frag.nodes[frag.top].heading:\n        # el BOCM a veces cita solo el cuerpo («El artículo 20 queda redactado así: «…»»): el título del artículo se conserva\n        old_heading = rp.open_version(unit_id)[\"content\"].split(\"\\n\", 1)[0]\n        frag.nodes[frag.top].heading = old_heading\n    _set_subtree(rp, frag, frag.top, unit_id, op[\"effect_from\"], op[\"op_id\"])",
     "what": "Aplica «sustituir»: valida que el destino existe y que hay texto nuevo, y cambia la unidad.",
     "why": "Antes de cambiar nada se comprueba el destino.",
     "steps": []
    },
    {
     "name": "_do_add",
     "kind": "función",
     "lines": [
      273,
      286
     ],
     "code": "def _do_add(rp: Replay, op: sqlite3.Row) -> None:\n    path = _target_path(op[\"target\"])\n    if len(path) < 2 and path[0][0] == \"paragraph\":\n        raise Skip(\"falta el artículo al que se añade\")\n    kind, des = path[-1]\n    parent = rp.resolve(path[:-1]) if len(path) > 1 else rp.container_of_neighbour(kind, des)\n    if not op[\"new_text\"]:\n        raise Skip(\"la operación no trae texto nuevo\")\n    types = _TYPES[kind]\n    if any(c[\"unit_type\"] in types and _canon(c[\"designation\"]) == _canon(des) for c in rp.children(parent)):\n        raise Skip(f\"«{des}» ya existe en el texto vigente\")\n    frag = parse_fragment(op[\"new_text\"], types[0])\n    unit_type = types[0] if kind != \"provision\" else _provision_type(des)\n    _add_subtree(rp, frag, frag.top, parent, op[\"effect_from\"], op[\"op_id\"], designation=des, unit_type=unit_type)",
     "what": "Aplica «añadir»: busca el contenedor, comprueba que no existe ya y crea la unidad en su sitio.",
     "why": "Si la instrucción no dice dónde (artículo 7 bis), va junto al artículo anterior.",
     "steps": []
    },
    {
     "name": "_provision_type",
     "kind": "función",
     "lines": [
      289,
      295
     ],
     "code": "def _provision_type(designation: str) -> str:\n    d = designation.lower()\n    for word, t in ((\"adicional\", UnitType.ADDITIONAL_PROVISION), (\"transitoria\", UnitType.TRANSITIONAL_PROVISION),\n                    (\"derogatoria\", UnitType.REPEALING_PROVISION), (\"final\", UnitType.FINAL_PROVISION)):\n        if word in d:\n            return t.value\n    raise Skip(f\"no se sabe qué tipo de disposición es «{designation}»\")",
     "what": "Deduce si una disposición es adicional, transitoria, derogatoria o final por su nombre.",
     "why": "Se guarda el tipo para poder ordenarlas y buscarlas.",
     "steps": []
    },
    {
     "name": "_do_remove",
     "kind": "función",
     "lines": [
      298,
      300
     ],
     "code": "def _do_remove(rp: Replay, op: sqlite3.Row) -> None:\n    unit_id = rp.resolve(_target_path(op[\"target\"]))\n    rp.close(unit_id, _day_before(op[\"effect_from\"]), op[\"op_id\"])",
     "what": "Aplica «suprimir» y «derogar»: la unidad y lo que cuelga de ella terminan el día anterior a la fecha de efecto.",
     "why": "No se borra nada: se cierra la versión, así sigue consultable en fechas anteriores.",
     "steps": []
    },
    {
     "name": "_apply_corrections",
     "kind": "función",
     "lines": [
      303,
      330
     ],
     "code": "def _apply_corrections(rp: Replay, ops: list[sqlite3.Row], rep: ApplyReport) -> None:\n    \"\"\"Corrige la numeración («Donde dice 4 debe decir 2»). Cada corrección se resuelve contra el texto original y\n    se aplican todas a la vez; si dos corrigen la misma unidad, no se sabe cuál manda y se saltan las dos.\"\"\"\n    by_pub: dict[str, list[sqlite3.Row]] = {}\n    for op in ops:\n        by_pub.setdefault(op[\"source_pub_id\"], []).append(op)\n    for group in by_pub.values():\n        resolved: list[tuple[sqlite3.Row, str]] = []\n        for op in group:\n            try:\n                resolved.append((op, rp.resolve(_target_path(op[\"target\"]))))\n            except Skip as e:\n                rep.skipped.append((op[\"op_id\"], str(e)))\n        count: dict[str, int] = {}\n        for _, uid in resolved:\n            count[uid] = count.get(uid, 0) + 1\n        for op, uid in resolved:\n            if count[uid] > 1:\n                rep.skipped.append((op[\"op_id\"], \"otra corrección del mismo acto cambia la misma unidad: no se sabe cuál manda\"))\n                continue\n            new = op[\"new_text\"]\n            if not new:\n                rep.skipped.append((op[\"op_id\"], \"la corrección no trae el texto nuevo\"))\n                continue\n            for v in rp.conn.execute(\"SELECT version_id, designation FROM unit_version WHERE unit_id = ?\", (uid,)).fetchall():\n                rp.conn.execute(\"UPDATE unit_version SET designation = ? WHERE version_id = ?\", (new, v[\"version_id\"]))\n                rp.link(v[\"version_id\"], op[\"op_id\"])\n            rep.applied += 1",
     "what": "Aplica las correcciones de numeración. Se resuelven todas contra el texto original y se aplican a la vez; si dos tocan la misma unidad, se saltan las dos.",
     "why": "Cambian las versiones que ya existen (retroactivo), no crean una nueva. Si hay conflicto, no se sabe cuál manda.",
     "steps": []
    },
    {
     "name": "apply_norm",
     "kind": "función",
     "lines": [
      333,
      363
     ],
     "code": "def apply_norm(conn: sqlite3.Connection, norm_id: str, as_of: str | None = None) -> ApplyReport:\n    \"\"\"Rehace las versiones de una norma. `as_of` (AAAA-MM-DD): solo cuentan las publicaciones hasta ese día.\"\"\"\n    number = conn.execute(\"SELECT number FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone()\n    if number is None:\n        raise ValueError(f\"la norma {norm_id} no existe\")\n    rep = ApplyReport(norm_id)\n    rows = conn.execute(\n        \"SELECT o.*, p.date_published FROM operation o JOIN publication p ON p.pub_id = o.source_pub_id \"\n        \"WHERE o.status = 'applied' AND o.op_type != 'create' AND o.target LIKE ? AND p.date_published <= ? \"\n        \"ORDER BY o.effect_from, p.date_published, o.op_id\", (f\"% {number[0]} ›%\", as_of or FAR_FUTURE)).fetchall()\n    reset_units(conn, norm_id)\n    rp = Replay(conn, norm_id)\n    try:\n        _apply_corrections(rp, [r for r in rows if r[\"op_type\"] == OpType.CORRECT], rep)\n        for op in rows:\n            if op[\"op_type\"] not in APPLY_TYPES:\n                continue\n            conn.execute(\"SAVEPOINT op\")\n            try:\n                {\"add\": _do_add, \"replace\": _do_replace, \"delete\": _do_remove, \"repeal\": _do_remove}[op[\"op_type\"]](rp, op)\n                conn.execute(\"RELEASE op\")\n                rep.applied += 1\n            except Skip as e:\n                conn.execute(\"ROLLBACK TO op\")\n                conn.execute(\"RELEASE op\")\n                rep.skipped.append((op[\"op_id\"], str(e)))\n        conn.commit()\n    except Exception:\n        conn.rollback()\n        raise\n    return rep",
     "what": "Rehace las versiones de una norma: restablece el texto original, aplica las correcciones y reproduce el resto de operaciones por orden de fecha. Con `as_of` solo cuenta las publicaciones hasta ese día.",
     "why": "Es repetible: da siempre el mismo resultado. Cada operación va en un punto de guardado: si falla, se deshace solo esa.",
     "steps": []
    },
    {
     "name": "apply_all",
     "kind": "función",
     "lines": [
      366,
      367
     ],
     "code": "def apply_all(conn: sqlite3.Connection) -> list[ApplyReport]:\n    return [apply_norm(conn, r[\"norm_id\"]) for r in conn.execute(\"SELECT norm_id FROM norm ORDER BY norm_id\")]",
     "what": "Aplica todas las normas.",
     "why": "Lo usa `bocm build`.",
     "steps": []
    },
    {
     "name": "Source",
     "kind": "clase",
     "lines": [
      372,
      378
     ],
     "code": "@dataclass\nclass Source:\n    pub_id: str\n    op_id: str\n    op_type: str\n    unit: str                 # designación de la unidad que cambió\n    valid_from: str",
     "what": "Una publicación de origen de un texto: qué publicación, qué operación y qué unidad.",
     "why": "Es la «procedencia» que pide el caso.",
     "steps": []
    },
    {
     "name": "TextAt",
     "kind": "clase",
     "lines": [
      381,
      388
     ],
     "code": "@dataclass\nclass TextAt:\n    norm_id: str\n    designation: str\n    on: str\n    text: str\n    sources: list[Source]\n    warnings: list[str] = field(default_factory=list)      # operaciones en revisión que afectan a este artículo",
     "what": "El resultado de una consulta: el texto y sus fuentes.",
     "why": "",
     "steps": []
    },
    {
     "name": "_render",
     "kind": "función",
     "lines": [
      391,
      401
     ],
     "code": "def _render(designation: str, unit_type: str, content: str) -> str:\n    first, _, rest = content.partition(\"\\n\")\n    if unit_type == \"paragraph\":\n        head = f\"{designation}.  {content}\"\n        return head\n    if unit_type == \"letter\":\n        return f\"{designation})  {content}\"\n    if unit_type in (\"title\", \"chapter\", \"section\"):\n        return f\"{designation}\\n{content}\" if content else designation\n    head = f\"{designation}.  {first}\" if first else designation\n    return head + (f\"\\n{rest}\" if rest else \"\")",
     "what": "Escribe una unidad con su etiqueta («2.  …», «a)  …», «Artículo 5.  Título»).",
     "why": "El texto final se parece al de una ley.",
     "steps": []
    },
    {
     "name": "_text_from_db",
     "kind": "función",
     "lines": [
      404,
      414
     ],
     "code": "def _text_from_db(conn: sqlite3.Connection, norm_id: str, article: str, on: str) -> TextAt | None:\n    row = conn.execute(\n        \"SELECT u.unit_id, u.unit_type, v.designation FROM unit u JOIN unit_version v USING (unit_id) \"\n        \"WHERE u.norm_id = ? AND u.unit_type IN ('article','additional_provision','transitional_provision',\"\n        \"'repealing_provision','final_provision','annex') AND v.valid_from <= ? AND COALESCE(v.valid_until, ?) >= ?\",\n        (norm_id, on, FAR_FUTURE, on)).fetchall()\n    want = _canon(article if re.match(r\"(?i)(art[ií]culo|disposici|anexo)\", article) else f\"Artículo {article}\")\n    hit = [r for r in row if _canon(r[\"designation\"]) == want]\n    if len(hit) != 1:\n        return None\n    return unit_text(conn, norm_id, hit[0][\"unit_id\"], on)",
     "what": "Busca el artículo en la fecha pedida y junta, en orden, las versiones vigentes ese día de él y de todo lo que cuelga.",
     "why": "Cada versión aporta además sus operaciones: de ahí sale la procedencia.",
     "steps": []
    },
    {
     "name": "unit_text",
     "kind": "función",
     "lines": [
      417,
      447
     ],
     "code": "def unit_text(conn: sqlite3.Connection, norm_id: str, unit_id: str, on: str) -> TextAt | None:\n    \"\"\"Texto de una unidad (y de lo que cuelga de ella) en la fecha `on`, con sus fuentes. None si no estaba en vigor.\"\"\"\n    lines, sources = [], []\n\n    def walk(unit_id: str) -> None:\n        v = conn.execute(\n            \"SELECT u.unit_type, v.* FROM unit_version v JOIN unit u USING (unit_id) WHERE v.unit_id = ? \"\n            \"AND v.valid_from <= ? AND COALESCE(v.valid_until, ?) >= ?\", (unit_id, on, FAR_FUTURE, on)).fetchone()\n        if v is None:\n            return\n        lines.append(_render(v[\"designation\"], v[\"unit_type\"], v[\"content\"]))\n        for r in conn.execute(\"SELECT o.op_id, o.op_type, o.source_pub_id FROM version_operation vo JOIN operation o USING (op_id) \"\n                              \"WHERE vo.version_id = ? ORDER BY o.effect_from, o.op_id\", (v[\"version_id\"],)):\n            sources.append(Source(r[\"source_pub_id\"], r[\"op_id\"], r[\"op_type\"], v[\"designation\"], v[\"valid_from\"]))\n        for c in conn.execute(\"SELECT unit_id FROM unit WHERE parent_id = ? ORDER BY position\", (unit_id,)):\n            walk(c[\"unit_id\"])\n    walk(unit_id)\n    if not lines:\n        return None\n    seen, unique = set(), []\n    for s in sources:\n        if (s.op_id, s.unit) not in seen:\n            seen.add((s.op_id, s.unit))\n            unique.append(s)\n    number = conn.execute(\"SELECT number FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone()[0]\n    designation = conn.execute(\"SELECT designation FROM unit_version WHERE unit_id = ? AND valid_from <= ? \"\n                               \"AND COALESCE(valid_until, ?) >= ?\", (unit_id, on, FAR_FUTURE, on)).fetchone()[0]\n    warnings = [f\"{o['op_type']} en revisión ({o['source_pub_id']}): {o['note']}\" for o in conn.execute(\n        \"SELECT op_type, source_pub_id, note, target FROM operation WHERE status = 'pending_review' AND target LIKE ?\",\n        (f\"% {number} › {designation}%\",)) if o[\"target\"].split(\" › \")[1] == designation]\n    return TextAt(norm_id, designation, on, \"\\n\".join(lines), unique, sorted(set(warnings)))",
     "what": "Texto de una unidad y de todo lo que cuelga de ella en una fecha, con sus fuentes y avisos. Devuelve nada si no estaba en vigor.",
     "why": "Es la pieza que usan `text_at` y el visor: por unidad en vez de por nombre, así no hay ambigüedades.",
     "steps": []
    },
    {
     "name": "text_at",
     "kind": "función",
     "lines": [
      450,
      470
     ],
     "code": "def text_at(conn: sqlite3.Connection, norm: str, article: str, on: str, as_of: str | None = None) -> TextAt | None:\n    \"\"\"Texto en vigor de un artículo o disposición en la fecha `on`, y las publicaciones de las que sale.\n\n    `norm`: «Ley 6/2016» o `law-6-2016`. `article`: «13», «Artículo 13» o «Disposición adicional segunda».\n    `as_of`: solo se usan publicaciones hasta ese día (qué sabíamos entonces). Devuelve None si no existe.\n    \"\"\"\n    r = conn.execute(\"SELECT norm_id FROM norm WHERE norm_id = ? OR norm_type || ' ' || number = ? \"\n                     \"OR ? LIKE '%' || number\", (norm, norm, norm)).fetchone()\n    if r is None:\n        return None\n    if as_of is None:\n        return _text_from_db(conn, r[\"norm_id\"], article, on)\n    mem = sqlite3.connect(\":memory:\")\n    mem.row_factory = sqlite3.Row\n    conn.backup(mem)\n    mem.execute(\"PRAGMA foreign_keys = ON\")\n    try:\n        apply_norm(mem, r[\"norm_id\"], as_of)\n        return _text_from_db(mem, r[\"norm_id\"], article, on)\n    finally:\n        mem.close()",
     "what": "La consulta del caso: texto de un artículo en una fecha. Con `as_of` rehace el cálculo en una copia en memoria con solo las publicaciones conocidas entonces.",
     "why": "Dos tiempos: cuándo rige el texto y qué sabíamos. La base de datos real no se toca.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "pipeline.py",
    "site.py",
    "verify.py"
   ]
  },
  {
   "file": "review.py",
   "role": "La cola de revisión",
   "one": "Reúne todo lo que una persona debe mirar, con el motivo.",
   "purpose": "Junta cuatro tipos de duda: operaciones que el extractor dejó en revisión, operaciones que el aplicador tuvo que saltar, derogaciones genéricas (se avisan, nunca se aplican) y defectos conocidos del XML del BOCM. Las escribe en `results/review_queue.csv`. Así nada dudoso se pierde ni se aplica a escondidas.",
   "lines": 63,
   "deps": [
    "verify.py"
   ],
   "parts": [
    {
     "name": "COLUMNS",
     "kind": "constante",
     "lines": [
      16,
      16
     ],
     "code": "COLUMNS = [\"kind\", \"norm\", \"source_pub_id\", \"op_id\", \"op_type\", \"target\", \"effect_from\", \"reason\", \"instruction\"]",
     "what": "Las columnas del CSV: tipo, norma, publicación, operación, destino, fecha, motivo e instrucción original.",
     "why": "Todo lo necesario para decidir sin abrir nada más.",
     "steps": []
    },
    {
     "name": "Item",
     "kind": "clase",
     "lines": [
      19,
      32
     ],
     "code": "@dataclass\nclass Item:\n    kind: str            # pending_review | skipped | generic_repeal | source_defect\n    norm: str\n    source_pub_id: str\n    op_id: str\n    op_type: str\n    target: str\n    effect_from: str\n    reason: str\n    instruction: str\n\n    def row(self) -> list[str]:\n        return [getattr(self, c) for c in COLUMNS]",
     "what": "Un elemento de la cola: qué es, dónde está y por qué hay que mirarlo.",
     "why": "El motivo es obligatorio: una duda sin explicar no sirve.",
     "steps": []
    },
    {
     "name": "build_queue",
     "kind": "función",
     "lines": [
      35,
      55
     ],
     "code": "def build_queue(conn: sqlite3.Connection, skipped: dict[str, str] | None = None,\n                generic_repeals: dict[str, int] | None = None) -> list[Item]:\n    \"\"\"`skipped`: op_id → motivo (lo da el aplicador). `generic_repeals`: pub_id → nº de derogaciones genéricas.\"\"\"\n    skipped = skipped or {}\n    items: list[Item] = []\n    for o in conn.execute(\"SELECT * FROM operation WHERE op_type != 'create' OR status = 'pending_review' ORDER BY op_id\"):\n        norm = o[\"target\"].split(\" › \")[0]\n        if o[\"status\"] == \"pending_review\":\n            items.append(Item(\"pending_review\", norm, o[\"source_pub_id\"], o[\"op_id\"], o[\"op_type\"], o[\"target\"],\n                              o[\"effect_from\"] or \"\", o[\"note\"] or \"sin nota\", o[\"instruction\"]))\n        elif o[\"op_id\"] in skipped:\n            items.append(Item(\"skipped\", norm, o[\"source_pub_id\"], o[\"op_id\"], o[\"op_type\"], o[\"target\"],\n                              o[\"effect_from\"] or \"\", skipped[o[\"op_id\"]], o[\"instruction\"]))\n    for pub, n in sorted((generic_repeals or {}).items()):\n        if n:\n            items.append(Item(\"generic_repeal\", \"\", pub, \"\", \"repeal\", \"\", \"\",\n                              f\"{n} derogación(es) genérica(s) («cuantas disposiciones se opongan…»): no se sabe qué derogan; no se aplican\", \"\"))\n    for (norm_id, unit), why in sorted(SOURCE_DEFECTS.items()):\n        if conn.execute(\"SELECT 1 FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone():\n            items.append(Item(\"source_defect\", norm_id, \"\", \"\", \"\", unit, \"\", why, \"\"))\n    return items",
     "what": "Recorre las operaciones y recoge las que están en revisión o se saltaron al aplicar; añade las derogaciones genéricas y los defectos conocidos de la fuente.",
     "why": "Las operaciones limpias no aparecen: la cola solo tiene trabajo humano.",
     "steps": []
    },
    {
     "name": "write_csv",
     "kind": "función",
     "lines": [
      58,
      63
     ],
     "code": "def write_csv(items: list[Item], path: Path) -> None:\n    path.parent.mkdir(parents=True, exist_ok=True)\n    with path.open(\"w\", newline=\"\", encoding=\"utf-8\") as f:\n        w = csv.writer(f)\n        w.writerow(COLUMNS)\n        w.writerows(i.row() for i in items)",
     "what": "Guarda la cola en un CSV.",
     "why": "Se puede abrir con una hoja de cálculo.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py"
   ]
  },
  {
   "file": "site.py",
   "role": "El visor",
   "one": "Genera una página web única con el texto de cada artículo en cada fecha.",
   "purpose": "Para cada artículo y disposición calcula sus puntos de cambio (las fechas en las que cambia su texto o el de algo que cuelga de él) y guarda el texto completo desde cada una, con las publicaciones de las que sale y los avisos de revisión. Todo va dentro de un HTML sin servidor: el navegador solo elige el último punto anterior a la fecha pedida, no calcula nada de derecho. Marca cada artículo como idéntico al BOE, por revisar, defecto de la fuente o automático.",
   "lines": 81,
   "deps": [
    "apply.py",
    "ingest.py",
    "verify.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      16,
      18
     ],
     "code": "TOP_TYPES = (\"article\", \"additional_provision\", \"transitional_provision\", \"repealing_provision\", \"final_provision\", \"annex\")\nNORM_NAMES = {\"law\": \"Ley\", \"decree\": \"Decreto\", \"legislative_decree\": \"Decreto Legislativo\", \"order\": \"Orden\"}\nTEMPLATE = Path(__file__).parent / \"templates\" / \"viewer.html\"",
     "what": "Los tipos de unidad que cuentan como artículo o disposición, los nombres en español de cada tipo de norma y la ruta de la plantilla HTML.",
     "why": "Los valores de la base de datos van en inglés; lo que ve el usuario, en español.",
     "steps": []
    },
    {
     "name": "_change_points",
     "kind": "función",
     "lines": [
      21,
      30
     ],
     "code": "def _change_points(conn: sqlite3.Connection, unit_id: str) -> list[str]:\n    rows = conn.execute(\n        \"WITH RECURSIVE sub(unit_id) AS (SELECT ? UNION ALL SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) \"\n        \"SELECT v.valid_from, v.valid_until FROM sub JOIN unit_version v USING (unit_id)\", (unit_id,)).fetchall()\n    pts = set()\n    for r in rows:\n        pts.add(r[\"valid_from\"])\n        if r[\"valid_until\"]:\n            pts.add((date.fromisoformat(r[\"valid_until\"]) + timedelta(days=1)).isoformat())\n    return sorted(pts)",
     "what": "Las fechas en las que cambia un artículo: el inicio de cada versión suya o de lo que cuelga de él, y el día siguiente al fin de cada una.",
     "why": "Entre dos fechas de cambio el texto es el mismo, así que basta guardar una copia por punto.",
     "steps": []
    },
    {
     "name": "build_data",
     "kind": "función",
     "lines": [
      33,
      74
     ],
     "code": "def build_data(conn: sqlite3.Connection, boe_dir: Path | None = None, skipped: set[str] = frozenset()) -> dict:\n    pubs = {r[\"pub_id\"]: dict(title=r[\"title\"], date=r[\"date_published\"], url=xml_url(r[\"pub_id\"]))\n            for r in conn.execute(\"SELECT pub_id, title, date_published FROM publication\")}\n    ops = {r[\"op_id\"]: r for r in conn.execute(\"SELECT * FROM operation\")}\n    boe_titles: dict[str, set[str]] = {}\n    verified_bad: dict[str, set[str]] = {}\n    if boe_dir is not None:\n        from .verify import verify_text\n        for norm_id, boe_id in BOE_IDS.items():\n            if (boe_dir / f\"{boe_id}.texto.xml\").exists():\n                boe_titles[norm_id] = {t for t, _, _ in boe_versions(boe_dir, boe_id)}\n        for rep in verify_text(conn, boe_dir, set(skipped)):\n            verified_bad[rep.norm_id] = {d.unit for d in rep.divergences}\n    norms = []\n    for n in conn.execute(\"SELECT * FROM norm ORDER BY norm_id\"):\n        modified_by: dict[str, set[str]] = {}\n        for o in ops.values():\n            if o[\"op_type\"] != \"create\" and f\" {n['number']} ›\" in f\" {o['target']}\":\n                modified_by.setdefault(o[\"source_pub_id\"], set()).add(o[\"op_type\"])\n        articles = []\n        for u in conn.execute(\"SELECT u.unit_id, u.position, u.parent_id FROM unit u WHERE u.norm_id = ? AND u.unit_type IN (%s) \"\n                              \"ORDER BY u.parent_id, u.position\" % \",\".join(\"?\" * len(TOP_TYPES)), (n[\"norm_id\"], *TOP_TYPES)).fetchall():\n            points, designation = [], \"\"\n            for d in _change_points(conn, u[\"unit_id\"]):\n                t = unit_text(conn, n[\"norm_id\"], u[\"unit_id\"], d)\n                designation = t.designation if t else designation\n                points.append(dict(from_=d, text=t.text if t else None,\n                                   sources=[dict(pub=s.pub_id, op=s.op_type, unit=s.unit, instruction=ops[s.op_id][\"instruction\"][:300])\n                                            for s in (t.sources if t else [])\n                                            if s.op_type != \"create\" or s.unit == t.designation],\n                                   warnings=t.warnings if t else []))\n            if not points:\n                continue\n            titles = boe_titles.get(n[\"norm_id\"])\n            has_review = any(p[\"warnings\"] for p in points)\n            status = (\"defect\" if (n[\"norm_id\"], designation) in SOURCE_DEFECTS else \"review\" if has_review else \"verified\" if titles and designation in titles\n                      and designation not in verified_bad.get(n[\"norm_id\"], set()) else \"auto\")\n            articles.append(dict(id=u[\"unit_id\"], name=designation, status=status, points=points))\n        articles.sort(key=lambda a: (0, _sort_key(\"article\", a[\"name\"]) or (0, 0)) if a[\"name\"].lower().startswith(\"art\") else (1, (0, 0)))\n        norms.append(dict(id=n[\"norm_id\"], name=f\"{NORM_NAMES.get(n['norm_type'], n['norm_type'])} {n['number']}\", title=n[\"title\"],\n                          modified_by=[dict(pub=p, ops=sorted(v)) for p, v in sorted(modified_by.items())], articles=articles))\n    return dict(norms=norms, pubs=pubs)",
     "what": "Recorre las normas y sus artículos, calcula el texto en cada punto de cambio con `unit_text`, y añade fuentes, avisos y el estado (idéntico al BOE, por revisar, defecto de la fuente).",
     "why": "El resultado es un diccionario que se incrusta en el HTML.",
     "steps": []
    },
    {
     "name": "write_viewer",
     "kind": "función",
     "lines": [
      77,
      81
     ],
     "code": "def write_viewer(data: dict, out: Path) -> None:\n    html = TEMPLATE.read_text(encoding=\"utf-8\")\n    payload = json.dumps(data, ensure_ascii=False).replace(\"</\", \"<\\\\/\")\n    out.parent.mkdir(parents=True, exist_ok=True)\n    out.write_text(html.replace(\"/*DATA*/null\", payload), encoding=\"utf-8\")",
     "what": "Mete los datos en la plantilla HTML y escribe un archivo único.",
     "why": "Sin servidor ni dependencias: se puede abrir con doble clic o publicar en GitHub Pages.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "export.py"
   ]
  },
  {
   "file": "export.py",
   "role": "La entrega",
   "one": "Escribe `results/`: lo que se entrega, legible sin ejecutar nada.",
   "purpose": "Genera un JSON y un Markdown por norma con el historial de cada artículo (fechas de cambio, texto, fuentes y avisos), `verification.csv` con cada comprobación contra el BOE y `summary.json` con las cifras principales. Reutiliza los datos del visor para que todo cuente lo mismo.",
   "lines": 84,
   "deps": [
    "site.py",
    "verify.py"
   ],
   "parts": [
    {
     "name": "STATUS",
     "kind": "constante",
     "lines": [
      17,
      17
     ],
     "code": "STATUS = {\"verified\": \"idéntico al BOE\", \"review\": \"por revisar\", \"defect\": \"defecto del XML del BOCM\", \"auto\": \"automático\"}",
     "what": "El nombre en español de cada estado de un artículo.",
     "why": "Idéntico al BOE, por revisar, defecto del XML o automático.",
     "steps": []
    },
    {
     "name": "_markdown",
     "kind": "función",
     "lines": [
      20,
      40
     ],
     "code": "def _markdown(norm: dict, pubs: dict) -> str:\n    out = [f\"# {norm['name']}\", \"\", norm[\"title\"], \"\"]\n    if norm[\"modified_by\"]:\n        out += [\"**Modificada o corregida por:** \" + \", \".join(f\"{m['pub']} ({', '.join(m['ops'])})\" for m in norm[\"modified_by\"]), \"\"]\n    for a in norm[\"articles\"]:\n        last = next((p for p in reversed(a[\"points\"]) if p[\"text\"] is not None), None)\n        out += [f\"## {a['name']}\", \"\", f\"*Estado: {STATUS[a['status']]}*\", \"\"]\n        if last is None:\n            out += [\"(Sin texto vigente.)\", \"\"]\n        else:\n            suppressed = a[\"points\"][-1][\"text\"] is None\n            out += [f\"**{'Último texto (ya suprimido)' if suppressed else 'Texto vigente'}, desde {last['from_']}:**\", \"\"]\n            out += [\"> \" + ln if ln else \">\" for ln in last[\"text\"].split(\"\\n\")] + [\"\"]\n        for w in {w for p in a[\"points\"] for w in p[\"warnings\"]}:\n            out += [f\"⚠ Pendiente de revisión: {w}\", \"\"]\n        out += [\"**Historial**\", \"\"]\n        for p in a[\"points\"]:\n            srcs = sorted({f\"{s['pub']} ({'texto original' if s['op'] == 'create' else s['op']})\" for s in p[\"sources\"]})\n            out.append(f\"- {p['from_']}: {'suprimido' if p['text'] is None else 'texto'} — \" + (\", \".join(srcs) or \"—\"))\n        out.append(\"\")\n    return \"\\n\".join(out)",
     "what": "Escribe una norma en Markdown: cada artículo con su texto vigente, su estado, sus avisos y su historial de cambios con las publicaciones de origen.",
     "why": "Se puede leer sin abrir nada más, también en GitHub.",
     "steps": []
    },
    {
     "name": "verification_rows",
     "kind": "función",
     "lines": [
      43,
      54
     ],
     "code": "def verification_rows(conn: sqlite3.Connection, boe_dir: Path, skipped: set[str]) -> list[list[str]]:\n    rows = [[\"norm\", \"check\", \"unit\", \"date\", \"result\", \"detail\"]]\n    for r in verify_mod.verify(conn, boe_dir):\n        rows += [[r.norm_id, \"change_dates\", \"\", \"\", \"ok\" if r.dates_ok else \"differs\",\n                  f\"ours={sorted(r.our_dates)} boe={sorted(r.boe_dates)}\"],\n                 [r.norm_id, \"modified_articles\", \"\", \"\", \"ok\" if r.targets_ok else \"differs\",\n                  f\"ours={sorted(r.our_targets)} boe={sorted(r.boe_targets)}\"],\n                 [r.norm_id, \"new_text\", \"\", \"\", \"ok\" if not r.text_missing else \"differs\", f\"{r.text_exact}/{r.text_checked} identical\"]]\n    for t in verify_mod.verify_text(conn, boe_dir, skipped):\n        rows.append([t.norm_id, \"full_text\", \"\", \"\", \"ok\", f\"{t.exact + t.expected}/{t.checked} identical\"])\n        rows += [[t.norm_id, \"full_text\", d.unit, d.on, d.kind, d.detail] for d in t.divergences]\n    return rows",
     "what": "Convierte todas las comprobaciones contra el BOE en filas de una tabla.",
     "why": "Una fila por comprobación; las diferencias explicadas llevan su tipo.",
     "steps": []
    },
    {
     "name": "export",
     "kind": "función",
     "lines": [
      57,
      84
     ],
     "code": "def export(conn: sqlite3.Connection, out_dir: Path, boe_dir: Path, skipped: set[str] = frozenset()) -> dict:\n    data = build_data(conn, boe_dir, set(skipped))\n    (out_dir / \"norms\").mkdir(parents=True, exist_ok=True)\n    for n in data[\"norms\"]:\n        (out_dir / \"norms\" / f\"{n['id']}.json\").write_text(\n            json.dumps({**n, \"publications\": {m[\"pub\"]: data[\"pubs\"][m[\"pub\"]] for m in n[\"modified_by\"]}}, ensure_ascii=False, indent=1),\n            encoding=\"utf-8\")\n        (out_dir / \"norms\" / f\"{n['id']}.md\").write_text(_markdown(n, data[\"pubs\"]), encoding=\"utf-8\")\n    rows = verification_rows(conn, boe_dir, set(skipped))\n    with (out_dir / \"verification.csv\").open(\"w\", newline=\"\", encoding=\"utf-8\") as f:\n        csv.writer(f).writerows(rows)\n    count = lambda q: conn.execute(q).fetchone()[0]\n    status = {}\n    for n in data[\"norms\"]:\n        for a in n[\"articles\"]:\n            status[a[\"status\"]] = status.get(a[\"status\"], 0) + 1\n    full = [r for r in rows if r[1] == \"full_text\" and r[2] == \"\"]\n    summary = dict(norms=count(\"SELECT count(*) FROM norm\"), publications=count(\"SELECT count(*) FROM publication\"),\n                   units=count(\"SELECT count(*) FROM unit\"),\n                   operations=count(\"SELECT count(*) FROM operation WHERE op_type NOT IN ('create', 'correct')\"),\n                   corrections=count(\"SELECT count(*) FROM operation WHERE op_type = 'correct'\"),\n                   in_review=count(\"SELECT count(*) FROM operation WHERE status = 'pending_review'\"),\n                   articles_by_status=status,\n                   full_text_comparisons=sum(int(r[5].split(\"/\")[1].split()[0]) for r in full),\n                   full_text_identical=sum(int(r[5].split(\"/\")[0]) for r in full),\n                   verification_failures=sum(r[4] in (\"differs\", \"text\", \"missing\") for r in rows[1:]))\n    (out_dir / \"summary.json\").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding=\"utf-8\")\n    return summary",
     "what": "Escribe JSON y Markdown por norma, `verification.csv` y `summary.json`.",
     "why": "Las cifras del resumen salen de la base de datos, no están escritas a mano.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py"
   ]
  },
  {
   "file": "ingest.py",
   "role": "La ingesta",
   "one": "Descarga, valida y guarda archivo + huella.",
   "purpose": "Trae los XML del BOCM a nuestro sistema de forma fiable y repetible: construye la URL, descarga con educación (una petición cada 10 s), comprueba que lo descargado es de verdad una publicación, calcula su huella y registra archivo + huella en `ingested_publication`. No interpreta el contenido: eso lo hace `classify.py`. Es idempotente: ejecutarlo dos veces no duplica ni sobrescribe nada.",
   "lines": 137,
   "deps": [
    "xmlio.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      22,
      27
     ],
     "code": "BASE_URL = \"https://www.bocm.es/boletin/CM_Orden_BOCM\"\nUSER_AGENT = \"bocm-consol/0.1 (take-home case study; polite crawler, 1 request every 10 s)\"\nMIN_INTERVAL = 10.0  # Crawl-delay del robots.txt del BOCM\nID_RE = re.compile(r\"^BOCM-(\\d{4})(\\d{2})(\\d{2})-(\\d+)$\")\nFetcher = Callable[[str], bytes]",
     "what": "La URL base, el User-Agent, los 10 s de pausa mínima y la expresión regular que valida un identificador (`BOCM-AAAAMMDD-K`).",
     "why": "Los 10 s vienen del `Crawl-delay` del robots.txt del BOCM. El User-Agent identifica nuestro programa (sin datos personales).",
     "steps": []
    },
    {
     "name": "FetchError",
     "kind": "clase",
     "lines": [
      30,
      31
     ],
     "code": "class FetchError(Exception):\n    pass",
     "what": "Una excepción propia para fallos de descarga (red caída, HTTP distinto de 200).",
     "why": "Permite distinguir «falló la descarga» de cualquier otro error del programa y devolver un resultado en vez de romper toda la ingesta.",
     "steps": []
    },
    {
     "name": "xml_url",
     "kind": "función",
     "lines": [
      34,
      39
     ],
     "code": "def xml_url(pub_id: str) -> str:\n    m = ID_RE.match(pub_id)\n    if not m:\n        raise ValueError(f\"identificador no válido: {pub_id!r} (esperado BOCM-AAAAMMDD-K)\")\n    y, mo, d, _ = m.groups()\n    return f\"{BASE_URL}/{y}/{mo}/{d}/{pub_id}.xml\"",
     "what": "Convierte `BOCM-20120615-1` en `https://www.bocm.es/boletin/CM_Orden_BOCM/2012/06/15/BOCM-20120615-1.xml`. Lanza error si el identificador no tiene el formato esperado.",
     "why": "Validar el formato evita construir URL a partir de entradas raras (como `../etc/passwd`).",
     "steps": []
    },
    {
     "name": "PoliteFetcher",
     "kind": "clase",
     "lines": [
      42,
      65
     ],
     "code": "class PoliteFetcher:\n    \"\"\"Descarga con una pausa mínima entre peticiones y User-Agent identificable.\"\"\"\n\n    def __init__(self, min_interval: float = MIN_INTERVAL, client: httpx.Client | None = None,\n                 clock: Callable[[], float] = time.monotonic, sleep: Callable[[float], None] = time.sleep):\n        self.min_interval = min_interval\n        self._client = client or httpx.Client(headers={\"User-Agent\": USER_AGENT}, follow_redirects=True, timeout=60)\n        self._clock, self._sleep = clock, sleep\n        self._last: float | None = None\n\n    def __call__(self, url: str) -> bytes:\n        if self._last is not None:\n            wait = self.min_interval - (self._clock() - self._last)\n            if wait > 0:\n                self._sleep(wait)\n        try:\n            resp = self._client.get(url)\n        except httpx.HTTPError as e:\n            raise FetchError(f\"error de red en {url}: {e}\") from e\n        finally:\n            self._last = self._clock()\n        if resp.status_code != 200:\n            raise FetchError(f\"{url} → HTTP {resp.status_code}\")\n        return resp.content",
     "what": "Descarga una URL, pero antes espera lo necesario para que pasen al menos 10 s desde la petición anterior. Solo acepta respuestas HTTP 200.",
     "why": "El reloj y la función de espera se pueden sustituir al crearla, así la prueba de la pausa se hace sin esperar 10 s de verdad.",
     "steps": [
      "Al crearla guarda el cliente HTTP con el User-Agent, la pausa mínima y un reloj sustituible.",
      "Al llamarla, si ya hizo una petición antes, calcula cuánto falta para cumplir los 10 s y espera esa diferencia.",
      "Hace la petición `GET`. Si hay un error de red, lanza `FetchError`.",
      "Pase lo que pase, apunta la hora de esta petición (bloque `finally`).",
      "Si la respuesta no es 200, lanza `FetchError`; si lo es, devuelve los bytes."
     ]
    },
    {
     "name": "Result",
     "kind": "clase",
     "lines": [
      68,
      76
     ],
     "code": "@dataclass\nclass Result:\n    pub_id: str\n    status: str   # downloaded | registered | unchanged | changed | missing | error\n    detail: str = \"\"\n\n    @property\n    def ok(self) -> bool:\n        return self.status in {\"downloaded\", \"registered\", \"unchanged\"}",
     "what": "El resultado de ingerir una publicación: su identificador, un estado (`downloaded`, `registered`, `unchanged`, `changed`, `missing`, `error`) y un detalle.",
     "why": "Devolver un resultado por publicación, en vez de lanzar un error, permite seguir con las demás y mostrar un resumen al final.",
     "steps": []
    },
    {
     "name": "_atomic_write",
     "kind": "función",
     "lines": [
      79,
      83
     ],
     "code": "def _atomic_write(path: Path, data: bytes) -> None:\n    path.parent.mkdir(parents=True, exist_ok=True)\n    tmp = path.with_suffix(path.suffix + \".part\")\n    tmp.write_bytes(data)\n    tmp.replace(path)",
     "what": "Escribe el archivo en un `.part` temporal y lo renombra al nombre final.",
     "why": "Si el programa se corta a mitad, nunca queda un XML a medio escribir con el nombre bueno.",
     "steps": []
    },
    {
     "name": "ingest_one",
     "kind": "función",
     "lines": [
      86,
      126
     ],
     "code": "def ingest_one(conn: sqlite3.Connection, pub_id: str, raw_dir: Path, fetch: Fetcher | None,\n               manifest: dict) -> Result:\n    url = xml_url(pub_id)\n    path = raw_dir / f\"{pub_id}.xml\"\n    downloaded = False\n    if path.exists():\n        data = path.read_bytes()\n    elif fetch is None:\n        return Result(pub_id, \"missing\", \"no está en disco y se pidió modo sin red\")\n    else:\n        try:\n            data = fetch(url)\n        except FetchError as e:\n            return Result(pub_id, \"error\", str(e))\n        downloaded = True\n    try:\n        pub = parse_publicacion(data)\n    except ValueError as e:\n        return Result(pub_id, \"error\", str(e))\n    if pub.id != pub_id:\n        return Result(pub_id, \"error\", f\"el XML dice ser {pub.id}\")\n\n    digest = hashlib.sha256(data).hexdigest()\n    row = conn.execute(\"SELECT sha256 FROM ingested_publication WHERE pub_id = ?\", (pub_id,)).fetchone()\n    if row is not None and row[\"sha256\"] != digest:\n        return Result(pub_id, \"changed\", f\"la huella no coincide (BD {row['sha256'][:8]}…, archivo {digest[:8]}…); no se sobrescribe nada\")\n    if downloaded:\n        _atomic_write(path, data)\n    fetched_at = datetime.now(timezone.utc).isoformat(timespec=\"seconds\") if downloaded else None\n    if row is None:\n        with conn:\n            conn.execute(\"INSERT INTO ingested_publication (pub_id, file_path, sha256, fetched_at) VALUES (?,?,?,?)\",\n                         (pub_id, path.as_posix(), digest, fetched_at))\n    prev = manifest.get(pub_id, {})\n    manifest[pub_id] = {\n        \"url\": url, \"file\": path.as_posix(), \"sha256\": digest, \"bytes\": len(data),\n        \"fetched_at\": fetched_at or prev.get(\"fetched_at\"),\n    }\n    if row is not None:\n        return Result(pub_id, \"unchanged\")\n    return Result(pub_id, \"downloaded\" if downloaded else \"registered\")",
     "what": "Procesa una publicación: la obtiene (disco o red), comprueba que es del BOCM, calcula su huella, la compara con `ingested_publication` y registra archivo + huella.",
     "why": "Es la función central. Solo guarda el archivo y su huella; no extrae ni guarda título, fechas ni categoría (eso lo hace `classify.py`). Está escrita para no sobrescribir nunca nada y para que repetirla sea inofensivo.",
     "steps": [
      "Construye la URL y la ruta del archivo (`data/raw/<id>.xml`).",
      "Si el archivo ya existe en disco, lo lee. Si no, y estamos en modo sin red, devuelve `missing`; si hay red, lo descarga y marca `downloaded = True`.",
      "Parsea el XML solo para validarlo: si no es un documento del BOCM, devuelve `error`. Si el identificador del XML no coincide con el pedido, también.",
      "Calcula el SHA-256 de los bytes exactos.",
      "Busca la publicación en `ingested_publication`. Si existe con otra huella, devuelve `changed` y no toca nada.",
      "Solo ahora, si era una descarga nueva, guarda el archivo en disco (de forma atómica).",
      "Si no estaba registrada, inserta una fila con archivo, huella y fecha de descarga.",
      "Actualiza el manifiesto y devuelve el estado: `unchanged` (ya estaba), `downloaded` o `registered`."
     ]
    },
    {
     "name": "ingest",
     "kind": "función",
     "lines": [
      129,
      137
     ],
     "code": "def ingest(conn: sqlite3.Connection, ids: list[str], raw_dir: Path, fetch: Fetcher | None) -> list[Result]:\n    \"\"\"Ingesta idempotente de una lista de identificadores. fetch=None = modo sin red.\"\"\"\n    raw_dir = Path(raw_dir)\n    manifest_path = raw_dir / \"manifest.json\"\n    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}\n    results = [ingest_one(conn, i, raw_dir, fetch, manifest) for i in dict.fromkeys(ids)]\n    raw_dir.mkdir(parents=True, exist_ok=True)\n    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True, ensure_ascii=False) + \"\\n\")\n    return results",
     "what": "Procesa una lista de identificadores (sin repetidos) llamando a `ingest_one`, y reescribe `manifest.json` al final.",
     "why": "El manifiesto se carga una vez, se va completando y se guarda una sola vez, en lugar de leer y escribir el archivo por cada publicación.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "pipeline.py",
    "site.py"
   ]
  },
  {
   "file": "classify.py",
   "role": "La clasificación",
   "one": "Promueve lo ingerido a `publication`, con su categoría.",
   "purpose": "Lee los XML ya guardados (nunca la red), comprueba que su huella sigue igual que cuando se ingirieron, extrae tipo, fechas y título y decide la categoría (`new`, `amends`, `correction`, `restated_text`, `ignore`). Escribe en `publication`. De momento la categoría es provisional; el clasificador real llegará en el paso 6.",
   "lines": 66,
   "deps": [
    "enums.py",
    "xmlio.py"
   ],
   "parts": [
    {
     "name": "provisional_category",
     "kind": "función",
     "lines": [
      16,
      23
     ],
     "code": "def provisional_category(doc_type: str) -> Category:\n    \"\"\"Categoría PROVISIONAL a partir del doc_type; se sustituirá por el clasificador completo.\"\"\"\n    d = doc_type.strip().upper()\n    if d == \"CORRECCIÓN\":\n        return Category.CORRECTION\n    if d in {\"LEY\", \"DECRETO\", \"DECRETO LEGISLATIVO\", \"ORDEN\"}:\n        return Category.NEW\n    return Category.IGNORE",
     "what": "Asigna una `category` provisional a partir del `doc_type`: `CORRECCIÓN`→`correction`; ley, decreto, decreto legislativo y orden→`new`; el resto→`ignore`.",
     "why": "Es un apaño temporal: no distingue norma nueva de modificación (una ley ómnibus es las dos cosas). El clasificador real, que lee título y texto, lo sustituirá.",
     "steps": []
    },
    {
     "name": "_iso",
     "kind": "función",
     "lines": [
      26,
      27
     ],
     "code": "def _iso(date: str) -> str | None:\n    return date.replace(\"/\", \"-\") if date else None",
     "what": "Cambia las fechas del XML de `2012/06/15` a `2012-06-15`.",
     "why": "El formato ISO se ordena bien como texto y es el que usamos en toda la base de datos.",
     "steps": []
    },
    {
     "name": "_clean_title",
     "kind": "función",
     "lines": [
      30,
      33
     ],
     "code": "def _clean_title(title: str, doc_type: str) -> str:\n    \"\"\"Quita el prefijo de tipo que el BOCM antepone al título («Ley – Ley 2/2012…»).\"\"\"\n    head, sep, rest = title.partition(\" – \")\n    return rest if sep and doc_type and head.strip().lower() == doc_type.strip().lower() else title",
     "what": "Quita el prefijo que el BOCM antepone al título («Ley – Ley 2/2012…» pasa a «Ley 2/2012…») cuando coincide con el tipo.",
     "why": "Deja el título tal como lo conoce un abogado. Si el prefijo no coincide con el tipo, no se toca para no dañar títulos reales.",
     "steps": []
    },
    {
     "name": "Classified",
     "kind": "clase",
     "lines": [
      36,
      40
     ],
     "code": "@dataclass\nclass Classified:\n    pub_id: str\n    category: str | None\n    error: str = \"\"",
     "what": "El resultado de clasificar una publicación: su identificador, la categoría asignada (o `None`) y un mensaje de error.",
     "why": "Igual que en la ingesta, se devuelve un resultado por publicación en vez de romper todo el proceso.",
     "steps": []
    },
    {
     "name": "classify",
     "kind": "función",
     "lines": [
      43,
      66
     ],
     "code": "def classify(conn: sqlite3.Connection) -> list[Classified]:\n    \"\"\"Clasifica las publicaciones ingeridas que aún no tienen fila en `publication`. Idempotente.\"\"\"\n    pending = conn.execute(\n        \"SELECT i.pub_id, i.file_path, i.sha256 FROM ingested_publication i \"\n        \"LEFT JOIN publication p ON p.pub_id = i.pub_id WHERE p.pub_id IS NULL ORDER BY i.pub_id\").fetchall()\n    out: list[Classified] = []\n    for row in pending:\n        try:\n            data = Path(row[\"file_path\"]).read_bytes()\n        except OSError as e:\n            out.append(Classified(row[\"pub_id\"], None, f\"no se puede leer el archivo: {e}\"))\n            continue\n        if hashlib.sha256(data).hexdigest() != row[\"sha256\"]:\n            out.append(Classified(row[\"pub_id\"], None, \"el archivo ya no coincide con su huella\"))\n            continue\n        pub = parse_publicacion(data)\n        cat = provisional_category(pub.rango)\n        with conn:\n            conn.execute(\n                \"INSERT INTO publication (pub_id, doc_type, date_published, date_signed, title, category) VALUES (?,?,?,?,?,?)\",\n                (row[\"pub_id\"], pub.rango, _iso(pub.fecha_publicacion), _iso(pub.fecha_disposicion),\n                 _clean_title(pub.titulo, pub.rango), cat.value))\n        out.append(Classified(row[\"pub_id\"], cat.value))\n    return out",
     "what": "Busca las publicaciones ingeridas que aún no tienen fila en `publication`, relee su XML, comprueba que la huella no ha cambiado y las inserta con su categoría.",
     "why": "Separar clasificar de ingerir significa que se puede mejorar el clasificador y volver a ejecutarlo sin descargar nada. Es idempotente: lo que ya está clasificado no se vuelve a tocar.",
     "steps": [
      "Busca las filas de `ingested_publication` que no tienen fila en `publication`.",
      "Lee el archivo guardado; si no se puede leer, anota el error y sigue con la siguiente.",
      "Recalcula la huella y la compara con la guardada; si no coincide, anota el error (el archivo se ha modificado).",
      "Parsea el XML y decide la categoría.",
      "Inserta la fila en `publication` con tipo, fechas, título y categoría."
     ]
    }
   ],
   "usedBy": [
    "cli.py",
    "pipeline.py"
   ]
  },
  {
   "file": "load.py",
   "role": "La carga de una ley base",
   "one": "Crea la norma, sus unidades y su primera versión.",
   "purpose": "Toma una ley ya clasificada, la trocea con `split.py`, calcula cuándo entró en vigor con `effect.py` y guarda la norma, todas sus unidades, la operación `create` y la primera versión de cada unidad. Si la ley tiene partes que entran en vigor más tarde, les da su propia fecha.",
   "lines": 145,
   "deps": [
    "effect.py",
    "enums.py",
    "split.py",
    "xmlio.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      17,
      22
     ],
     "code": "RE_NORM = re.compile(r\"^(Ley|Decreto Legislativo|Decreto|Orden)\\s+(\\d+/\\d{4})\\b\", re.I)\nPOSITION_STEP = 1000\nNORM_TYPES = {\"ley\": NormType.LAW, \"decreto legislativo\": NormType.LEGISLATIVE_DECREE,\n              \"decreto\": NormType.DECREE, \"orden\": NormType.ORDER}",
     "what": "El patrón que saca «Ley 2/2012» del título, la tabla tipo-de-norma y el paso entre posiciones (1000).",
     "why": "Las posiciones van de 1000 en 1000 para que el artículo 2 bis quepa entre el 2 y el 3 sin reescribir nada.",
     "steps": []
    },
    {
     "name": "Loaded",
     "kind": "clase",
     "lines": [
      24,
      30
     ],
     "code": "@dataclass\nclass Loaded:\n    pub_id: str\n    status: str            # loaded | exists | error\n    norm_id: str = \"\"\n    units: int = 0\n    detail: str = \"\"",
     "what": "El resultado de cargar una ley: estado, identificador, número de unidades y avisos.",
     "why": "Mismo patrón que la ingesta: un resultado por ley en vez de romper todo el proceso.",
     "steps": []
    },
    {
     "name": "Plan",
     "kind": "clase",
     "lines": [
      33,
      52
     ],
     "code": "@dataclass\nclass Plan:\n    \"\"\"Todo lo que sale de trocear una ley base, listo para guardarse.\"\"\"\n    norm_id: str\n    ntype: NormType\n    number: str\n    kind: str                  # «Ley», «Decreto»… tal como se escribe\n    title: str\n    pub_id: str\n    res: SplitResult\n    eff: Effect\n    uid: dict[int, str]\n    deferred_rows: list\n    deferred_op: dict[int, tuple[str, str]]\n    status: Status\n    note: str | None\n\n    @property\n    def op_id(self) -> str:\n        return f\"op-create-{self.norm_id}\"",
     "what": "Todo lo que sale de trocear una ley base y está listo para guardarse: identificadores, fecha de entrada en vigor, excepciones y unidades.",
     "why": "Separar «preparar» de «guardar» permite rehacer las unidades originales cuando el aplicador reinicia una norma.",
     "steps": []
    },
    {
     "name": "_plan",
     "kind": "función",
     "lines": [
      55,
      89
     ],
     "code": "def _plan(conn: sqlite3.Connection, pub_id: str) -> Plan | Loaded:\n    row = conn.execute(\n        \"SELECT p.title, p.date_published, i.file_path FROM publication p JOIN ingested_publication i USING (pub_id) \"\n        \"WHERE p.pub_id = ?\", (pub_id,)).fetchone()\n    if row is None:\n        return Loaded(pub_id, \"error\", detail=\"la publicación no está clasificada (ejecuta bocm classify)\")\n    m = RE_NORM.match(row[\"title\"])\n    if not m:\n        return Loaded(pub_id, \"error\", detail=f\"el título no empieza por «Ley N/AAAA»…: {row['title'][:60]!r}\")\n    ntype = NORM_TYPES[m.group(1).lower()]\n    number = m.group(2)\n    norm_id = f\"{ntype.value}-{number.replace('/', '-')}\"\n    published = date.fromisoformat(row[\"date_published\"])\n    res = split_norm(parse_publicacion(Path(row[\"file_path\"]).read_bytes()).texto)\n    eff, _ = effect_for(res.nodes, published)\n    op_id = f\"op-create-{norm_id}\"\n    uid = {n.idx: f\"{norm_id}:u{n.idx + 1:03d}\" for n in res.nodes}\n    # excepciones de la propia norma: la unidad nombrada entra en vigor en otra fecha y con su propia operación `create`\n    deferred_op: dict[int, tuple[str, str]] = {}                       # idx de unidad -> (op_id, fecha)\n    deferred_rows, unassigned = [], []\n    for k, (subject, deff, node) in enumerate(deferred_effects(res.nodes, published), 1):\n        if node is None:\n            unassigned.append(subject)\n            continue\n        dop = f\"{op_id}-d{k}\"\n        deferred_rows.append((dop, deff, subject))\n        stack = [node.idx]\n        while stack:\n            i = stack.pop()\n            deferred_op[i] = (dop, deff.date.isoformat())\n            stack += [n.idx for n in res.nodes if n.parent == i]\n    status = Status.APPLIED if eff.type != EffectType.UNKNOWN and not unassigned else Status.PENDING_REVIEW\n    note = (\"excepción de entrada en vigor sin unidad clara: \" + \"; \".join(unassigned)) if unassigned else None\n    return Plan(norm_id, ntype, number, m.group(1).capitalize(), row[\"title\"], pub_id, res, eff, uid,\n                deferred_rows, deferred_op, status, note)",
     "what": "Lee la publicación, trocea el texto, calcula la entrada en vigor y sus excepciones; no escribe nada.",
     "why": "Es la parte que puede fallar; si falla, no queda nada a medias.",
     "steps": []
    },
    {
     "name": "_insert_units",
     "kind": "función",
     "lines": [
      92,
      102
     ],
     "code": "def _insert_units(conn: sqlite3.Connection, plan: Plan) -> None:\n    \"\"\"Una fila `unit` por unidad y su primera versión, enlazada a la operación `create` de la que sale.\"\"\"\n    for n in plan.res.nodes:\n        conn.execute(\"INSERT INTO unit (unit_id, norm_id, unit_type, parent_id, position) VALUES (?,?,?,?,?)\",\n                     (plan.uid[n.idx], plan.norm_id, n.unit_type.value,\n                      plan.uid[n.parent] if n.parent is not None else None, n.position * POSITION_STEP))\n        vid = f\"v-{plan.uid[n.idx]}-1\"\n        this_op, valid_from = plan.deferred_op.get(n.idx, (plan.op_id, plan.eff.date.isoformat()))\n        conn.execute(\"INSERT INTO unit_version (version_id, unit_id, designation, content, valid_from, valid_until) \"\n                     \"VALUES (?,?,?,?,?,NULL)\", (vid, plan.uid[n.idx], n.designation, n.content, valid_from))\n        conn.execute(\"INSERT INTO version_operation (version_id, op_id) VALUES (?,?)\", (vid, this_op))",
     "what": "Guarda cada unidad y su primera versión enlazada con la operación `create`.",
     "why": "Lo usan la carga y el reinicio.",
     "steps": []
    },
    {
     "name": "load_norm",
     "kind": "función",
     "lines": [
      105,
      126
     ],
     "code": "def load_norm(conn: sqlite3.Connection, pub_id: str) -> Loaded:\n    plan = _plan(conn, pub_id)\n    if isinstance(plan, Loaded):\n        return plan\n    if conn.execute(\"SELECT 1 FROM norm WHERE norm_id = ?\", (plan.norm_id,)).fetchone():\n        return Loaded(pub_id, \"exists\", plan.norm_id)\n    name = f\"{plan.kind} {plan.number}\"\n    with conn:\n        conn.execute(\"INSERT INTO norm (norm_id, norm_type, number, title, base_pub_id, eli) VALUES (?,?,?,?,?,NULL)\",\n                     (plan.norm_id, plan.ntype.value, plan.number, plan.title, pub_id))\n        insert_op = (\"INSERT INTO operation (op_id, source_pub_id, instruction, op_type, target, new_text, effect_from, \"\n                     \"effect_type, effect_ref, method, status, note) VALUES (?,?,?,?,?,NULL,?,?,?,?,?,?)\")\n        conn.execute(insert_op, (plan.op_id, pub_id, plan.title, OpType.CREATE.value, name, plan.eff.date.isoformat(),\n                                 plan.eff.type.value, plan.eff.ref, Method.RULE.value, plan.status.value, plan.note))\n        for dop, deff, subject in plan.deferred_rows:\n            conn.execute(insert_op, (dop, pub_id, subject, OpType.CREATE.value, name, deff.date.isoformat(),\n                                     deff.type.value, deff.ref, Method.RULE.value, Status.APPLIED.value, None))\n        _insert_units(conn, plan)\n    detail = \"; \".join(plan.res.warnings)\n    if plan.eff.type == EffectType.UNKNOWN:\n        detail = (\"entrada en vigor desconocida; \" + detail).strip(\"; \")\n    return Loaded(pub_id, \"loaded\", plan.norm_id, len(plan.res.nodes), detail)",
     "what": "Carga una ley base: trocea el texto, calcula la entrada en vigor, y guarda la norma, la operación `create`, todas las unidades y su primera versión. Si una disposición tiene fecha propia (excepción de la ley), crea una segunda operación `create` para ella.",
     "why": "Cada versión apunta a la operación de la que sale; así, la fecha de cualquier unidad se puede rastrear hasta la frase del BOCM. Es idempotente.",
     "steps": []
    },
    {
     "name": "reset_units",
     "kind": "función",
     "lines": [
      129,
      145
     ],
     "code": "def reset_units(conn: sqlite3.Connection, norm_id: str) -> None:\n    \"\"\"Deja las unidades y versiones de la norma como recién cargadas (sin aplicar ninguna modificación).\n\n    Las versiones son datos derivados: se pueden borrar y rehacer cuando haga falta. No se toca `operation`.\n    No hace commit: lo hace quien llama.\n    \"\"\"\n    base = conn.execute(\"SELECT base_pub_id FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone()\n    if base is None:\n        raise ValueError(f\"la norma {norm_id} no existe\")\n    plan = _plan(conn, base[\"base_pub_id\"])\n    if isinstance(plan, Loaded):\n        raise ValueError(plan.detail)\n    conn.execute(\"DELETE FROM version_operation WHERE version_id IN \"\n                 \"(SELECT v.version_id FROM unit_version v JOIN unit u USING (unit_id) WHERE u.norm_id = ?)\", (norm_id,))\n    conn.execute(\"DELETE FROM unit_version WHERE unit_id IN (SELECT unit_id FROM unit WHERE norm_id = ?)\", (norm_id,))\n    conn.execute(\"DELETE FROM unit WHERE norm_id = ?\", (norm_id,))\n    _insert_units(conn, plan)",
     "what": "Deja las unidades y versiones de una norma como recién cargadas, sin tocar las operaciones.",
     "why": "Las versiones son datos derivados: se pueden borrar y rehacer siempre.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "pipeline.py",
    "apply.py"
   ]
  },
  {
   "file": "split.py",
   "role": "El troceador de leyes",
   "one": "Convierte el texto plano de una ley en un árbol de unidades.",
   "purpose": "El XML del BOCM trae la ley como un bloque de texto plano. Este archivo la recorre línea a línea y reconoce capítulos, artículos, apartados (`1.`, `Uno.`), letras (`a)`), disposiciones y anexos por su aspecto. El resultado es un árbol: cada unidad con su padre, su posición y su texto. Tiene que aguantar los formatos reales del BOCM: índices, comillas sueltas, números escritos con palabras…",
   "lines": 313,
   "deps": [
    "enums.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      15,
      116
     ],
     "code": "ORD = r\"(?:bis|ter|quáter|quater|quinquies|sexies|septies|octies|nonies|decies)\"\n_UNITS = {\"un\": 1, \"uno\": 1, \"una\": 1, \"dos\": 2, \"tres\": 3, \"cuatro\": 4, \"cinco\": 5, \"seis\": 6, \"siete\": 7, \"ocho\": 8,\n          \"nueve\": 9, \"diez\": 10, \"once\": 11, \"doce\": 12, \"trece\": 13, \"catorce\": 14, \"quince\": 15,\n          \"dieciséis\": 16, \"diecisiete\": 17, \"dieciocho\": 18, \"diecinueve\": 19, \"veinte\": 20, \"veintiuno\": 21,\n          \"veintiún\": 21, \"veintidós\": 22, \"veintitrés\": 23, \"veinticuatro\": 24, \"veinticinco\": 25,\n          \"veintiséis\": 26, \"veintisiete\": 27, \"veintiocho\": 28, \"veintinueve\": 29}\n_TENS = {\"treinta\": 30, \"cuarenta\": 40, \"cincuenta\": 50, \"sesenta\": 60, \"setenta\": 70, \"ochenta\": 80, \"noventa\": 90}\n_WORD = \"|\".join(sorted([*_UNITS, *_TENS], key=len, reverse=True))\nCARDINAL = rf\"(?:(?:{'|'.join(_TENS)})(?:\\s+y\\s+(?:{'|'.join(_UNITS)}))?|{'|'.join(sorted(_UNITS, key=len, reverse=True))})\"\nRE_TITLE = re.compile(r\"^(?:T[ÍI]TULO)\\s+(PRELIMINAR|[IVXLC]+|ÚNICO)\\b\\.?\\s*(.*)$\", re.I)\nRE_CHAPTER = re.compile(r\"^CAP[ÍI]TULO\\s+([IVXLC]+|ÚNICO)\\b\\.?\\s*(.*)$\", re.I)\nRE_SECTION = re.compile(r\"^SECCI[ÓO]N\\s+(\\d+|[IVXLC]+|PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|ÚNICA)\\b[.ªa]*\\s*(.*)$\", re.I)\nRE_ARTICLE = re.compile(rf\"^Art[ií]culo\\s+(\\d+(?:\\s+{ORD})?|[a-záéíóú]+(?:\\s+y\\s+[a-záéíóú]+)?)\\s*(?:\\.\\s*|\\s+|$)(?![a-záéíóú])(.*)$\")\nRE_PROVISION = re.compile(r\"^DISPOSICI[ÓO]N\\s+(ADICIONAL|TRANSITORIA|DEROGATORIA|FINAL)\\s*(.*)$\", re.I)\nRE_ANNEX = re.compile(r\"^ANEXO(?:\\s+([IVXLC]+|ÚNICO))?\\s*\\.?$\", re.I)\nRE_PARAGRAPH = re.compile(rf\"^(\\d+|{CARDINAL})(\\s+{ORD})?\\s*\\.\\s+(\\S.*)$\", re.I)\nRE_LETTER = re.compile(r\"^([a-zñ])\\)\\s*(.*)$\")\nRE_SIGNATURE = re.compile(r\"^Por tanto, ordeno\\b\")\nRE_FOOTER = re.compile(r\"^\\(\\d{2}/[\\d.]+/\\d{2}\\)$\")\nPROVISION = {\n    \"ADICIONAL\": UnitType.ADDITIONAL_PROVISION,\n    \"TRANSITORIA\": UnitType.TRANSITIONAL_PROVISION,\n    \"DEROGATORIA\": UnitType.REPEALING_PROVISION,\n    \"FINAL\": UnitType.FINAL_PROVISION,\n}\nHEADING_LEVEL = {UnitType.TITLE: 1, UnitType.CHAPTER: 2, UnitType.SECTION: 3}\nRE_PREAMBLE = re.compile(r\"^(PRE[ÁA]MBULO|EXPOSICI[ÓO]N DE MOTIVOS)\\.?$\", re.I)\nOPEN_QUOTES, CLOSE_QUOTES = \"“«\", \"”»\"\nRE_UPPER_PROVISION = re.compile(r\"^DISPOSICI[ÓO]N (ADICIONAL|TRANSITORIA|DEROGATORIA|FINAL)\\b\")",
     "what": "Las expresiones regulares que reconocen cada tipo de línea (capítulo, artículo, apartado, letra, disposición, anexo), las palabras-número («uno»…«noventa») y las comillas que abren y cierran citas.",
     "why": "Cada formato del BOCM se reconoce por cómo empieza la línea. Que sean datos y no código hace fácil añadir un formato nuevo cuando aparece uno.",
     "steps": []
    },
    {
     "name": "word_to_int",
     "kind": "función",
     "lines": [
      28,
      36
     ],
     "code": "def word_to_int(word: str) -> int | None:\n    \"\"\"«treinta y ocho» → 38; None si no es un cardinal conocido.\"\"\"\n    w = \" \".join(word.lower().split())\n    if w in _UNITS:\n        return _UNITS[w]\n    base, _, unit = w.partition(\" y \")\n    if base in _TENS and (not unit or unit in _UNITS):\n        return _TENS[base] + (_UNITS[unit] if unit else 0)\n    return None",
     "what": "Convierte «treinta y ocho» en 38 (y devuelve nada si no es un número).",
     "why": "Los actos modificadores numeran sus apartados con palabras («Uno.», «Dos.»). Para comprobar que van en orden hay que saber qué número es cada palabra.",
     "steps": []
    },
    {
     "name": "Node",
     "kind": "clase",
     "lines": [
      59,
      73
     ],
     "code": "@dataclass\nclass Node:\n    idx: int                      # número de orden en el documento (0, 1, 2…)\n    unit_type: UnitType\n    designation: str              # «Artículo 2», «1», «a», «Disposición final tercera»…\n    parent: int | None            # idx del padre; None = cuelga de la norma\n    position: int                 # orden dentro del padre (1, 2, 3…)\n    heading: str = \"\"             # título del artículo/capítulo («Ámbito de aplicación»)\n    lines: list[str] = field(default_factory=list)   # texto propio, sin el de los hijos\n\n    @property\n    def content(self) -> str:\n        \"\"\"Texto propio de la unidad (título + texto), sin el de sus hijos.\"\"\"\n        body = \"\\n\".join(self.lines).strip()\n        return \"\\n\".join(p for p in (self.heading, body) if p)",
     "what": "Una unidad del árbol: tipo, designación («Artículo 2», «a»), padre, posición, título y sus líneas de texto propias.",
     "why": "Guarda solo el texto propio, sin el de sus hijos; el árbol se recompone con `subtree_text`. Es lo mismo que luego irá a las tablas `unit` y `unit_version`.",
     "steps": []
    },
    {
     "name": "SplitResult",
     "kind": "clase",
     "lines": [
      76,
      79
     ],
     "code": "@dataclass\nclass SplitResult:\n    nodes: list[Node]\n    warnings: list[str]",
     "what": "El resultado de trocear: la lista de unidades en orden de documento y los avisos (por ejemplo, comillas sin cerrar).",
     "why": "Los avisos permiten no fiarse a ciegas: si algo raro pasa, queda dicho.",
     "steps": []
    },
    {
     "name": "_clean",
     "kind": "función",
     "lines": [
      82,
      94
     ],
     "code": "def _clean(raw: str) -> list[str]:\n    \"\"\"Líneas sin sangría, sin la firma de promulgación ni el pie «(03/21.105/12)».\"\"\"\n    out, skipping = [], False\n    for ln in raw.splitlines():\n        s = ln.replace(\"\\xa0\", \" \").replace(\"­\", \"\").strip()   # espacio duro y guion blando\n        if RE_SIGNATURE.match(s):\n            skipping = True\n        if skipping and RE_ANNEX.match(s):\n            skipping = False\n        if skipping or not s or RE_FOOTER.match(s):\n            continue\n        out.append(s)\n    return out",
     "what": "Limpia el texto: quita sangrías, espacios duros, guiones blandos, la firma de promulgación («Por tanto, ordeno…») y el pie «(03/21.105/12)».",
     "why": "El texto plano del BOCM trae restos de maquetación que no son ley. La firma se quita pero el anexo que viene detrás se conserva.",
     "steps": []
    },
    {
     "name": "_body_start",
     "kind": "función",
     "lines": [
      100,
      111
     ],
     "code": "def _body_start(lines: list[str]) -> int:\n    \"\"\"Primera línea de la parte dispositiva: un título, capítulo, artículo o disposición.\n\n    Si hay preámbulo se busca después de él: algunas leyes traen al principio un índice con las mismas\n    líneas «Artículo 12. …» que el cuerpo, y se contarían dos veces.\n    \"\"\"\n    first = max((i + 1 for i, s in enumerate(lines) if RE_PREAMBLE.match(s)), default=0)   # el último: antes puede haber un índice\n    for i in range(first, len(lines)):\n        s = lines[i]\n        if RE_ARTICLE.match(s) or RE_CHAPTER.match(s) or RE_TITLE.match(s) or RE_PROVISION.match(s):\n            return i\n    raise ValueError(\"no se encuentra ningún artículo: ¿es una norma base?\")",
     "what": "Busca dónde empieza la parte dispositiva: después del último «PREÁMBULO» o «EXPOSICIÓN DE MOTIVOS».",
     "why": "Algunas leyes traen un índice al principio con las mismas líneas «Artículo 12. …» que el cuerpo. Sin esto, cada artículo se contaría dos veces. Se usa el último preámbulo porque el primero puede ser una línea del índice.",
     "steps": []
    },
    {
     "name": "advance_quotes",
     "kind": "función",
     "lines": [
      119,
      136
     ],
     "code": "def advance_quotes(line: str, depth: int) -> int:\n    \"\"\"Profundidad de comillas (“ ” o « ») tras leer una línea.\n\n    El BOCM abre con « “ » cada párrafo de una cita larga y solo cierra el último: una « “ » al principio de\n    línea, dentro de una cita ya abierta, es una continuación y no una cita anidada.\n    \"\"\"\n    if depth and RE_UPPER_PROVISION.match(line):\n        depth = 0      # válvula: una comilla sin cerrar en el texto no debe tragarse el resto del acto\n    at_start = True\n    for ch in line:\n        if ch in OPEN_QUOTES:\n            if not (depth > 0 and at_start):\n                depth += 1\n        elif ch in CLOSE_QUOTES:\n            depth = max(0, depth - 1)\n        if not ch.isspace():\n            at_start = False\n    return depth",
     "what": "Lleva la cuenta de si estamos dentro de una cita («…» o “…”) al leer cada línea.",
     "why": "Lo que va entre comillas es texto de OTRA ley y no se debe trocear. El BOCM abre cada párrafo de una cita larga con comilla y solo cierra el último, y a veces deja comillas sueltas: por eso hay una válvula que reinicia la cuenta al ver un encabezado «DISPOSICIÓN FINAL…» en mayúsculas.",
     "steps": []
    },
    {
     "name": "split_norm",
     "kind": "función",
     "lines": [
      139,
      247
     ],
     "code": "def split_norm(text: str) -> SplitResult:\n    lines = _clean(text)\n    start = _body_start(lines)\n    nodes: list[Node] = []\n    warnings: list[str] = []\n    counters: dict[int | None, int] = {}\n    last_num: dict[int, int] = {}            # último número de apartado visto en cada artículo/disposición\n    heading_stack: list[Node] = []          # título > capítulo > sección abiertos\n    article: Node | None = None             # artículo o disposición abierta\n    paragraph: Node | None = None\n    letter: Node | None = None\n    current: Node | None = None             # unidad que recibe las líneas de texto\n    in_annex = False\n    quote_depth = 0\n    expect_heading_name = False             # la línea siguiente a «Artículo 3» es su título\n\n    def add(unit_type, designation, parent, heading=\"\") -> Node:\n        counters[parent.idx if parent else None] = counters.get(parent.idx if parent else None, 0) + 1\n        n = Node(len(nodes), unit_type, designation, parent.idx if parent else None,\n                 counters[parent.idx if parent else None], heading)\n        nodes.append(n)\n        return n\n\n    for s in lines[start:]:\n        if quote_depth and RE_UPPER_PROVISION.match(s):\n            quote_depth = 0                 # válvula (ver advance_quotes): decide también si esta línea es un encabezado\n        at_top = quote_depth == 0 and not in_annex\n        quote_depth = advance_quotes(s, quote_depth)\n\n        if at_top:\n            if m := RE_ARTICLE.match(s):\n                num = \" \".join(m.group(1).split()).lower()\n                parent = heading_stack[-1] if heading_stack else None\n                article = add(UnitType.ARTICLE, f\"Artículo {num}\", parent, m.group(2).strip().rstrip(\".\"))\n                paragraph = letter = None\n                current = article\n                expect_heading_name = not article.heading\n                continue\n            if (m := RE_CHAPTER.match(s)) or (m := RE_TITLE.match(s)) or (m := RE_SECTION.match(s)):\n                kind = (UnitType.CHAPTER if RE_CHAPTER.match(s) else\n                        UnitType.TITLE if RE_TITLE.match(s) else UnitType.SECTION)\n                word = {\"chapter\": \"Capítulo\", \"title\": \"Título\", \"section\": \"Sección\"}[kind.value]\n                level = HEADING_LEVEL[kind]\n                while heading_stack and HEADING_LEVEL[heading_stack[-1].unit_type] >= level:\n                    heading_stack.pop()\n                parent = heading_stack[-1] if heading_stack else None\n                node = add(kind, f\"{word} {m.group(1).upper() if len(m.group(1)) < 6 else m.group(1).capitalize()}\",\n                           parent, m.group(2).strip())\n                heading_stack.append(node)\n                article = paragraph = letter = None\n                current = node\n                expect_heading_name = not node.heading\n                continue\n            if m := RE_PROVISION.match(s):\n                kind = PROVISION[m.group(1).upper()]\n                ordinal, _, inline_title = m.group(2).strip().partition(\".\")     # «Décima. Entrada en vigor.» o «PRIMERA»\n                heading_stack.clear()\n                article = add(kind, f\"Disposición {m.group(1).lower()} {ordinal.strip().lower()}\".strip(), None,\n                              inline_title.strip().rstrip(\".\"))\n                paragraph = letter = None\n                current = article\n                expect_heading_name = not article.heading\n                continue\n            if RE_ANNEX.match(s):\n                m = RE_ANNEX.match(s)\n                heading_stack.clear()\n                article = add(UnitType.ANNEX, \"Anexo\" + (f\" {m.group(1).upper()}\" if m.group(1) else \"\"), None)\n                paragraph = letter = None\n                current = article\n                in_annex = True\n                expect_heading_name = True\n                continue\n            if expect_heading_name and current is not None:\n                current.heading = s\n                expect_heading_name = False\n                continue\n            if article is not None and article.unit_type != UnitType.ANNEX:\n                if m := RE_PARAGRAPH.match(s):\n                    num = int(m.group(1)) if m.group(1).isdigit() else word_to_int(m.group(1))\n                    suffix = (m.group(2) or \"\").strip().lower()\n                    last = last_num.get(article.idx, 0)\n                    # secuencial: 1, 2, 3… (un «bis» repite el número); así «3.  Esto…» dentro del texto no cuenta\n                    if num is not None and ((not suffix and num == last + 1) or (suffix and num == last)):\n                        label = m.group(1) if m.group(1).isdigit() else m.group(1).capitalize()\n                        paragraph = add(UnitType.PARAGRAPH, f\"{label} {suffix}\".strip(), article)\n                        paragraph.lines.append(m.group(3))\n                        last_num[article.idx] = num\n                        letter = None\n                        current = paragraph\n                        continue\n                if m := RE_LETTER.match(s):\n                    owner = paragraph or article\n                    last_letter = counters.get(owner.idx, 0)\n                    if m.group(1) == chr(ord(\"a\") + last_letter):\n                        letter = add(UnitType.LETTER, m.group(1), owner)\n                        letter.lines.append(m.group(2))\n                        current = letter\n                        continue\n        elif in_annex and quote_depth == 0 and (RE_PROVISION.match(s) or RE_ARTICLE.match(s)):\n            warnings.append(f\"línea dentro de un anexo que parece una unidad: {s[:60]!r}\")\n        if expect_heading_name and current is not None:\n            current.heading = s\n            expect_heading_name = False\n            continue\n        if current is not None:\n            current.lines.append(s)\n    if quote_depth:\n        warnings.append(f\"comillas sin cerrar al final del texto (profundidad {quote_depth})\")\n    return SplitResult(nodes, warnings)",
     "what": "Recorre la ley línea a línea y construye el árbol de unidades. Reconoce capítulos y títulos, artículos (con su título), apartados («1.» o «Uno.»), letras («a)»), disposiciones y anexos.",
     "why": "Los apartados solo cuentan si siguen la secuencia (1, 2, 3…): así un «3.  Esto…» dentro de un párrafo no se confunde con un apartado. Lo que está dentro de comillas no se trocea.",
     "steps": [
      "Limpia el texto (`_clean`) y busca dónde empieza la parte dispositiva (`_body_start`).",
      "Por cada línea, mira si estamos dentro de una cita (`advance_quotes`). Dentro de una cita no se trocea.",
      "Si la línea es un capítulo, título o sección, ajusta el nivel de los encabezados abiertos.",
      "Si es un artículo, una disposición o un anexo, abre una unidad nueva; la línea siguiente suele ser su título.",
      "Si es un apartado o una letra y cumple la secuencia (1, 2, 3… / a, b, c…), crea la unidad hija.",
      "Cualquier otra línea es texto de la unidad que está abierta."
     ]
    },
    {
     "name": "subtree_text",
     "kind": "función",
     "lines": [
      250,
      257
     ],
     "code": "def subtree_text(nodes: list[Node], idx: int) -> str:\n    \"\"\"Texto de una unidad y de todo lo que cuelga de ella, en orden de documento.\"\"\"\n    out, todo = [], {idx}\n    for n in nodes[idx:]:\n        if n.idx == idx or n.parent in todo:\n            todo.add(n.idx)\n            out.append(n.content)\n    return \"\\n\".join(out)",
     "what": "Devuelve el texto de una unidad más el de todo lo que cuelga de ella.",
     "why": "Para leer un artículo completo, o una disposición con sus apartados, hay que juntar lo que hay debajo.",
     "steps": []
    },
    {
     "name": "split_fragment",
     "kind": "función",
     "lines": [
      260,
      299
     ],
     "code": "def split_fragment(text: str) -> list[Node]:\n    \"\"\"Trocea una cita (un artículo entero, o solo apartados o letras) en unidades. Más tolerante que `split_norm`.\n\n    Una cita puede empezar en cualquier apartado («3.  Quienes ejerzan…») o letra, así que aquí no se exige\n    empezar en 1 ni en «a»; sí se exige que cada número o letra siguiente sea mayor que el anterior.\n    La unidad 0 es la raíz: el artículo si la cita empieza por «Artículo N.  Título», o una raíz anónima.\n    \"\"\"\n    lines = [ln.replace(\"\\xa0\", \" \").replace(\"­\", \"\").strip() for ln in text.splitlines()]\n    lines = [ln for ln in lines if ln]\n    root = Node(0, UnitType.ARTICLE, \"\", None, 1)\n    nodes = [root]\n    if lines and (m := RE_ARTICLE.match(lines[0])):\n        root.designation, root.heading = f\"Artículo {' '.join(m.group(1).split()).lower()}\", m.group(2).strip().rstrip(\".\")\n        lines = lines[1:]\n    paragraph: Node | None = None\n    cur = root\n    last_par, last_letter = 0, {}\n    for ln in lines:\n        if m := RE_PARAGRAPH.match(ln):\n            num = int(m.group(1)) if m.group(1).isdigit() else word_to_int(m.group(1))\n            suffix = (m.group(2) or \"\").strip().lower()\n            if num is not None and ((not suffix and num > last_par) or (suffix and num == last_par)):\n                label = m.group(1) if m.group(1).isdigit() else m.group(1).capitalize()\n                paragraph = Node(len(nodes), UnitType.PARAGRAPH, f\"{label} {suffix}\".strip(), 0, len(nodes))\n                paragraph.lines.append(m.group(3))\n                nodes.append(paragraph)\n                last_par, cur = num, paragraph\n                continue\n        if m := RE_LETTER.match(ln):\n            owner = paragraph or root\n            prev = last_letter.get(owner.idx)\n            if prev is None or ord(m.group(1)) > ord(prev):\n                letter = Node(len(nodes), UnitType.LETTER, m.group(1), owner.idx, len(nodes))\n                letter.lines.append(m.group(2))\n                nodes.append(letter)\n                last_letter[owner.idx] = m.group(1)\n                cur = letter\n                continue\n        cur.lines.append(ln)\n    return nodes",
     "what": "Trocea una cita (un artículo entero, o solo apartados o letras) en unidades. Es más tolerante que `split_norm`.",
     "why": "Una cita puede empezar en el apartado 3 o en la letra c). Aquí no se exige empezar en 1 ni en «a», solo que lo siguiente sea mayor.",
     "steps": []
    },
    {
     "name": "render_unit",
     "kind": "función",
     "lines": [
      302,
      313
     ],
     "code": "def render_unit(nodes: list[Node], idx: int) -> str:\n    \"\"\"Texto de una unidad y de lo que cuelga de ella, con sus etiquetas («2.  …», «a)\\\\t…»), como se escribiría.\"\"\"\n    n = nodes[idx]\n    own = [ln for ln in n.lines]\n    if n.unit_type == UnitType.PARAGRAPH and own:\n        own[0] = f\"{n.designation}.  {own[0]}\"\n    elif n.unit_type == UnitType.LETTER and own:\n        own[0] = f\"{n.designation})\\t{own[0]}\"\n    elif n.unit_type == UnitType.ARTICLE and n.designation:\n        own.insert(0, f\"{n.designation}.  {n.heading}\".rstrip())\n    parts = [\"\\n\".join(own)] + [render_unit(nodes, k.idx) for k in nodes if k.parent == idx]\n    return \"\\n\".join(p for p in parts if p)",
     "what": "Vuelve a escribir una unidad con sus etiquetas («2.  …», «a)\\t…») y la de sus hijos.",
     "why": "El texto nuevo de una operación se guarda tal cual se escribiría, con etiquetas, para que el aplicador pueda volver a trocearlo.",
     "steps": []
    }
   ],
   "usedBy": [
    "apply.py",
    "load.py",
    "effect.py",
    "extract.py",
    "refs.py"
   ]
  },
  {
   "file": "effect.py",
   "role": "Las fechas de entrada en vigor",
   "one": "Calcula desde cuándo rige una norma o un cambio.",
   "purpose": "Lee la disposición final «Entrada en vigor» y saca la fecha: «al mes de su publicación», «a los veinte días», «el día 1 de enero de 2013»… También detecta las excepciones («salvo lo previsto en el artículo 8») y, si una excepción afecta a lo que estamos leyendo, no adivina: lo manda a revisión.",
   "lines": 123,
   "deps": [
    "enums.py",
    "split.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      11,
      94
     ],
     "code": "MONTHS = {m: i for i, m in enumerate(\n    [\"enero\", \"febrero\", \"marzo\", \"abril\", \"mayo\", \"junio\", \"julio\", \"agosto\", \"septiembre\", \"octubre\",\n     \"noviembre\", \"diciembre\"], start=1)}\nNUMBERS = {\"un\": 1, \"uno\": 1, \"una\": 1, \"dos\": 2, \"tres\": 3, \"cuatro\": 4, \"cinco\": 5, \"seis\": 6, \"siete\": 7, \"ocho\": 8,\n           \"nueve\": 9, \"diez\": 10, \"quince\": 15, \"veinte\": 20, \"treinta\": 30, \"sesenta\": 60, \"noventa\": 90}\n_NUM = r\"(\\d+|\" + \"|\".join(NUMBERS) + r\")\"\nRE_EXPLICIT = re.compile(r\"(?:el\\s+)?(?:d[ií]a\\s+)?(\\d{1,2}|uno)\\s+de\\s+(\" + \"|\".join(MONTHS) + r\")\\s+de\\s+(\\d{4})\", re.I)\nRE_AFTER = re.compile(r\"a los\\s+\" + _NUM + r\"\\s+(d[ií]as|meses)(?:\\s+(?:naturales|h[aá]biles))?\\s+de su publicaci[oó]n\", re.I)\nRE_MONTH_AFTER = re.compile(r\"al mes de su publicaci[oó]n\", re.I)\nRE_NEXT_DAY = re.compile(r\"(?:el\\s+)?d[ií]a siguiente\\s+(?:al\\s+(?:de\\s+)?|de\\s+)su publicaci[oó]n\", re.I)\nRE_SAME_DAY = re.compile(r\"(?:el\\s+)?(?:mismo\\s+)?d[ií]a de su publicaci[oó]n\", re.I)\nRE_EXCEPTION = re.compile(r\"\\b(?:salvo|no obstante|excepto|sin perjuicio)\\b\", re.I)\nRE_CITED_ARTICLES = re.compile(r\"\\bart[ií]culos?\\s+((?:\\d+(?:\\.\\w+)?(?:\\s+(?:bis|ter))?(?:\\s*(?:,|y|e)\\s*)?)+)\", re.I)\nRE_CITED_PROVISION = re.compile(r\"\\bdisposici[óo]n(?:es)?\\s+(adicional|transitoria|final|derogatoria)\\s+([a-záéíóúü]+)\", re.I)\nRE_DEFERRED = re.compile(r\"(?:no obstante|salvo|excepto)[^,.]*,\\s*(?P<subject>[^.]*?)\\s+entrar(?:á|an)\\s+en\\s+vigor\\s+(?P<when>[^.]*)\", re.I)",
     "what": "Los nombres de los meses, las palabras-número y las expresiones que reconocen «al mes de su publicación», «el día siguiente», «a los N días/meses», «el día D de mes de AAAA» y las excepciones («salvo», «no obstante»).",
     "why": "Cada fórmula legal es un patrón explícito: si aparece una nueva, se añade y se prueba.",
     "steps": []
    },
    {
     "name": "Effect",
     "kind": "clase",
     "lines": [
      24,
      28
     ],
     "code": "@dataclass\nclass Effect:\n    date: date\n    type: EffectType\n    ref: str                 # frase o disposición que lo justifica",
     "what": "Una fecha de efecto con su tipo (`entry_into_force_clause`, `unknown`…) y la frase que la justifica.",
     "why": "Guardar la frase permite auditar: cualquier fecha se puede rastrear hasta el texto que la dijo.",
     "steps": []
    },
    {
     "name": "_add_months",
     "kind": "función",
     "lines": [
      31,
      33
     ],
     "code": "def _add_months(d: date, n: int = 1) -> date:\n    y, m = divmod(d.year * 12 + d.month - 1 + n, 12)\n    return date(y, m + 1, min(d.day, calendar.monthrange(y, m + 1)[1]))",
     "what": "Suma meses a una fecha («15 de junio» + 1 mes = «15 de julio»). Si el mes siguiente no tiene ese día, usa el último.",
     "why": "«Al mes de su publicación» se cuenta de fecha a fecha. Comprobado contra el BOE: Ley 2/2012 → 15 de julio de 2012.",
     "steps": []
    },
    {
     "name": "_number",
     "kind": "función",
     "lines": [
      36,
      37
     ],
     "code": "def _number(word: str) -> int:\n    return int(word) if word.isdigit() else NUMBERS[word.lower()]",
     "what": "Convierte «20» o «veinte» en 20.",
     "why": "Los plazos se escriben de las dos formas.",
     "steps": []
    },
    {
     "name": "entry_into_force",
     "kind": "función",
     "lines": [
      40,
      56
     ],
     "code": "def entry_into_force(clause: str, published: date) -> Effect:\n    \"\"\"Fecha a partir de la frase de entrada en vigor. Solo patrones conocidos; si no, `unknown` (nunca se inventa).\"\"\"\n    c = \" \".join(clause.split())\n    if m := RE_MONTH_AFTER.search(c):\n        return Effect(_add_months(published), EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))\n    if m := RE_NEXT_DAY.search(c):\n        return Effect(published + timedelta(days=1), EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))\n    if m := RE_AFTER.search(c):\n        n = _number(m.group(1))\n        when = _add_months(published, n) if m.group(2).lower() == \"meses\" else published + timedelta(days=n)\n        return Effect(when, EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))\n    if m := RE_EXPLICIT.search(c):\n        return Effect(date(int(m.group(3)), MONTHS[m.group(2).lower()], _number(m.group(1))),\n                      EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))\n    if m := RE_SAME_DAY.search(c):\n        return Effect(published, EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))\n    return Effect(published, EffectType.UNKNOWN, \"cláusula no reconocida; se usa la fecha de publicación\")",
     "what": "A partir de una frase, calcula la fecha de entrada en vigor. Si no reconoce la fórmula, devuelve `unknown` con la fecha de publicación como relleno visible.",
     "why": "Nunca se inventa una fecha: lo desconocido se marca como desconocido y pasa a revisión.",
     "steps": []
    },
    {
     "name": "cites",
     "kind": "función",
     "lines": [
      64,
      70
     ],
     "code": "def cites(text: str, source: Node) -> bool:\n    \"\"\"¿Nombra `text` el artículo o la disposición `source`? Conservador: ante la duda, sí.\"\"\"\n    if source.unit_type == UnitType.ARTICLE:\n        number = source.designation.removeprefix(\"Artículo \").split()[0]\n        return any(re.match(rf\"{re.escape(number)}\\b\", n) for m in RE_CITED_ARTICLES.finditer(text)\n                   for n in re.findall(r\"\\d+(?:\\.\\w+)?\", m.group(1)))\n    return any(f\"disposición {k.lower()} {o.lower()}\" == source.designation.lower() for k, o in RE_CITED_PROVISION.findall(text))",
     "what": "¿Menciona este texto el artículo o la disposición que estamos mirando? Sí/no.",
     "why": "Es conservador: ante la duda dice que sí, porque preferimos mandar algo a revisión que dar una fecha equivocada.",
     "steps": []
    },
    {
     "name": "effect_for",
     "kind": "función",
     "lines": [
      73,
      91
     ],
     "code": "def effect_for(nodes: list[Node], published: date, source: Node | None = None) -> tuple[Effect, bool]:\n    \"\"\"Efecto de una norma o de uno de sus artículos/disposiciones. Devuelve (efecto, hay_excepción).\n\n    La regla general es lo que precede a «salvo / no obstante» en el apartado 1 (o en el texto entero si no hay\n    apartados). Si el resto del texto cita el artículo o disposición `source`, hay una excepción que las reglas\n    no resuelven y el llamante la manda a revisión en lugar de adivinar.\n    \"\"\"\n    prov = next((n for n in nodes if n.unit_type == UnitType.FINAL_PROVISION and \"entrada en vigor\" in n.heading.lower()), None)\n    if prov is None:\n        return Effect(published, EffectType.UNKNOWN, \"no hay disposición final de entrada en vigor\"), False\n    paras = [n for n in nodes if n.parent == prov.idx and n.unit_type == UnitType.PARAGRAPH]\n    first = subtree_text(nodes, paras[0].idx) if paras else prov.content\n    rest = \"\\n\".join(subtree_text(nodes, p.idx) for p in paras[1:])\n    cut = RE_EXCEPTION.search(first)\n    general, after = (first[:cut.start()], first[cut.start():]) if cut else (first, \"\")\n    eff = entry_into_force(general, published)\n    eff.ref = f\"{prov.designation}{', apartado 1' if paras else ''}: «{eff.ref}»\"\n    exceptions = f\"{after}\\n{rest}\"\n    return eff, source is not None and cites(exceptions, source)",
     "what": "Calcula el efecto de una norma o de un artículo concreto. Usa la regla general (lo que precede a «salvo» en el apartado 1) y mira si las excepciones citan ese artículo.",
     "why": "Ejemplo real: la Ley 9/2015 entra en vigor el 1/1/2016 «salvo lo previsto en el artículo 2.Seis… y el artículo 8». Para el artículo 21 vale la regla general; para el artículo 8 hay excepción y se revisa.",
     "steps": []
    },
    {
     "name": "_tokens",
     "kind": "función",
     "lines": [
      97,
      99
     ],
     "code": "def _tokens(text: str) -> set[str]:\n    plain = unicodedata.normalize(\"NFKD\", text.lower()).encode(\"ascii\", \"ignore\").decode()\n    return {w for w in re.findall(r\"[a-z]{4,}\", plain)}",
     "what": "Saca las palabras significativas de un texto, sin tildes ni mayúsculas.",
     "why": "Sirve para comparar el título de una disposición con la frase que la nombra.",
     "steps": []
    },
    {
     "name": "deferred_effects",
     "kind": "función",
     "lines": [
      102,
      123
     ],
     "code": "def deferred_effects(nodes: list[Node], published: date) -> list[tuple[str, Effect, Node | None]]:\n    \"\"\"Excepciones de la propia norma: «No obstante, la extinción de la Agencia… entrará en vigor el 1 de enero de 2013».\n\n    Devuelve (frase, efecto, unidad). La unidad es la disposición o artículo cuyo título se parece de forma clara\n    a lo que la frase nombra; si no hay una coincidencia clara es None y lo decide una persona.\n    \"\"\"\n    prov = next((n for n in nodes if n.unit_type == UnitType.FINAL_PROVISION and \"entrada en vigor\" in n.heading.lower()), None)\n    if prov is None:\n        return []\n    out = []\n    for m in RE_DEFERRED.finditer(subtree_text(nodes, prov.idx)):\n        eff = entry_into_force(m.group(\"when\"), published)\n        if eff.type == EffectType.UNKNOWN:\n            continue\n        subject = _tokens(m.group(\"subject\"))\n        scored = sorted(((len(_tokens(n.heading) & subject) / max(len(_tokens(n.heading)), 1), n.idx)\n                         for n in nodes if n.heading and n.unit_type != UnitType.FINAL_PROVISION), reverse=True)\n        best = scored[0] if scored else (0, -1)\n        clear = best[0] >= 0.6 and (len(scored) < 2 or best[0] - scored[1][0] >= 0.2)\n        eff.ref = f\"{prov.designation}: «{m.group(0).strip()[:160]}»\"\n        out.append((m.group(\"subject\").strip(), eff, nodes[best[1]] if clear else None))\n    return out",
     "what": "Encuentra excepciones de la propia norma («No obstante, la extinción de la Agencia… entrará en vigor el 1 de enero de 2013») y las asocia con la disposición cuyo título se parece.",
     "why": "Solo asocia si la coincidencia es clara; si no, lo deja anotado para una persona. Es lo que reproduce el caso de la Ley 4/2012, que el BOE muestra con una versión del 2013-01-01.",
     "steps": []
    }
   ],
   "usedBy": [
    "load.py",
    "extract.py"
   ]
  },
  {
   "file": "extract.py",
   "role": "El lector de instrucciones",
   "one": "Lee un acto modificador y guarda cada cambio en `operation`.",
   "purpose": "Recorre un acto modificador (o una corrección de errores), encuentra cada instrucción («Se modifica el artículo 5, que queda redactado así: «…»»), averigua a qué norma y a qué parte afecta, saca el texto nuevo de entre las comillas y calcula desde cuándo rige. Lo que cae fuera de nuestras leyes se cuenta aparte; lo dudoso queda en revisión con una nota; nada se adivina.",
   "lines": 379,
   "deps": [
    "effect.py",
    "enums.py",
    "refs.py",
    "split.py",
    "xmlio.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      25,
      307
     ],
     "code": "VERB = re.compile(r\"\\b(?:se\\s+(?:modifica|modifican|adiciona|adicionan|a[ñn]ade|a[ñn]aden|incorpora|incorporan|introduce|\"\n                  r\"introducen|inserta|insertan|crea|suprime|suprimen|deroga|derogan|sustituye|da\\s+nueva\\s+redacci[oó]n|\"\n                  r\"dan\\s+nueva\\s+redacci[oó]n|renumera)|qued(?:a|an|ando)\\s+(?:redactad|modificad|derogad|suprimid)|\"\n                  r\"qued(?:a|an)\\s+sin\\s+contenido)\", re.I)\nGENERIC_REPEAL = re.compile(r\"cuantas\\s+disposiciones.*se\\s+opongan\", re.I)\nLEAD_IN = re.compile(r\"(?:qued(?:a|an)\\s+modificad[ao]s?\\s+como\\s+sigue|en\\s+los\\s+siguientes\\s+t[eé]rminos|:\\s*$)\", re.I)\nSAME_LAW = re.compile(r\"\\b(?:de\\s+)?la\\s+misma\\s+ley\\b\", re.I)\nSTRUCTURE = {UnitType.TITLE, UnitType.CHAPTER, UnitType.SECTION, UnitType.ANNEX}\nTOP_LEVEL = {UnitType.ARTICLE, UnitType.ADDITIONAL_PROVISION, UnitType.TRANSITIONAL_PROVISION,\n             UnitType.REPEALING_PROVISION, UnitType.FINAL_PROVISION}\n_TYPES = {\"article\": (\"article\",), \"paragraph\": (\"paragraph\",), \"letter\": (\"letter\",), \"chapter\": (\"chapter\",),\n          \"title\": (\"title\",), \"section\": (\"section\",),\n          \"provision\": (\"additional_provision\", \"transitional_provision\", \"repealing_provision\", \"final_provision\")}\nRE_CORR_ARTICLE = re.compile(r\"^Art[ií]culo\\s+(\\d+)(?:\\.(\\d+))?\\s*$\")\nRE_DICE = re.compile(r\"^Donde dice\", re.I)",
     "what": "Los patrones de verbos de modificación, de «frase de introducción» («queda modificada como sigue:»), de derogación genérica («cuantas disposiciones se opongan») y los tipos de unidad que cuentan como artículo o disposición.",
     "why": "Separar lo que es una instrucción de lo que es una frase de introducción evita falsos «no entendidos».",
     "steps": []
    },
    {
     "name": "Report",
     "kind": "clase",
     "lines": [
      37,
      49
     ],
     "code": "@dataclass\nclass Report:\n    pub_id: str\n    status: str                                   # extracted | exists | error\n    operations: list[str] = field(default_factory=list)\n    out_of_scope: int = 0\n    generic_repeals: int = 0\n    unrecognized: list[str] = field(default_factory=list)\n    detail: str = \"\"\n\n    @property\n    def to_review(self) -> list[str]:\n        return [o for o in self.operations if \"pending_review\" in o]",
     "what": "El informe de una extracción: operaciones guardadas, instrucciones fuera de alcance, derogaciones genéricas y las que no se entendieron.",
     "why": "Es el «informe de cobertura». Nada se pierde en silencio: cada instrucción acaba en una de esas cuentas.",
     "steps": []
    },
    {
     "name": "segments",
     "kind": "función",
     "lines": [
      54,
      84
     ],
     "code": "def segments(text: str) -> list[tuple[str, str]]:\n    \"\"\"Separa un texto en ('text', párrafo) y ('quote', contenido entre comillas) en orden.\n\n    Una comilla de apertura al principio de línea dentro de una cita es la continuación de la misma cita.\n    \"\"\"\n    out, buf, quote, depth, at_start = [], [], [], 0, True\n\n    def flush() -> None:\n        out.extend((\"text\", p.strip()) for p in \"\".join(buf).split(\"\\n\") if p.strip(\" .,;\"))\n\n    for ch in text:\n        if ch in OPEN_QUOTES and not (depth > 0 and at_start):\n            depth += 1\n            if depth == 1:\n                flush()\n                buf, quote, at_start = [], [], False\n                continue\n        elif ch in OPEN_QUOTES:\n            continue                                   # continuación de párrafo: no se guarda\n        elif ch in CLOSE_QUOTES and depth:\n            depth -= 1\n            if depth == 0:\n                out.append((\"quote\", \"\".join(quote).strip()))\n                at_start = False\n                continue\n        (quote if depth else buf).append(ch)\n        at_start = ch == \"\\n\" or (at_start and ch.isspace())\n    if depth:                                          # comilla sin cerrar: se conserva lo leído\n        out.append((\"quote\", \"\".join(quote).strip()))\n    flush()\n    return out",
     "what": "Parte un texto en párrafos normales y citas entre comillas, en orden.",
     "why": "La instrucción es el párrafo; la redacción nueva es la cita que le sigue. Una cita larga con varios párrafos es UNA cita.",
     "steps": []
    },
    {
     "name": "_same",
     "kind": "función",
     "lines": [
      87,
      91
     ],
     "code": "def _same(a: str, b: str) -> bool:\n    \"\"\"Compara designaciones: «2» == «Dos», «c» == «C».\"\"\"\n    na = int(a) if a.isdigit() else word_to_int(a)\n    nb = int(b) if b.isdigit() else word_to_int(b)\n    return na == nb if na is not None and nb is not None else a.strip().lower() == b.strip().lower()",
     "what": "Compara designaciones: «2» = «Dos», «c» = «C».",
     "why": "Los apartados se llaman de formas distintas según la ley.",
     "steps": []
    },
    {
     "name": "pick_from_fragment",
     "kind": "función",
     "lines": [
      94,
      105
     ],
     "code": "def pick_from_fragment(fragment: str, path: list[tuple[str, str]]) -> str | None:\n    \"\"\"Texto de la unidad `path` (sin el artículo) dentro de una cita. None si no se encuentra.\"\"\"\n    nodes = split_fragment(fragment)\n    cur = nodes[0]\n    for kind, des in path[1:]:                         # path[0] es el artículo: la raíz de la cita\n        want = UnitType.PARAGRAPH if kind == \"paragraph\" else UnitType.LETTER\n        hit = [n for n in nodes if n.unit_type == want and _same(n.designation, des)\n               and (n.parent == cur.idx or (kind == \"letter\" and cur.unit_type == UnitType.ARTICLE))]\n        if len(hit) != 1:\n            return None\n        cur = hit[0]\n    return render_unit(nodes, cur.idx) if cur.idx else None",
     "what": "De una cita que trae un artículo entero, saca solo el apartado o la letra que se está cambiando.",
     "why": "Ejemplo real: «Se añade una letra c) al apartado 2 y una letra g) al apartado 3 del artículo 28» viene con el artículo 28 completo entre comillas; a cada operación le toca solo su trozo.",
     "steps": []
    },
    {
     "name": "has_structure",
     "kind": "función",
     "lines": [
      108,
      110
     ],
     "code": "def has_structure(fragment: str) -> bool:\n    \"\"\"¿Trae la cita apartados o letras numerados? Si no, es el texto de una sola unidad.\"\"\"\n    return len(split_fragment(fragment)) > 1",
     "what": "¿Trae la cita apartados o letras numerados?",
     "why": "Si no, la cita entera es el texto de la única unidad afectada.",
     "steps": []
    },
    {
     "name": "_canon",
     "kind": "función",
     "lines": [
      115,
      121
     ],
     "code": "def _canon(des: str) -> str:\n    \"\"\"«2», «Dos» y «dos» son la misma designación; «Artículo 2 bis» y «c» se comparan en minúsculas.\"\"\"\n    d = des.strip().lower()\n    if d.isdigit():\n        return str(int(d))\n    n = word_to_int(d)\n    return str(n) if n is not None else d",
     "what": "Forma canónica de una designación para compararla.",
     "why": "«2», «Dos» y «dos» son lo mismo.",
     "steps": []
    },
    {
     "name": "find_unit",
     "kind": "función",
     "lines": [
      129,
      154
     ],
     "code": "def find_unit(conn: sqlite3.Connection, norm_id: str, path: list[tuple[str, str]]) -> str | None:\n    \"\"\"unit_id de la unidad `path` en el texto base, o None si no existe o es ambigua.\n\n    Cada elemento se busca entre los descendientes del anterior (o en toda la norma para el primero): así\n    «artículo 1 b» encuentra la letra b aunque cuelgue del único apartado del artículo 1.\n    \"\"\"\n    parent: str | None = None\n    for kind, des in path:\n        types = _TYPES.get(kind)\n        if types is None:                                  # «punto»: el BOCM no los numera\n            return None\n        marks = \",\".join(\"?\" * len(types))\n        if parent is None:\n            rows = conn.execute(f\"SELECT u.unit_id, v.designation FROM unit u JOIN unit_version v USING (unit_id) \"\n                                f\"WHERE u.norm_id = ? AND u.unit_type IN ({marks})\", (norm_id, *types)).fetchall()\n        else:\n            rows = conn.execute(\n                \"WITH RECURSIVE sub(unit_id) AS (SELECT unit_id FROM unit WHERE parent_id = ? UNION ALL \"\n                \"SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) \"\n                f\"SELECT u.unit_id, v.designation FROM sub JOIN unit u USING (unit_id) JOIN unit_version v USING (unit_id) \"\n                f\"WHERE u.unit_type IN ({marks})\", (parent, *types)).fetchall()\n        hit = [r[\"unit_id\"] for r in rows if _canon(r[\"designation\"]) == _canon(des)]\n        if len(hit) != 1:\n            return None\n        parent = hit[0]\n    return parent",
     "what": "Busca en la base de datos la unidad a la que apunta un camino (por ejemplo «Artículo 14 › apartado 1»). Cada paso se busca entre los descendientes del anterior.",
     "why": "Sirve para comprobar que el destino de una instrucción existe de verdad en el texto base. Si no existe, la operación pasa a revisión.",
     "steps": []
    },
    {
     "name": "_context_ref",
     "kind": "función",
     "lines": [
      157,
      164
     ],
     "code": "def _context_ref(nodes: list[Node], node: Node) -> re.Match | None:\n    \"\"\"Norma de la que habla una instrucción que no la cita: la del título del artículo o de su primera frase.\"\"\"\n    cur: Node | None = node\n    while cur is not None:\n        if m := NORM_REF.search(cur.heading) or NORM_REF.search(cur.content.split(\"\\n\", 2)[0] if cur.content else \"\"):\n            return m\n        cur = nodes[cur.parent] if cur.parent is not None else None\n    return None",
     "what": "Averigua de qué norma habla una instrucción que no la nombra: mira el título del artículo y su primera frase.",
     "why": "«Artículo 8. Modificación de la Ley 16/1999» y luego «Uno. Se suprime el artículo 19»: la ley está en el título.",
     "steps": []
    },
    {
     "name": "_top",
     "kind": "función",
     "lines": [
      167,
      170
     ],
     "code": "def _top(nodes: list[Node], node: Node) -> Node:\n    while node.parent is not None and node.unit_type not in TOP_LEVEL:\n        node = nodes[node.parent]\n    return node",
     "what": "Sube hasta el artículo o disposición que contiene una unidad.",
     "why": "Las excepciones de fecha se miran por artículo.",
     "steps": []
    },
    {
     "name": "extract",
     "kind": "función",
     "lines": [
      175,
      301
     ],
     "code": "def extract(conn: sqlite3.Connection, pub_id: str) -> Report:\n    row = conn.execute(\"SELECT p.date_published, p.category, p.title, i.file_path FROM publication p \"\n                       \"JOIN ingested_publication i USING (pub_id) WHERE p.pub_id = ?\", (pub_id,)).fetchone()\n    if row is None:\n        return Report(pub_id, \"error\", detail=\"la publicación no está clasificada (ejecuta bocm classify)\")\n    if conn.execute(\"SELECT 1 FROM operation WHERE source_pub_id = ? AND op_type != 'create'\", (pub_id,)).fetchone():\n        return Report(pub_id, \"exists\")\n    pub = parse_publicacion(Path(row[\"file_path\"]).read_bytes())\n    if row[\"category\"] == \"correction\":\n        return _extract_correction(conn, pub_id, row[\"title\"], pub.texto)\n    published = date.fromisoformat(row[\"date_published\"])\n    res = split_norm(pub.texto)\n    rep = Report(pub_id, \"extracted\", detail=\"; \".join(res.warnings))\n    seq = [0]\n    sticky: list[re.Match | None] = [None]            # última norma citada en un título: contexto de lo que va después\n    inherited = [0]\n    planned: set[tuple[str, str]] = set()               # (norma, destino) que este acto crea: sirven de contenedor a otros\n\n    def emit(norm_id: str, label: str, tgt: Target, instruction: str, new_text: str | None,\n             eff, exception: bool, notes: list[str]) -> None:\n        if exception:\n            notes.append(\"la entrada en vigor tiene una excepción que cita este artículo: revisar la fecha\")\n        existing = find_unit(conn, norm_id, tgt.path) if tgt.path else True\n        parent = find_unit(conn, norm_id, tgt.path[:-1]) if len(tgt.path) > 1 else True\n        key = (norm_id, path_label(tgt.path))\n        if tgt.op == OpType.ADD:\n            if existing and tgt.path:\n                notes.append(\"el destino ya existe en el texto base\")\n            elif not parent and (norm_id, path_label(tgt.path[:-1])) not in planned:\n                notes.append(\"el contenedor no existe en el texto base\")\n            planned.add(key)\n        elif not existing and not any(n == norm_id and path_label(tgt.path).startswith(p) for n, p in planned):\n            notes.append(\"el destino no existe en el texto base (los apartados «puntos» no llevan número en el BOCM)\"\n                         if any(k == \"point\" for k, _ in tgt.path) else \"el destino no existe en el texto base\")\n        if tgt.op in (OpType.ADD, OpType.REPLACE) and not new_text:\n            notes.append(\"no se ha encontrado el texto nuevo\")\n        eff_from = None if (exception or eff.type == EffectType.UNKNOWN) else eff.date.isoformat()\n        eff_type = EffectType.UNKNOWN if exception else eff.type\n        status = Status.PENDING_REVIEW if notes or eff_type == EffectType.UNKNOWN else Status.APPLIED\n        seq[0] += 1\n        target = \" › \".join(p for p in (label, path_label(tgt.path)) if p)\n        with conn:\n            conn.execute(\n                \"INSERT INTO operation (op_id, source_pub_id, instruction, op_type, target, new_text, effect_from, \"\n                \"effect_type, effect_ref, method, status, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)\",\n                (f\"op-{pub_id}-{seq[0]:03d}\", pub_id, instruction, tgt.op.value, target, new_text, eff_from,\n                 eff_type.value, eff.ref, Method.RULE.value, status.value, \"; \".join(notes) or None))\n        rep.operations.append(f\"{target}  [{tgt.op.value}, {status.value}, desde {eff_from or '?'}]\")\n\n    def handle(node: Node, sentence: str, following: list[tuple[str, str]], body: list[str]) -> None:\n        ref = NORM_REF.search(sentence) or _context_ref(res.nodes, node)\n        if SAME_LAW.search(sentence) and not NORM_REF.search(sentence):\n            ref = _context_ref(res.nodes, node) or sticky[0] or ref\n        if ref is None and sticky[0] is not None and parse_targets(sentence):\n            # una cita partida por comillas sueltas deja instrucciones colgando de un «artículo» que no es del acto:\n            # se hereda la última norma citada en un título (y se anota en el informe)\n            ref = sticky[0]\n            inherited[0] += 1\n        tag = f\"{node.designation}: {sentence[:110]}\"\n        if GENERIC_REPEAL.search(sentence):\n            rep.generic_repeals += 1\n            return\n        targets = parse_targets(sentence)\n        if not ref:\n            if targets:\n                rep.unrecognized.append(f\"{tag} (ni la frase ni el título del artículo citan una norma con número)\")\n            return                                  # sin norma ni destino no es una instrucción de cambio («Se crea el Observatorio…»)\n        if not targets and LEAD_IN.search(sentence):\n            return                                  # frase de introducción: «La Ley X queda modificada como sigue:»\n        norm = conn.execute(\"SELECT norm_id FROM norm WHERE number = ?\", (ref.group(2),)).fetchone()\n        if not norm:\n            rep.out_of_scope += 1\n            return\n        if not targets or not all(t.complete for t in targets):\n            rep.unrecognized.append(f\"{tag} (no se entiende el destino dentro de la norma)\")\n            return\n        label = f\"{ref.group(1).capitalize()} {ref.group(2)}\"\n        quote = next((t for k, t in following if k == \"quote\"), None)\n        title = next((t for k, t in following if k == \"text\"), None)      # «Formación especializada.» entre la frase y la cita\n        fragment = quote if quote is not None else (\"\\n\".join(body) if body else None)\n        top = _top(res.nodes, node)\n        eff, exception = effect_for(res.nodes, published, top)\n        for tgt in targets:\n            new_text, notes = None, []\n            if tgt.op in (OpType.ADD, OpType.REPLACE) and fragment:\n                if len(tgt.path) == 1:                  # artículo o disposición entera\n                    head = title if (title and quote and not re.match(r\"Art[ií]culo\\s\", quote)\n                                     and tgt.path[0][0] == \"article\") else None\n                    new_text = f\"{tgt.path[0][1]}.  {head}\\n{fragment}\" if head else fragment\n                else:\n                    new_text = pick_from_fragment(fragment, tgt.path)\n                    if new_text is None and len(targets) == 1 and not has_structure(fragment):\n                        new_text = fragment                 # la cita es el texto de esa única unidad\n                    if new_text is None:\n                        new_text = fragment\n                        notes.append(\"no se ha podido aislar el texto de este destino dentro de la cita\")\n            emit(norm[\"norm_id\"], label, tgt, sentence, new_text, eff, exception, notes)\n\n    for node in res.nodes:\n        if node.unit_type in STRUCTURE:\n            continue\n        if node.unit_type in TOP_LEVEL and (m := NORM_REF.search(node.heading)):\n            sticky[0] = m\n        parent = res.nodes[node.parent] if node.parent is not None else None\n        if node.unit_type in (UnitType.LETTER, UnitType.PARAGRAPH) and parent and re.search(\n                r\"(?:queda(?:n)?\\s+derogad|se\\s+deroga)\", parent.content.split(\"\\n\")[0], re.I) and parent.content.rstrip().endswith(\":\"):\n            handle(_top(res.nodes, node), f\"Se deroga {node.content[:1].lower()}{node.content[1:]}\", [], [])\n            continue\n        segs = segments(node.content)\n        skip_until = -1\n        for i, (kind, para) in enumerate(segs):\n            if i <= skip_until or kind != \"text\" or not VERB.search(para):\n                continue\n            j = i + 1\n            while j < len(segs) and (segs[j][0] == \"quote\" or not VERB.search(segs[j][1])):\n                if segs[j][0] == \"quote\":\n                    j += 1\n                    break\n                j += 1\n            following = segs[i + 1:j]\n            has_quote = any(k == \"quote\" for k, _ in following)\n            body = [] if has_quote or not para.rstrip().endswith(\":\") else [t for k, t in segs[i + 1:] if k == \"text\"]\n            handle(node, para, following, body)\n            skip_until = len(segs) if body else j - 1\n    if inherited[0]:\n        rep.detail = f\"{rep.detail}; {inherited[0]} instrucciones sin norma propia heredaron la del título anterior\".strip(\"; \")\n    return rep",
     "what": "Lee un acto modificador completo: recorre sus unidades, encuentra instrucciones, resuelve la norma y el destino, saca el texto nuevo, calcula la fecha y guarda cada operación.",
     "why": "Es la función central. Respeta el alcance (solo nuestras normas), nunca adivina (lo dudoso queda `pending_review` con una nota) y es idempotente.",
     "steps": [
      "Comprueba que la publicación está clasificada y que no se ha extraído ya (idempotente). Si es una corrección de errores, se va a `_extract_correction`.",
      "Trocea el acto con `split_norm`, como si fuera una ley.",
      "Para cada unidad, separa su texto en párrafos y citas (`segments`) y busca los párrafos con verbo de modificación.",
      "Averigua de qué norma habla: la frase, el título del artículo o la última norma citada. Si no es una de nuestras normas, la cuenta como fuera de alcance.",
      "Entiende el destino con `parse_targets` («apartado 2 del artículo 13» y qué verbo le afecta).",
      "Saca el texto nuevo de la cita que sigue (`pick_from_fragment`) y calcula la fecha con `effect_for`.",
      "Comprueba en la base que el destino existe. Si algo no cuadra, lo guarda igualmente como `pending_review` con una nota.",
      "Guarda una operación por cada destino y devuelve el informe."
     ]
    },
    {
     "name": "_extract_correction",
     "kind": "función",
     "lines": [
      310,
      379
     ],
     "code": "def _extract_correction(conn: sqlite3.Connection, pub_id: str, title: str, text: str) -> Report:\n    \"\"\"«Donde dice / Debe decir»: una operación `correct` por cada pareja, con efecto retroactivo.\"\"\"\n    rep = Report(pub_id, \"extracted\")\n    ref = NORM_REF.search(title)\n    norm = ref and conn.execute(\"SELECT norm_id, base_pub_id FROM norm WHERE number = ?\", (ref.group(2),)).fetchone()\n    if not norm:\n        rep.out_of_scope += 1\n        return rep\n    meta = len(re.findall(r\"correcci[oó]n de errores\", title, re.I)) > 1      # corrige otra corrección\n    base = conn.execute(\"SELECT effect_from FROM operation WHERE source_pub_id = ? AND op_type = 'create'\",\n                        (norm[\"base_pub_id\"],)).fetchone()\n    label = f\"{ref.group(1).capitalize()} {ref.group(2)}\"\n    art: tuple[str, str | None] | None = None\n    context: list[str] = []\n    in_pairs, seq = False, 0\n    for raw in text.splitlines():\n        line = raw.strip()\n        if m := RE_CORR_ARTICLE.match(line):\n            art, context, in_pairs = (m.group(1), m.group(2)), [], False\n            continue\n        if art is None or not line or line.startswith(\"(03/\"):\n            continue\n        if RE_DICE.match(line):\n            in_pairs = True\n            continue\n        cells = [c for c in re.split(r\"\\s*\\t\\s*|\\s{2,}\", line) if c]\n        if in_pairs and len(cells) == 2:\n            dice, debe = (c.strip() for c in cells)\n            kind = \"letter\" if re.fullmatch(r\"[a-zñ]\\)\", dice) else \"paragraph\"\n            path = [(\"article\", f\"Artículo {art[0]}\")]\n            ctx = \" \".join(context)\n            if art[1]:\n                path.append((\"paragraph\", art[1]))\n            elif kind == \"letter\" and (m := re.search(r\"apartado\\s+(\\d+)\", ctx)):\n                path.append((\"paragraph\", m.group(1)))\n            path.append((kind, dice.rstrip(\")\")))\n            tgt = Target(OpType.CORRECT, path)\n            notes = []\n            art_unit = find_unit(conn, norm[\"norm_id\"], path[:1])\n            same = 0\n            if art_unit:\n                same = conn.execute(\n                    \"WITH RECURSIVE sub(unit_id) AS (SELECT unit_id FROM unit WHERE parent_id = ? UNION ALL \"\n                    \"SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) \"\n                    \"SELECT count(*) FROM sub JOIN unit u USING (unit_id) JOIN unit_version v USING (unit_id) \"\n                    \"WHERE u.unit_type = ? AND v.designation = ?\", (art_unit, kind, dice.rstrip(\")\"))).fetchone()[0]\n            if not art_unit:\n                notes.append(\"el artículo no existe en el texto base\")\n            elif same != 1:\n                notes.append(f\"hay {same} unidades con la etiqueta «{dice}» en el artículo: el aplicador necesita el orden de aparición\")\n            if re.search(r\"despu[eé]s\\s+d(?:el|e\\s+la)\\s+(?:n[uú]mero|letra|apartado)\", ctx, re.I):\n                notes.append(\"la corrección habla de lo que va «después de» un número o letra: el BOCM repite esa numeración \"\n                             \"y no se sabe a cuál de las dos unidades se refiere\")\n            if meta:\n                notes.append(\"corrige otra corrección de errores: hay que resolver antes la corrección original\")\n            seq += 1\n            instruction = f\"{title}. Artículo {art[0]}{'.' + art[1] if art[1] else ''}: {ctx}. Donde dice «{dice}» debe decir «{debe}»\".replace(\"..\", \".\")\n            status = Status.PENDING_REVIEW if notes else Status.APPLIED\n            conn.execute(\n                \"INSERT INTO operation (op_id, source_pub_id, instruction, op_type, target, new_text, effect_from, \"\n                \"effect_type, effect_ref, method, status, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)\",\n                (f\"op-{pub_id}-{seq:03d}\", pub_id, instruction, OpType.CORRECT.value, f\"{label} › {path_label(path)}\",\n                 debe.rstrip(\")\"), base[\"effect_from\"] if base else None, EffectType.RETROACTIVE.value,\n                 \"corrección de errores: rige desde la entrada en vigor de la norma corregida\", Method.RULE.value,\n                 status.value, \"; \".join(notes) or None))\n            rep.operations.append(f\"{label} › {path_label(path)} ← «{debe}»  [correct, {status.value}]\")\n        elif not in_pairs:\n            context.append(line)\n    conn.commit()\n    return rep",
     "what": "Lee una corrección de errores: cada pareja «Donde dice / Debe decir» se guarda como una operación `correct` con efecto retroactivo.",
     "why": "Una corrección rige desde que entró en vigor la ley corregida, no desde que se publica. Si una etiqueta aparece más de una vez en el artículo, se necesita el orden de aparición y queda en revisión.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "pipeline.py",
    "apply.py"
   ]
  },
  {
   "file": "refs.py",
   "role": "La gramática de referencias",
   "one": "Entiende «el apartado 2 del artículo 13» y qué verbo le afecta.",
   "purpose": "Una instrucción nombra partes de una ley de lo pequeño a lo grande («la letra c) del apartado 2 del artículo 28»). Este archivo encuentra esas menciones, las engancha entre sí y decide, para cada destino, qué hay que hacer con él (añadir, sustituir, suprimir, derogar). Es el cerebro del extractor.",
   "lines": 139,
   "deps": [
    "enums.py",
    "split.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      15,
      119
     ],
     "code": "NORM_REF = re.compile(r\"\\b(Ley|Decreto Legislativo|Decreto|Orden)\\s+(\\d+/\\d{4})\", re.I)\nLEVEL = {\"title\": 0.1, \"chapter\": 0.3, \"section\": 0.6, \"article\": 1, \"provision\": 1, \"paragraph\": 2, \"point\": 3, \"letter\": 3}\n_NUM = rf\"\\d+(?:\\s+{ORD})?\"\n_LIST = r\"(?:\\s*,\\s*|\\s+y\\s+|\\s+e\\s+)\"\n_WORD = rf\"(?!una?\\b){CARDINAL}\"        # «apartado Dos», pero «un apartado» / «una letra» son artículos, no números\nRE_ARTICLES = re.compile(rf\"\\bart[ií]culos?\\s+(?P<ids>{_NUM}(?:{_LIST}{_NUM})*)(?P<sfx>(?:\\.\\s?\\d+|\\s+{CARDINAL}\\b|\\s+[b-df-hj-np-tv-xzñ]\\b)?)\", re.I)\nRE_PARAGRAPHS = re.compile(rf\"\\b(?:apartados?|p[áa]rrafos?)\\s+(?P<ids>(?:{_NUM}|{_WORD})(?:{_LIST}(?:{_NUM}|{_WORD}))*)\", re.I)\nRE_POINTS = re.compile(rf\"\\bpuntos?\\s+(?P<ids>\\d+(?:{_LIST}\\d+)*)\", re.I)\nRE_LETTERS = re.compile(rf\"\\bletras?\\s+(?P<ids>[a-zñ]\\)?(?:{_LIST}[a-zñ]\\)?)*)\", re.I)\nRE_DIVISIONS = re.compile(r\"\\b(?P<kind>cap[íi]tulos?|t[íi]tulos?|secci[óo]n(?:es)?)\\s+(?P<id>(?-i:[IVXLC]+|\\d+)|[úu]nico)\\b\", re.I)\nRE_PROVISION = re.compile(r\"\\bdisposici[óo]n(?:es)?\\s+(?P<kind>adicional|transitoria|final|derogatoria)\\s+(?P<ord>[a-záéíóúü]+)\", re.I)\nVERBS = [\n    (OpType.REPEAL, re.compile(r\"\\b(?:se\\s+deroga(?:n)?|qued(?:a|an)\\s+derogad[oa]s?)\\b\", re.I)),\n    (OpType.DELETE, re.compile(r\"\\b(?:se\\s+suprim(?:e|en)|qued(?:a|an)\\s+suprimid[oa]s?|qued(?:a|an)\\s+sin\\s+contenido)\\b\", re.I)),\n    (OpType.ADD, re.compile(r\"\\bse\\s+(?:a[ñn]ad(?:e|en)|adiciona(?:n)?|incorpora(?:n)?|introduce(?:n)?|inserta(?:n)?|crea(?:n)?)\\b|\"\n                            r\"^a[ñn]adir\\b\", re.I)),\n    (OpType.REPLACE, re.compile(r\"\\b(?:se\\s+modifica(?:n)?|qued(?:a|an|ando)\\s+(?:redactad[oa]s?|modificad[oa]s?)|\"\n                                r\"se\\s+da\\s+nueva\\s+redacci[oó]n|se\\s+sustituye(?:n)?)\\b\", re.I)),\n]\nKIND_LABEL = {\"paragraph\": \"apartado\", \"letter\": \"letra\", \"point\": \"punto\"}\nDIVISIONS = (\"title\", \"chapter\", \"section\")",
     "what": "Los patrones para encontrar «artículo», «apartado», «letra», «punto», «capítulo», «disposición…» y los verbos (añadir, sustituir, suprimir, derogar), y el nivel de cada tipo de unidad.",
     "why": "Que cada tipo tenga un nivel (artículo = 1, apartado = 2, letra = 3) es lo que permite saber qué contiene a qué.",
     "steps": []
    },
    {
     "name": "Target",
     "kind": "clase",
     "lines": [
      40,
      48
     ],
     "code": "@dataclass\nclass Target:\n    op: OpType\n    path: list[tuple[str, str]]          # [(tipo, designación)] de lo grande a lo pequeño; [] = la norma entera\n\n    @property\n    def complete(self) -> bool:\n        \"\"\"¿Empieza por un artículo o disposición? Si no, falta el contenedor (viene del contexto).\"\"\"\n        return any(k in (\"article\", \"provision\") for k, _ in self.path)",
     "what": "Un destino: una operación (`add`, `replace`…) y el camino hasta la unidad, de lo grande a lo pequeño.",
     "why": "Es el resultado de la gramática: «replace, [Artículo 13, apartado 2]».",
     "steps": []
    },
    {
     "name": "_ids",
     "kind": "función",
     "lines": [
      51,
      52
     ],
     "code": "def _ids(raw: str, pattern: str) -> list[str]:\n    return [m.group(0) for m in re.finditer(pattern, raw, re.I)]",
     "what": "Saca los identificadores de una lista: «1, 2, 3 y 5» → 1, 2, 3, 5.",
     "why": "Una sola mención puede nombrar varias unidades.",
     "steps": []
    },
    {
     "name": "_mentions",
     "kind": "función",
     "lines": [
      55,
      83
     ],
     "code": "def _mentions(text: str) -> list[tuple[int, str, str]]:\n    \"\"\"[(posición, tipo, designación)] de todas las menciones; un sufijo («13.Dos», «1 b») añade otra, más pequeña.\"\"\"\n    out: list[tuple[float, str, str]] = []\n    for m in RE_ARTICLES.finditer(text):\n        ids = _ids(m.group(\"ids\"), _NUM)\n        sfx = (m.group(\"sfx\") or \"\").strip()\n        for i, n in enumerate(ids):\n            out.append((m.start() + i * 1e-3, \"article\", f\"Artículo {' '.join(n.split()).lower()}\"))\n        if sfx and len(ids) == 1:                                  # «13.Dos», «13.1», «13 Dos», «1 b»\n            s = sfx.lstrip(\". \").strip()\n            kind = \"paragraph\" if (s.isdigit() or len(s) > 1) else \"letter\"\n            out.append((m.start() - 0.5, kind, s.capitalize() if len(s) > 1 else s.lower()))\n    for m in RE_PARAGRAPHS.finditer(text):\n        for i, n in enumerate(_ids(m.group(\"ids\"), rf\"{_NUM}|{_WORD}\")):\n            out.append((m.start() + i * 1e-3, \"paragraph\", n.capitalize() if not n[0].isdigit() else n))\n    for m in RE_POINTS.finditer(text):\n        for i, n in enumerate(_ids(m.group(\"ids\"), r\"\\d+\")):\n            out.append((m.start() + i * 1e-3, \"point\", n))\n    for m in RE_LETTERS.finditer(text):\n        for i, n in enumerate(_ids(m.group(\"ids\"), r\"[a-zñ]\\)?\")):\n            out.append((m.start() + i * 1e-3, \"letter\", n.rstrip(\")\").lower()))\n    for m in RE_DIVISIONS.finditer(text):\n        word = m.group(\"kind\").lower()\n        kind, label = ((\"chapter\", \"Capítulo\") if word.startswith(\"cap\") else (\"title\", \"Título\") if word.startswith(\"t\")\n                       else (\"section\", \"Sección\"))\n        out.append((m.start(), kind, f\"{label} {m.group('id').upper()}\"))\n    for m in RE_PROVISION.finditer(text):\n        out.append((m.start(), \"provision\", f\"Disposición {m.group('kind').lower()} {m.group('ord').lower()}\"))\n    return sorted(out)",
     "what": "Encuentra todas las menciones de una frase en orden: artículos, apartados, letras, puntos, capítulos, disposiciones. «Artículo 13 Dos» o «13.2» se convierten en dos menciones (artículo y apartado).",
     "why": "Es el primer paso de la gramática: todavía no sabe qué contiene a qué.",
     "steps": []
    },
    {
     "name": "_verbs",
     "kind": "función",
     "lines": [
      86,
      88
     ],
     "code": "def _verbs(text: str) -> list[tuple[int, OpType]]:\n    found = [(m.start(), op) for op, rx in VERBS for m in rx.finditer(text)]\n    return sorted(found)",
     "what": "Encuentra los verbos de acción de la frase y su posición.",
     "why": "Una misma frase puede llevar varios: «Se modifica el apartado 1 y se añade un apartado 5».",
     "steps": []
    },
    {
     "name": "parse_targets",
     "kind": "función",
     "lines": [
      91,
      115
     ],
     "code": "def parse_targets(sentence: str) -> list[Target]:\n    \"\"\"Destinos (con su operación) de una frase de instrucción, en el orden en que se mencionan.\"\"\"\n    text = \" \".join(sentence.split())\n    ments = _mentions(text)\n    verbs = _verbs(text)\n    if not ments or not verbs:\n        return []\n    container: dict[int, int | None] = {}\n    for i, (_, kind, _) in enumerate(ments):\n        container[i] = next((j for j in range(i + 1, len(ments)) if LEVEL[ments[j][1]] < LEVEL[kind]), None)\n        if container[i] is None and LEVEL[kind] >= 1:       # «Se añade al Capítulo II … un nuevo artículo»: la división va antes\n            container[i] = next((j for j in range(i - 1, -1, -1) if LEVEL[ments[j][1]] < 1), None)\n    is_container = {j for j in container.values() if j is not None}\n    targets = []\n    for i, (pos, kind, des) in enumerate(ments):\n        if i in is_container:\n            continue\n        path, j = [], i\n        while j is not None:\n            path.append((ments[j][1], ments[j][2]))\n            j = container[j]\n        before = [op for p, op in verbs if p <= pos]\n        op = before[-1] if before else verbs[0][1]\n        targets.append(Target(op, path[::-1]))\n    return targets",
     "what": "Engancha cada mención a la siguiente de nivel superior (su contenedor), se queda con las que no contienen a ninguna otra (los destinos) y asigna a cada una el verbo más cercano.",
     "why": "Así «Se añade una letra c) al apartado 2 y una letra g) al apartado 3 del artículo 28» da dos destinos distintos, cada uno con su camino completo.",
     "steps": [
      "Encuentra todas las menciones de la frase y sus verbos.",
      "Cada mención busca hacia delante la siguiente de nivel superior: ese es su contenedor.",
      "Las divisiones («al Capítulo II») que van antes también pueden ser el contenedor de lo que se añade.",
      "Los destinos son las menciones que no contienen a ninguna otra.",
      "A cada destino se le asigna el verbo más cercano que lo precede (o el que lo sigue, en pasiva)."
     ]
    },
    {
     "name": "path_label",
     "kind": "función",
     "lines": [
      122,
      124
     ],
     "code": "def path_label(path: list[tuple[str, str]]) -> str:\n    \"\"\"«Artículo 13 › apartado 2 › letra c»: la forma legible, y que `parse_path` sabe leer.\"\"\"\n    return \" › \".join(d if k in (\"article\", \"provision\", *DIVISIONS) else f\"{KIND_LABEL[k]} {d}\" for k, d in path)",
     "what": "Escribe un camino como «Artículo 13 › apartado 2 › letra c».",
     "why": "Es la forma legible que se guarda en `operation.target`.",
     "steps": []
    },
    {
     "name": "parse_path",
     "kind": "función",
     "lines": [
      127,
      139
     ],
     "code": "def parse_path(label: str) -> list[tuple[str, str]]:\n    out = []\n    for part in label.split(\" › \"):\n        if part.startswith(\"Artículo \"):\n            out.append((\"article\", part))\n        elif part.startswith((\"Capítulo \", \"Título \", \"Sección \")):\n            out.append(({\"Capítulo\": \"chapter\", \"Título\": \"title\", \"Sección\": \"section\"}[part.split()[0]], part))\n        elif part.startswith(\"Disposición \"):\n            out.append((\"provision\", part))\n        else:\n            word, _, des = part.partition(\" \")\n            out.append(({v: k for k, v in KIND_LABEL.items()}[word], des))\n    return out",
     "what": "Lee de vuelta un camino escrito: «Artículo 13 › apartado 2» → [(artículo, …), (apartado, 2)].",
     "why": "El aplicador necesitará entender los destinos que guardamos.",
     "steps": []
    }
   ],
   "usedBy": [
    "apply.py",
    "extract.py"
   ]
  },
  {
   "file": "verify.py",
   "role": "El contraste con el BOE",
   "one": "Comprueba nuestros resultados contra el BOE consolidado.",
   "purpose": "El BOE solo sirve para comprobar, nunca para producir. Aquí se comparan tres cosas por ley: las fechas en las que cambia el texto, los artículos que el BOE dice que se tocaron y si el texto nuevo que extrajimos aparece tal cual en el texto vigente del BOE.",
   "lines": 240,
   "deps": [
    "apply.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      16,
      20
     ],
     "code": "BOE_IDS = {\"law-2-2012\": \"BOE-A-2012-12814\", \"law-4-2012\": \"BOE-A-2012-12816\", \"law-5-2016\": \"BOE-A-2016-11098\",\n           \"law-12-2022\": \"BOE-A-2023-13538\", \"law-6-2016\": \"BOE-A-2017-3069\", \"law-1-2015\": \"BOE-A-2015-6128\",\n           \"law-9-2017\": \"BOE-A-2017-13988\"}\nORDINALS = {\"primera\": 1, \"segunda\": 2, \"tercera\": 3, \"cuarta\": 4, \"quinta\": 5, \"sexta\": 6, \"séptima\": 7, \"octava\": 8,\n            \"novena\": 9, \"décima\": 10, \"única\": 0}",
     "what": "La correspondencia entre nuestras normas y sus identificadores del BOE, y los ordinales («primera» = 1).",
     "why": "Es lo único del BOE que el sistema conoce, y solo se usa para comprobar.",
     "steps": []
    },
    {
     "name": "normalize",
     "kind": "función",
     "lines": [
      23,
      29
     ],
     "code": "def normalize(text: str) -> str:\n    \"\"\"Texto comparable: sin etiquetas, comillas ni espacios dobles, en minúsculas.\"\"\"\n    t = html.unescape(re.sub(r\"<[^>]+>\", \" \", text))\n    for a, b in ((\"\\xa0\", \" \"), (\"“\", '\"'), (\"”\", '\"'), (\"«\", '\"'), (\"»\", '\"'), (\"­\", \"\")):\n        t = t.replace(a, b)\n    t = re.sub(r\"\\s+\", \" \", t).strip().lower()\n    return re.sub(r\"\\(\\s+\", \"(\", re.sub(r\"\\s+([.,;:)])\", r\"\\1\", t))",
     "what": "Deja un texto comparable: sin etiquetas ni comillas ni dobles espacios, en minúsculas.",
     "why": "El BOE y el BOCM escriben lo mismo con pequeñas diferencias tipográficas.",
     "steps": []
    },
    {
     "name": "BoeNorm",
     "kind": "clase",
     "lines": [
      32,
      36
     ],
     "code": "@dataclass\nclass BoeNorm:\n    versions: set[str]\n    amendments: list[tuple[str, str]]       # (relación, texto): «SE MODIFICA», «los arts. 2, 5 … por Ley 11/2022…»\n    latest_text: str",
     "what": "Lo que sabemos de una norma según el BOE: fechas de versión, anotaciones de modificación y texto vigente.",
     "why": "Se guarda en `data/boe/`, así las pruebas funcionan sin red.",
     "steps": []
    },
    {
     "name": "load_boe",
     "kind": "función",
     "lines": [
      39,
      61
     ],
     "code": "def load_boe(boe_dir: Path, boe_id: str) -> BoeNorm:\n    xml = (boe_dir / f\"{boe_id}.texto.xml\").read_text()\n    versions = {f\"{v[:4]}-{v[4:6]}-{v[6:]}\" for v in re.findall(r'fecha_vigencia=\"(\\d{8})\"', xml)}\n    latest = []\n    for block in re.findall(r\"<bloque[^>]*>(.*?)</bloque>\", xml, re.S):\n        vs = re.split(r\"(?=<version )\", block)[1:]\n        if vs:\n            latest.append(vs[-1])\n    analysis = json.loads((boe_dir / f\"{boe_id}.analisis.json\").read_text())[\"data\"]\n    analysis = analysis[0] if isinstance(analysis, list) else analysis\n    found: list[tuple[str, str]] = []\n\n    def walk(o):\n        if isinstance(o, dict):\n            if \"id_norma\" in o and \"relacion\" in o:\n                found.append((o[\"relacion\"][\"texto\"], o[\"texto\"]))\n            for v in o.values():\n                walk(v)\n        elif isinstance(o, list):\n            for v in o:\n                walk(v)\n    walk((analysis.get(\"referencias\") or {}).get(\"posteriores\", []))\n    return BoeNorm(versions, found, normalize(\" \".join(latest)))",
     "what": "Lee los archivos del BOE de una norma y extrae sus versiones, sus anotaciones y el texto vigente.",
     "why": "Las anotaciones del BOE las hace un tercero y pueden tener huecos: por eso son una comprobación, no la fuente.",
     "steps": []
    },
    {
     "name": "boe_targets",
     "kind": "función",
     "lines": [
      64,
      72
     ],
     "code": "def boe_targets(text: str) -> set[str]:\n    \"\"\"Artículos y disposiciones que cita una anotación del BOE: «los arts. 14 y 20 y la disposición adicional 2.2» → {A14, A20, DA2}.\"\"\"\n    out = set()\n    for m in re.finditer(r\"\\barts?\\.\\s*((?:\\d+(?:\\.\\w+)?(?:\\s+bis)?(?:\\s*(?:,|y)\\s*)?)+)\", text):\n        for n in re.findall(r\"\\d+(?:[. ]bis)?\", m.group(1)):\n            out.add(f\"A{n.replace('.bis', ' bis')}\")\n    for kind, n in re.findall(r\"disposici[óo]n\\s+(adicional|transitoria|final|derogatoria)\\s+(\\d+)\", text):\n        out.add(f\"D{kind[0].upper()}{n}\")\n    return out",
     "what": "Saca de una anotación del BOE («los arts. 14 y 20 y la disposición adicional 2.2») la lista de artículos y disposiciones tocados.",
     "why": "Para poder compararla con lo que hemos extraído.",
     "steps": []
    },
    {
     "name": "our_target",
     "kind": "función",
     "lines": [
      75,
      82
     ],
     "code": "def our_target(label: str) -> str | None:\n    \"\"\"«Ley 6/2016 › Disposición transitoria primera › apartado 4» → «DT1»; «… › Artículo 13 › …» → «A13».\"\"\"\n    for part in label.split(\" › \")[1:]:\n        if m := re.match(r\"Artículo (\\d+(?: bis)?)\", part):\n            return f\"A{m.group(1)}\"\n        if m := re.match(r\"Disposición (adicional|transitoria|final|derogatoria) (\\w+)\", part):\n            return f\"D{m.group(1)[0].upper()}{ORDINALS.get(m.group(2), m.group(2))}\"\n    return None",
     "what": "Convierte un destino nuestro («Ley 6/2016 › Artículo 13 › apartado 2») en el mismo formato: «A13».",
     "why": "Misma forma, misma comparación.",
     "steps": []
    },
    {
     "name": "NormReport",
     "kind": "clase",
     "lines": [
      85,
      102
     ],
     "code": "@dataclass\nclass NormReport:\n    norm_id: str\n    boe_dates: set[str]\n    our_dates: set[str]\n    boe_targets: set[str]\n    our_targets: set[str]\n    text_checked: int = 0\n    text_exact: int = 0\n    text_missing: list[str] = field(default_factory=list)\n\n    @property\n    def dates_ok(self) -> bool:\n        return self.boe_dates == self.our_dates\n\n    @property\n    def targets_ok(self) -> bool:\n        return self.boe_targets == self.our_targets",
     "what": "El resultado de la comprobación de una norma: fechas, artículos tocados y texto nuevo, nuestros y del BOE.",
     "why": "Es lo que se enseña en la tabla de resultados.",
     "steps": []
    },
    {
     "name": "verify",
     "kind": "función",
     "lines": [
      105,
      128
     ],
     "code": "def verify(conn: sqlite3.Connection, boe_dir: Path) -> list[NormReport]:\n    reports = []\n    for norm_id, boe_id in BOE_IDS.items():\n        if not conn.execute(\"SELECT 1 FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone():\n            continue\n        boe = load_boe(boe_dir, boe_id)\n        number = conn.execute(\"SELECT number FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone()[0]\n        label = f\"Ley {number}\"\n        ops = conn.execute(\"SELECT * FROM operation WHERE target LIKE ? ORDER BY op_id\", (f\"{label}%\",)).fetchall()\n        dates = {o[\"effect_from\"] for o in ops if o[\"effect_from\"]}\n        ours = {t for o in ops if o[\"op_type\"] not in (\"create\", \"correct\") and (t := our_target(o[\"target\"]))}\n        boe_t = set().union(*(boe_targets(t) for r, t in boe.amendments if not r.lower().startswith(\"correcci\")\n                              and \"corrig\" not in r.lower()), set())\n        rep = NormReport(norm_id, boe.versions, dates, boe_t, ours)\n        for o in ops:\n            if o[\"op_type\"] in (\"add\", \"replace\") and o[\"new_text\"]:\n                probe = re.sub(r\"^(art[ií]culo [\\w ]+?\\.\\s+|\\d+\\.\\s+|[a-zñ]\\)\\s*)\", \"\", normalize(o[\"new_text\"]))\n                rep.text_checked += 1\n                if probe in boe.latest_text:\n                    rep.text_exact += 1\n                else:\n                    rep.text_missing.append(f\"{o['op_id']} {o['target']}\")\n        reports.append(rep)\n    return reports",
     "what": "Para cada norma compara: (1) las fechas de cambio, (2) los artículos que cada fuente dice que se modificaron, (3) que el texto nuevo extraído esté tal cual en el texto vigente del BOE.",
     "why": "Tres comprobaciones independientes. Hoy las 7 leyes salen ✓ en las tres.",
     "steps": []
    },
    {
     "name": "_flat",
     "kind": "función",
     "lines": [
      133,
      137
     ],
     "code": "def _flat(text: str) -> str:\n    \"\"\"Solo letras y números en minúsculas: compara las palabras e ignora cómo se maqueta (espacios, tabuladores, comillas).\"\"\"\n    t = normalize(text).replace(\"º\", \"o\").replace(\"ª\", \"a\").replace(\"°\", \"o\")\n    t = \"\".join(c for c in unicodedata.normalize(\"NFKD\", t) if not unicodedata.combining(c))   # el BOE normaliza tildes («período»)\n    return re.sub(r\"[\\W_]+\", \"\", t)",
     "what": "Deja solo letras y números, en minúsculas y sin tildes.",
     "why": "Compara las palabras e ignora cómo se maqueta. Las tildes se ignoran porque el BOE normaliza la ortografía («período» → «periodo»).",
     "steps": []
    },
    {
     "name": "RE_REPEALED_LINE",
     "kind": "constante",
     "lines": [
      140,
      140
     ],
     "code": "RE_REPEALED_LINE = re.compile(r\"^(?:\\d+\\.|[a-zñ]\\)|[a-zñ]\\.|\\w+\\.)?\\s*\\(?derogad[oa]s?\\)?\\.?$\", re.I)",
     "what": "Reconoce las líneas que solo dicen «(Derogado)».",
     "why": "El BOE las conserva como marca y el BOCM no.",
     "steps": []
    },
    {
     "name": "boe_text",
     "kind": "función",
     "lines": [
      143,
      152
     ],
     "code": "def boe_text(version_xml: str) -> str:\n    \"\"\"Texto legal de una versión del BOE. Se quitan las notas del propio BOE («Se modifica por…», «Téngase en cuenta…»)\n    y las líneas que solo dicen «Derogado»: el BOE las conserva como marca y el BOCM no.\"\"\"\n    keep = []\n    for cls, body in re.findall(r'<p class=\"([^\"]*)\">(.*?)</p>', version_xml, re.S):\n        text = html.unescape(re.sub(r\"<[^>]+>\", \"\", body)).replace(\"\\xa0\", \" \").strip()\n        if cls.startswith(\"nota_pie\") or RE_REPEALED_LINE.match(text) or re.match(r\"(?i)t[eé]ngase en cuenta\", text):\n            continue\n        keep.append(text)\n    return \"\\n\".join(keep)",
     "what": "Saca el texto legal de una versión del BOE, sin sus notas («Se modifica por…», «Téngase en cuenta…») ni las líneas «Derogado».",
     "why": "Las notas son del BOE, no de la ley: contarlas daría falsas diferencias.",
     "steps": []
    },
    {
     "name": "SOURCE_DEFECTS",
     "kind": "constante",
     "lines": [
      156,
      158
     ],
     "code": "SOURCE_DEFECTS = {\n    (\"law-4-2012\", \"Artículo 23\"): \"el XML del BOCM pierde el texto que sigue a un «<» («It<4», «4<It<20»); el BOE conserva ese texto\",\n}",
     "what": "Defectos conocidos del propio XML del BOCM que no se pueden arreglar sin otra fuente.",
     "why": "Se documentan, no se esconden: Ley 4/2012 art. 23, el texto tras un «<» se pierde.",
     "steps": []
    },
    {
     "name": "Divergence",
     "kind": "clase",
     "lines": [
      161,
      167
     ],
     "code": "@dataclass\nclass Divergence:\n    norm_id: str\n    unit: str\n    on: str\n    kind: str                 # text | missing | derogated\n    detail: str",
     "what": "Una diferencia con el BOE: norma, artículo, fecha, tipo (`known`, `source_defect`, `text`, `missing`) y detalle.",
     "why": "Solo `text` y `missing` son fallos sin explicar.",
     "steps": []
    },
    {
     "name": "TextReport",
     "kind": "clase",
     "lines": [
      170,
      176
     ],
     "code": "@dataclass\nclass TextReport:\n    norm_id: str\n    checked: int = 0\n    exact: int = 0\n    expected: int = 0         # divergencias esperadas (el BOE conserva «Artículo N. (Derogado)»)\n    divergences: list[Divergence] = field(default_factory=list)",
     "what": "El resultado de comparar el texto completo de una norma: cuántas comparaciones, cuántas idénticas y las diferencias.",
     "why": "",
     "steps": []
    },
    {
     "name": "boe_versions",
     "kind": "función",
     "lines": [
      179,
      188
     ],
     "code": "def boe_versions(boe_dir: Path, boe_id: str) -> list[tuple[str, str, str]]:\n    \"\"\"(título del bloque, fecha de inicio de la versión, texto) de cada artículo o disposición del BOE y cada versión suya.\"\"\"\n    xml = (boe_dir / f\"{boe_id}.texto.xml\").read_text()\n    out = []\n    for _, tipo, titulo, body in re.findall(r'<bloque id=\"([^\"]+)\" tipo=\"([^\"]+)\" titulo=\"([^\"]*)\">(.*?)</bloque>', xml, re.S):\n        if tipo != \"precepto\":\n            continue\n        for date_, content in re.findall(r'<version [^>]*fecha_vigencia=\"(\\d{8})\"[^>]*>(.*?)</version>', body, re.S):\n            out.append((\" \".join(html.unescape(titulo).split()), f\"{date_[:4]}-{date_[4:6]}-{date_[6:]}\", boe_text(content)))\n    return out",
     "what": "Lista cada artículo o disposición del BOE con la fecha de inicio y el texto de cada una de sus versiones.",
     "why": "Cada versión del BOE es una fecha en la que comparar.",
     "steps": []
    },
    {
     "name": "first_difference",
     "kind": "función",
     "lines": [
      191,
      193
     ],
     "code": "def first_difference(ours: str, theirs: str, width: int = 50) -> str:\n    n = next((i for i, (a, b) in enumerate(zip(ours, theirs)) if a != b), min(len(ours), len(theirs)))\n    return f\"en la letra {n}: nosotros «…{ours[max(0, n - 20):n + width]}» / BOE «…{theirs[max(0, n - 20):n + width]}»\"",
     "what": "Dónde empiezan a diferir dos textos, con un trozo de cada uno.",
     "why": "Para entender una diferencia de un vistazo.",
     "steps": []
    },
    {
     "name": "_articles_under_review",
     "kind": "función",
     "lines": [
      196,
      204
     ],
     "code": "def _articles_under_review(conn: sqlite3.Connection, norm_id: str, skipped: set[str]) -> set[str]:\n    \"\"\"Artículos o disposiciones de la norma con alguna operación en revisión o saltada al aplicar.\"\"\"\n    number = conn.execute(\"SELECT number FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone()[0]\n    out = set()\n    for o in conn.execute(\"SELECT op_id, target, status FROM operation WHERE target LIKE ? AND op_type != 'create'\",\n                          (f\"% {number} ›%\",)):\n        if o[\"status\"] == \"pending_review\" or o[\"op_id\"] in skipped:\n            out.add(\" \".join(o[\"target\"].split(\" › \")[1].split()))\n    return out",
     "what": "Artículos con alguna operación en revisión o saltada al aplicar.",
     "why": "Una diferencia ahí ya está en la cola de revisión: es una divergencia conocida.",
     "steps": []
    },
    {
     "name": "verify_text",
     "kind": "función",
     "lines": [
      207,
      240
     ],
     "code": "def verify_text(conn: sqlite3.Connection, boe_dir: Path, skipped: set[str] = frozenset()) -> list[TextReport]:\n    \"\"\"Compara, para cada artículo o disposición del BOE y cada una de sus versiones, el texto completo con el nuestro.\n\n    `skipped`: operaciones que el aplicador no pudo aplicar. Una divergencia en un artículo con operaciones en revisión\n    o saltadas es una divergencia conocida (`known`): ya está en la cola de revisión. Las demás son fallos.\n    \"\"\"\n    from .apply import text_at          # aquí para no crear una dependencia circular al importar\n    reports = []\n    for norm_id, boe_id in BOE_IDS.items():\n        if not conn.execute(\"SELECT 1 FROM norm WHERE norm_id = ?\", (norm_id,)).fetchone():\n            continue\n        rep = TextReport(norm_id)\n        review = _articles_under_review(conn, norm_id, set(skipped))\n        for titulo, on, content in boe_versions(boe_dir, boe_id):\n            theirs = _flat(content)\n            ours = text_at(conn, norm_id, titulo, on)\n            rep.checked += 1\n            if ours is None:\n                if \"\\n\" not in content.strip():            # el BOE solo conserva el título: «Artículo 22. … (Derogado)»\n                    rep.expected += 1\n                else:\n                    rep.divergences.append(Divergence(norm_id, titulo, on, \"missing\", \"el BOE tiene texto y nosotros no\"))\n                continue\n            mine = _flat(ours.text)\n            if mine == theirs:\n                rep.exact += 1\n            else:\n                if (norm_id, titulo) in SOURCE_DEFECTS:\n                    kind, why = \"source_defect\", SOURCE_DEFECTS[(norm_id, titulo)]\n                else:\n                    kind, why = (\"known\" if titulo in review else \"text\"), first_difference(mine, theirs)\n                rep.divergences.append(Divergence(norm_id, titulo, on, kind, why))\n        reports.append(rep)\n    return reports",
     "what": "Para cada artículo del BOE y cada versión suya, compara el texto completo con el que da `text_at` en esa fecha.",
     "why": "La prueba más dura: 283 comparaciones. Hoy 270 idénticas, 1 esperada («Derogado») y 12 explicadas.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "review.py",
    "site.py",
    "export.py"
   ]
  },
  {
   "file": "xmlio.py",
   "role": "El lector de XML",
   "one": "Convierte los bytes de un XML del BOCM en un objeto Python.",
   "purpose": "Lee un XML del BOCM y devuelve un objeto `Publicacion` con los datos que nos interesan (identificador, tipo, fechas, título y texto). Está configurado para ser seguro: los archivos descargados de Internet no son de fiar y no se les permite cargar archivos externos ni usar la red.",
   "lines": 46,
   "deps": [],
   "parts": [
    {
     "name": "_PARSER",
     "kind": "constante",
     "lines": [
      8,
      8
     ],
     "code": "_PARSER = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False, huge_tree=False)",
     "what": "El lector de XML, configurado sin entidades externas (`resolve_entities=False`), sin DTD y sin red.",
     "why": "Los XML vienen de Internet. Un XML malicioso podría intentar leer archivos locales o hacer peticiones de red; así se cierra esa puerta.",
     "steps": []
    },
    {
     "name": "Publicacion",
     "kind": "clase",
     "lines": [
      11,
      17
     ],
     "code": "class Publicacion(BaseModel):\n    id: str\n    rango: str\n    fecha_publicacion: str\n    fecha_disposicion: str\n    titulo: str\n    texto: str",
     "what": "Un objeto con los 6 datos que sacamos de un XML: id, rango, fechas, título y texto. Es un modelo de `pydantic`, que valida los tipos.",
     "why": "Trabajar con un objeto en vez de con un árbol XML hace el resto del código más simple y fácil de probar.",
     "steps": []
    },
    {
     "name": "_t",
     "kind": "función",
     "lines": [
      20,
      22
     ],
     "code": "def _t(root: etree._Element, tag: str) -> str:\n    el = root.find(f\".//{tag}\")\n    return \" \".join((el.text or \"\").split()) if el is not None else \"\"",
     "what": "Lee el texto de una etiqueta (por ejemplo `<titulo>`) y colapsa los espacios y saltos de línea en uno solo.",
     "why": "Los títulos del BOCM traen saltos de línea («Ley\\n– Ley 2/2012…»); esto los deja en una línea limpia.",
     "steps": []
    },
    {
     "name": "parse_publicacion",
     "kind": "función",
     "lines": [
      25,
      42
     ],
     "code": "def parse_publicacion(data: bytes) -> Publicacion:\n    \"\"\"Parsea los bytes de un XML del BOCM. Lanza ValueError si no es un documento del BOCM.\"\"\"\n    try:\n        root = etree.fromstring(data, _PARSER)\n    except etree.XMLSyntaxError as e:\n        raise ValueError(f\"XML no válido: {e}\") from e\n    if root.tag != \"documento\" or root.find(\".//identificador\") is None:\n        raise ValueError(\"no es un documento del BOCM (falta <documento>/<identificador>)\")\n    texto_el = root.find(\".//texto\")\n    texto = \"\".join(texto_el.itertext()) if texto_el is not None else \"\"\n    return Publicacion(\n        id=_t(root, \"identificador\"),\n        rango=_t(root, \"rango\"),\n        fecha_publicacion=_t(root, \"fecha_publicacion\"),\n        fecha_disposicion=_t(root, \"fecha_disposicion\"),\n        titulo=_t(root, \"titulo\"),\n        texto=texto,\n    )",
     "what": "Recibe los bytes de un XML, lo parsea y devuelve una `Publicacion`. Lanza `ValueError` si el XML está mal formado o no es un documento del BOCM.",
     "why": "Comprobar la raíz `<documento>` y la etiqueta `<identificador>` rechaza, por ejemplo, la página HTML de error que el BOCM devuelve con un 404.",
     "steps": [
      "Parsea los bytes con el parser seguro; un XML mal formado se convierte en `ValueError`.",
      "Comprueba que la raíz es `<documento>` y que existe `<identificador>`.",
      "Junta todo el texto de la etiqueta `<texto>` (que es texto plano, sin etiquetas de artículo).",
      "Construye y devuelve la `Publicacion`."
     ]
    },
    {
     "name": "leer_publicacion",
     "kind": "función",
     "lines": [
      45,
      46
     ],
     "code": "def leer_publicacion(path: Path) -> Publicacion:\n    return parse_publicacion(Path(path).read_bytes())",
     "what": "Atajo: lee un archivo del disco y llama a `parse_publicacion`.",
     "why": "Separar «leer bytes» de «interpretar bytes» permite usar el mismo parser con lo descargado de la red o con lo guardado en disco.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "ingest.py",
    "classify.py",
    "load.py",
    "extract.py"
   ]
  },
  {
   "file": "db.py",
   "role": "El esquema de la base de datos",
   "one": "Las 6 tablas, sus reglas y cómo crearlas.",
   "purpose": "Define las 6 tablas de SQLite con todas las reglas de integridad (valores permitidos, claves foráneas, versiones sin solapes…) y las funciones para abrir y crear la base de datos. Las reglas viven aquí, en SQL, y no en Python: así ningún código futuro puede saltárselas por accidente.",
   "lines": 134,
   "deps": [
    "enums.py"
   ],
   "parts": [
    {
     "name": "Constantes",
     "kind": "constante",
     "lines": [
      8,
      8
     ],
     "code": "DEFAULT_DB = Path(\"data/consolidation.db\")",
     "what": "`DEFAULT_DB` es la ruta por defecto de la base de datos: `data/consolidation.db`.",
     "why": "Un solo sitio para la ruta; todos los comandos la usan salvo que les pases otra.",
     "steps": []
    },
    {
     "name": "_in",
     "kind": "función",
     "lines": [
      11,
      13
     ],
     "code": "def _in(col: str, enum: type[StrEnum]) -> str:\n    vals = \", \".join(f\"'{m.value}'\" for m in enum)\n    return f\"CHECK ({col} IN ({vals}))\"",
     "what": "Genera un trozo de SQL `CHECK (columna IN ('a', 'b', ...))` a partir de una lista de valores (un `StrEnum`).",
     "why": "Así los valores permitidos no se escriben dos veces (en Python y en SQL): se escriben en `enums.py` y de ahí salen las restricciones.",
     "steps": []
    },
    {
     "name": "connect",
     "kind": "función",
     "lines": [
      114,
      118
     ],
     "code": "def connect(path: Path = DEFAULT_DB) -> sqlite3.Connection:\n    conn = sqlite3.connect(path)\n    conn.execute(\"PRAGMA foreign_keys = ON\")\n    conn.row_factory = sqlite3.Row\n    return conn",
     "what": "Abre la base de datos y activa las claves foráneas (`PRAGMA foreign_keys = ON`). Las filas se devuelven como diccionarios (`row['sha256']`).",
     "why": "SQLite trae las claves foráneas desactivadas por defecto; sin esa línea no comprobaría que `norm.base_pub_id` apunta a una publicación real.",
     "steps": []
    },
    {
     "name": "init_db",
     "kind": "función",
     "lines": [
      121,
      134
     ],
     "code": "def init_db(path: Path = DEFAULT_DB, *, overwrite: bool = False) -> None:\n    \"\"\"Crea la base de datos vacía. Es idempotente: si ya existe y no se pide overwrite, no toca nada.\"\"\"\n    path = Path(path)\n    if path.exists():\n        if not overwrite:\n            return\n        path.unlink()\n    path.parent.mkdir(parents=True, exist_ok=True)\n    conn = connect(path)\n    try:\n        with conn:\n            conn.executescript(SCHEMA)\n    finally:\n        conn.close()",
     "what": "Crea el archivo de la base de datos con las 6 tablas. Si ya existe y no pides `overwrite`, no hace nada.",
     "why": "Idempotente: puedes lanzarlo siempre al principio sin riesgo de borrar datos.",
     "steps": []
    },
    {
     "name": "table ingested_publication",
     "kind": "SQL · tabla",
     "lines": null,
     "code": "CREATE TABLE ingested_publication (\n    pub_id      TEXT PRIMARY KEY,                     -- BOCM-AAAAMMDD-K\n    file_path   TEXT NOT NULL,                        -- XML descargado, tal cual\n    sha256      TEXT NOT NULL CHECK (length(sha256) = 64),\n    fetched_at  TEXT                                  -- NULL si el archivo ya estaba en disco\n);",
     "what": "Una fila por XML descargado: identificador, ruta del archivo, huella SHA-256 (exactamente 64 caracteres) y cuándo se descargó.",
     "why": "La ingesta solo escribe aquí y nunca modifica lo escrito. Así lo que llega y lo que se entiende están separados.",
     "steps": []
    },
    {
     "name": "table publication",
     "kind": "SQL · tabla",
     "lines": null,
     "code": "CREATE TABLE publication (\n    pub_id          TEXT PRIMARY KEY REFERENCES ingested_publication (pub_id),\n    doc_type        TEXT NOT NULL DEFAULT '',         -- valor crudo del BOCM (LEY, DECRETO...; vacío en anuncios)\n    date_published  TEXT NOT NULL,                    -- AAAA-MM-DD\n    date_signed     TEXT,                             -- AAAA-MM-DD\n    title           TEXT NOT NULL,\n    category        TEXT NOT NULL CHECK (category IN ('new', 'amends', 'correction', 'restated_text', 'ignore'))\n);",
     "what": "Una fila por publicación ya clasificada: tipo del BOCM, fechas, título y `category` (solo valores permitidos). Su `pub_id` apunta a `ingested_publication`.",
     "why": "Una publicación ingerida sin fila aquí está pendiente de clasificar; con `category = ignore` está revisada y descartada. Al estar separada, la categoría puede recalcularse sin tocar la ingesta.",
     "steps": []
    },
    {
     "name": "table norm",
     "kind": "SQL · tabla",
     "lines": null,
     "code": "CREATE TABLE norm (\n    norm_id      TEXT PRIMARY KEY,\n    norm_type    TEXT NOT NULL CHECK (norm_type IN ('law', 'decree', 'legislative_decree', 'order')),\n    number       TEXT NOT NULL,                       -- p. ej. 2/2012\n    title        TEXT NOT NULL,\n    base_pub_id  TEXT NOT NULL REFERENCES publication (pub_id),\n    eli          TEXT,\n    UNIQUE (norm_type, number)\n);",
     "what": "Una fila por norma. `base_pub_id` apunta a la publicación donde nació; `UNIQUE (norm_type, number)` impide registrar dos veces la misma norma.",
     "why": "Separar la norma de su publicación permite que una norma tenga muchas publicaciones (la original y las modificaciones).",
     "steps": []
    },
    {
     "name": "table unit",
     "kind": "SQL · tabla",
     "lines": null,
     "code": "CREATE TABLE unit (\n    unit_id    TEXT PRIMARY KEY,                      -- estable, no cambia al renumerar\n    norm_id    TEXT NOT NULL REFERENCES norm (norm_id),\n    unit_type  TEXT NOT NULL CHECK (unit_type IN ('title', 'chapter', 'section', 'article', 'paragraph', 'letter', 'additional_provision', 'transitional_provision', 'repealing_provision', 'final_provision', 'annex')),\n    parent_id  TEXT REFERENCES unit (unit_id),        -- NULL = cuelga de la norma\n    position   INTEGER NOT NULL                       -- orden dentro del padre\n);",
     "what": "Cada pieza de una norma (artículo, apartado…). Guarda solo lo estable: identificador, tipo, padre y posición.",
     "why": "El texto y el nombre («art. 2 bis») cambian con el tiempo, así que viven en `unit_version`. Con un identificador que no cambia, renumerar no rompe la historia.",
     "steps": []
    },
    {
     "name": "table operation",
     "kind": "SQL · tabla",
     "lines": null,
     "code": "CREATE TABLE operation (\n    op_id          TEXT PRIMARY KEY,\n    source_pub_id  TEXT NOT NULL REFERENCES publication (pub_id),\n    instruction    TEXT NOT NULL,                     -- frase original, literal\n    op_type        TEXT NOT NULL CHECK (op_type IN ('create', 'add', 'replace', 'delete', 'repeal', 'renumber', 'replace_text', 'correct')),\n    target         TEXT NOT NULL,                     -- de lo grande a lo pequeño\n    new_text       TEXT,                              -- literal de lo que va entre « »\n    effect_from    TEXT,                              -- AAAA-MM-DD; NULL si es desconocida\n    effect_type    TEXT NOT NULL CHECK (effect_type IN ('explicit', 'entry_into_force_clause', 'retroactive', 'unknown')),\n    effect_ref     TEXT,                              -- disposición o frase que lo justifica\n    method         TEXT NOT NULL CHECK (method IN ('rule', 'ai', 'human')),\n    status         TEXT NOT NULL CHECK (status IN ('applied', 'pending_review', 'rejected')),\n    note           TEXT                               -- por qué requiere revisión (NULL si no hace falta)\n);",
     "what": "Cada instrucción leída de una publicación: qué hace, sobre qué, con qué texto y desde cuándo. Incluye de dónde sale la fecha y quién la extrajo.",
     "why": "Guardar la frase original (`instruction`) permite auditar cualquier resultado volviendo a lo que dijo el BOCM.",
     "steps": []
    },
    {
     "name": "table unit_version",
     "kind": "SQL · tabla",
     "lines": null,
     "code": "CREATE TABLE unit_version (\n    version_id   TEXT PRIMARY KEY,\n    unit_id      TEXT NOT NULL REFERENCES unit (unit_id),\n    designation  TEXT NOT NULL,                       -- p. ej. «Artículo 2 bis»\n    content      TEXT NOT NULL,\n    valid_from   TEXT NOT NULL,                       -- primer día en vigor\n    valid_until  TEXT,                                -- último día en vigor; NULL = sigue vigente\n    CHECK (valid_until IS NULL OR valid_until >= valid_from)\n);",
     "what": "Una fila por cada versión de cada unidad, con `valid_from` y `valid_until`. La restricción exige que `valid_until` no sea anterior a `valid_from`.",
     "why": "Es la tabla que responde a «¿qué decía el artículo X el día D?». Está pensada para reconstruirse, no para editarse a mano.",
     "steps": []
    },
    {
     "name": "table version_operation",
     "kind": "SQL · tabla",
     "lines": null,
     "code": "CREATE TABLE version_operation (\n    version_id  TEXT NOT NULL REFERENCES unit_version (version_id),\n    op_id       TEXT NOT NULL REFERENCES operation (op_id),\n    PRIMARY KEY (version_id, op_id)\n);",
     "what": "Une cada versión con las operaciones de las que sale.",
     "why": "Una versión puede salir de varias operaciones (un acto y una corrección posterior). Así la procedencia se obtiene sin guardar listas dentro de una columna.",
     "steps": []
    },
    {
     "name": "índices",
     "kind": "SQL · índices",
     "lines": null,
     "code": "CREATE INDEX idx_unit_norm        ON unit (norm_id);\nCREATE INDEX idx_operation_source ON operation (source_pub_id);\nCREATE INDEX idx_version_lookup   ON unit_version (unit_id, valid_from);\n\n-- Regla de integridad: la base de una norma es una publicación 'new' o 'restated_text'.",
     "what": "Tres índices para que las búsquedas frecuentes (unidades de una norma, operaciones de una publicación, versiones de una unidad por fecha) sean rápidas.",
     "why": "Sin índices SQLite recorrería la tabla entera; con ellos, consultar una fecha no depende de cuántas versiones haya.",
     "steps": []
    },
    {
     "name": "regla: base de la norma",
     "kind": "SQL · trigger",
     "lines": null,
     "code": "CREATE TRIGGER norm_base_ins BEFORE INSERT ON norm\nWHEN (SELECT category FROM publication WHERE pub_id = NEW.base_pub_id) NOT IN ('new', 'restated_text')\nBEGIN SELECT RAISE(ABORT, 'norm.base_pub_id must be a publication with category new or restated_text'); END;\n\nCREATE TRIGGER norm_base_upd BEFORE UPDATE OF base_pub_id ON norm\nWHEN (SELECT category FROM publication WHERE pub_id = NEW.base_pub_id) NOT IN ('new', 'restated_text')\nBEGIN SELECT RAISE(ABORT, 'norm.base_pub_id must be a publication with category new or restated_text'); END;\n\n-- Regla de integridad: las versiones de una misma unidad no se solapan.",
     "what": "Dos *triggers* (reglas que se ejecutan antes de insertar o actualizar) que rechazan una norma cuya `base_pub_id` no sea una publicación `new` o `restated_text`.",
     "why": "SQL no puede expresar esto con un simple `CHECK` porque hay que mirar otra tabla; un trigger sí.",
     "steps": []
    },
    {
     "name": "regla: sin solapes",
     "kind": "SQL · trigger",
     "lines": null,
     "code": "CREATE TRIGGER version_overlap_ins BEFORE INSERT ON unit_version\nWHEN EXISTS (\n    SELECT 1 FROM unit_version v\n    WHERE v.unit_id = NEW.unit_id\n      AND v.valid_from <= COALESCE(NEW.valid_until, '9999-12-31')\n      AND COALESCE(v.valid_until, '9999-12-31') >= NEW.valid_from)\nBEGIN SELECT RAISE(ABORT, 'overlapping versions for the same unit'); END;\n\nCREATE TRIGGER version_overlap_upd BEFORE UPDATE OF valid_from, valid_until ON unit_version\nWHEN EXISTS (\n    SELECT 1 FROM unit_version v\n    WHERE v.unit_id = NEW.unit_id AND v.version_id <> NEW.version_id\n      AND v.valid_from <= COALESCE(NEW.valid_until, '9999-12-31')\n      AND COALESCE(v.valid_until, '9999-12-31') >= NEW.valid_from)\nBEGIN SELECT RAISE(ABORT, 'overlapping versions for the same unit'); END;",
     "what": "Dos *triggers* que rechazan una versión si sus fechas se solapan con otra versión de la misma unidad.",
     "why": "Garantiza que para una unidad y un día solo hay una versión en vigor, o ninguna. Sin esto, un fallo del aplicador podría dar dos textos para el mismo día.",
     "steps": []
    }
   ],
   "usedBy": [
    "cli.py",
    "pipeline.py"
   ]
  },
  {
   "file": "enums.py",
   "role": "Los valores permitidos",
   "one": "Las listas de valores de cada columna categórica.",
   "purpose": "Es el único sitio donde están escritos los valores permitidos de las columnas categóricas (`new`, `amends`, `add`, `repeal`…). `db.py` los lee para generar las restricciones SQL. Si añades un valor aquí, la base de datos lo admite automáticamente.",
   "lines": 62,
   "deps": [],
   "parts": [
    {
     "name": "Category",
     "kind": "clase",
     "lines": [
      5,
      11
     ],
     "code": "class Category(StrEnum):\n    \"\"\"publication.category: qué tipo de publicación es, para decidir si hay que leerla.\"\"\"\n    NEW = \"new\"                      # norma que nace\n    AMENDS = \"amends\"                # modifica otra norma\n    CORRECTION = \"correction\"        # corrección de errores\n    RESTATED_TEXT = \"restated_text\"  # texto refundido\n    IGNORE = \"ignore\"                # convenios, anuncios, nombramientos...",
     "what": "Los 5 tipos de publicación: `new`, `amends`, `correction`, `restated_text`, `ignore`. Decide si hay que leerla o se descarta.",
     "why": "Se usa una `StrEnum` (una lista cerrada de textos) para que un error tipográfico como «NUEVA» o «nuevo» sea imposible: solo existen estos valores.",
     "steps": []
    },
    {
     "name": "NormType",
     "kind": "clase",
     "lines": [
      14,
      18
     ],
     "code": "class NormType(StrEnum):\n    LAW = \"law\"\n    DECREE = \"decree\"\n    LEGISLATIVE_DECREE = \"legislative_decree\"\n    ORDER = \"order\"",
     "what": "El tipo de norma que consolidamos: ley, decreto, decreto legislativo, orden.",
     "why": "Es una lista distinta de `doc_type` (lo que dice el BOCM): aquí solo van las clases que de verdad consolidamos.",
     "steps": []
    },
    {
     "name": "UnitType",
     "kind": "clase",
     "lines": [
      21,
      32
     ],
     "code": "class UnitType(StrEnum):\n    TITLE = \"title\"\n    CHAPTER = \"chapter\"\n    SECTION = \"section\"\n    ARTICLE = \"article\"\n    PARAGRAPH = \"paragraph\"          # «apartado»\n    LETTER = \"letter\"                # «letra»\n    ADDITIONAL_PROVISION = \"additional_provision\"\n    TRANSITIONAL_PROVISION = \"transitional_provision\"\n    REPEALING_PROVISION = \"repealing_provision\"\n    FINAL_PROVISION = \"final_provision\"\n    ANNEX = \"annex\"",
     "what": "Las piezas en que se divide una norma: título, capítulo, sección, artículo, apartado, letra, las cuatro clases de disposición y anexo.",
     "why": "Los actos modifican artículos, apartados y letras; título y capítulo solo agrupan, pero los guardamos para poder reconstruir el texto entero.",
     "steps": []
    },
    {
     "name": "OpType",
     "kind": "clase",
     "lines": [
      35,
      43
     ],
     "code": "class OpType(StrEnum):\n    CREATE = \"create\"                # nace la norma (texto original)\n    ADD = \"add\"\n    REPLACE = \"replace\"\n    DELETE = \"delete\"                # «se suprime»\n    REPEAL = \"repeal\"                # «se deroga»\n    RENUMBER = \"renumber\"\n    REPLACE_TEXT = \"replace_text\"    # «donde dice… debe decir»\n    CORRECT = \"correct\"              # corrección de errores",
     "what": "Qué hace una instrucción de cambio: `create`, `add`, `replace`, `delete`, `repeal`, `renumber`, `replace_text`, `correct`.",
     "why": "Es el vocabulario con el que describiremos cada «Uno., Dos., Tres.» de un acto modificador. `create` es especial: representa el nacimiento de la norma.",
     "steps": []
    },
    {
     "name": "EffectType",
     "kind": "clase",
     "lines": [
      46,
      50
     ],
     "code": "class EffectType(StrEnum):\n    EXPLICIT = \"explicit\"                              # la dice la propia instrucción\n    ENTRY_INTO_FORCE_CLAUSE = \"entry_into_force_clause\"  # la dice la disposición final del acto\n    RETROACTIVE = \"retroactive\"                        # corrección de errores: rige desde la entrada en vigor de la norma corregida\n    UNKNOWN = \"unknown\"                                # no se pudo deducir; nunca se inventa",
     "what": "De dónde sale la fecha de efecto: `explicit`, `entry_into_force_clause` o `unknown`.",
     "why": "Distinguir el origen permite medir la fiabilidad y auditar. `unknown` existe para no inventar nunca una fecha.",
     "steps": []
    },
    {
     "name": "Method",
     "kind": "clase",
     "lines": [
      53,
      56
     ],
     "code": "class Method(StrEnum):\n    RULE = \"rule\"\n    AI = \"ai\"\n    HUMAN = \"human\"",
     "what": "Quién extrajo la operación: `rule`, `ai` o `human`.",
     "why": "Sirve para medir qué porcentaje se resuelve automáticamente y para revisar solo lo que viene de la IA.",
     "steps": []
    },
    {
     "name": "Status",
     "kind": "clase",
     "lines": [
      59,
      62
     ],
     "code": "class Status(StrEnum):\n    APPLIED = \"applied\"\n    PENDING_REVIEW = \"pending_review\"\n    REJECTED = \"rejected\"",
     "what": "En qué punto está una operación: `applied`, `pending_review` o `rejected`.",
     "why": "Alimenta la cola de revisión: lo dudoso queda `pending_review` y no se aplica hasta que una persona lo valide.",
     "steps": []
    }
   ],
   "usedBy": [
    "apply.py",
    "classify.py",
    "load.py",
    "split.py",
    "effect.py",
    "extract.py",
    "refs.py",
    "db.py"
   ]
  }
 ],
 "flows": [
  {
   "id": "ingest",
   "title": "Ingesta y clasificación",
   "steps": [
    {
     "file": "cli.py",
     "part": "ingest_cmd",
     "title": "Escribes el comando",
     "text": "`bocm ingest` lee la lista de identificadores, crea la base de datos y prepara el descargador."
    },
    {
     "file": "db.py",
     "part": "init_db",
     "title": "Se asegura la base de datos",
     "text": "Si `data/consolidation.db` no existe, la crea con sus tablas y reglas. Si existe, no la toca."
    },
    {
     "file": "ingest.py",
     "part": "ingest",
     "title": "Recorre los identificadores",
     "text": "Carga el manifiesto, procesa cada identificador una vez y guarda el manifiesto al final."
    },
    {
     "file": "ingest.py",
     "part": "xml_url",
     "title": "Construye la URL",
     "text": "`BOCM-20120615-1` se convierte en la URL exacta del XML en bocm.es."
    },
    {
     "file": "ingest.py",
     "part": "PoliteFetcher",
     "title": "Descarga (si falta)",
     "text": "Si el XML no está en `data/raw/`, lo pide con una pausa de 10 s desde la petición anterior."
    },
    {
     "file": "xmlio.py",
     "part": "parse_publicacion",
     "title": "Valida el XML",
     "text": "Comprueba que es un documento del BOCM con el identificador esperado."
    },
    {
     "file": "ingest.py",
     "part": "ingest_one",
     "title": "Compara la huella",
     "text": "Calcula el SHA-256 y lo compara con la base de datos: mismo, igual; distinto, `changed` y no se toca."
    },
    {
     "file": "db.py",
     "part": "table ingested_publication",
     "title": "Se registra archivo + huella",
     "text": "Se inserta la fila en `ingested_publication`. Aquí acaba la ingesta: no se ha interpretado nada del contenido."
    },
    {
     "file": "cli.py",
     "part": "classify_cmd",
     "title": "Ejecutas la clasificación",
     "text": "`bocm classify` busca lo ingerido que aún no se ha clasificado."
    },
    {
     "file": "classify.py",
     "part": "classify",
     "title": "Se lee y se clasifica",
     "text": "Relee cada XML guardado, comprueba su huella, extrae tipo, fechas y título y decide la categoría."
    },
    {
     "file": "db.py",
     "part": "table publication",
     "title": "Se registra la publicación",
     "text": "Se inserta la fila en `publication`; la base de datos rechaza categorías no permitidas."
    }
   ]
  },
  {
   "id": "extract",
   "title": "Trocear y extraer",
   "steps": [
    {
     "file": "cli.py",
     "part": "load_cmd",
     "title": "Cargas una ley base",
     "text": "`bocm load BOCM-20120615-1` pide cargar la Ley 2/2012."
    },
    {
     "file": "load.py",
     "part": "load_norm",
     "title": "Se prepara la carga",
     "text": "Lee el XML guardado y saca «Ley 2/2012» del título."
    },
    {
     "file": "split.py",
     "part": "split_norm",
     "title": "Se trocea la ley",
     "text": "El texto plano se convierte en un árbol: capítulos, artículos, apartados, letras, disposiciones."
    },
    {
     "file": "effect.py",
     "part": "effect_for",
     "title": "Se calcula la entrada en vigor",
     "text": "La disposición final séptima dice «al mes de su publicación»: 15 de junio + 1 mes = 15 de julio de 2012."
    },
    {
     "file": "load.py",
     "part": "load_norm",
     "title": "Se guarda todo",
     "text": "La norma, la operación `create`, las 64 unidades y la primera versión de cada una, todas con valid_from 2012-07-15."
    },
    {
     "file": "cli.py",
     "part": "extract_cmd",
     "title": "Lees un acto modificador",
     "text": "`bocm extract BOCM-20121229-2` pide leer la Ley 8/2012."
    },
    {
     "file": "extract.py",
     "part": "segments",
     "title": "Separa frases y citas",
     "text": "En el artículo 13: la frase «Se adiciona al Capítulo II de la Ley 2/2012…» y la cita «Artículo 2 bis. Licencias urbanísticas…»."
    },
    {
     "file": "refs.py",
     "part": "parse_targets",
     "title": "Entiende el destino",
     "text": "Capítulo II › Artículo 2 bis, con el verbo «adiciona»: operación `add`."
    },
    {
     "file": "effect.py",
     "part": "effect_for",
     "title": "Calcula desde cuándo rige",
     "text": "La Ley 8/2012 entra en vigor «el día 1 de enero de 2013» y ninguna excepción cita el artículo 13."
    },
    {
     "file": "extract.py",
     "part": "find_unit",
     "title": "Comprueba que el destino existe",
     "text": "El Capítulo II existe en la Ley 2/2012 y el 2 bis aún no: todo cuadra."
    },
    {
     "file": "extract.py",
     "part": "extract",
     "title": "Guarda la operación",
     "text": "Una fila en `operation`: add, desde 2013-01-01, con la frase original y el texto nuevo."
    },
    {
     "file": "verify.py",
     "part": "verify",
     "title": "Se contrasta con el BOE",
     "text": "El BOE dice que la Ley 2/2012 cambia el 2012-07-15 y el 2013-01-01, y que se añadió el art. 2 bis: coincide."
    }
   ]
  }
 ]
};
