"""Verificación contra el BOE consolidado. El BOE solo sirve para COMPROBAR resultados, nunca para producirlos.

Compara, por norma y con respuestas del BOE guardadas en `data/boe/`:
  1. las fechas en que cambia el texto (versiones),
  2. los actos modificadores y los artículos/disposiciones que tocan (lo que dice el BOE vs lo que hemos extraído),
  3. que el texto nuevo de cada operación aparece tal cual en el texto vigente del BOE.
"""
import html
import json
import re
import sqlite3
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

BOE_IDS = {"law-2-2012": "BOE-A-2012-12814", "law-4-2012": "BOE-A-2012-12816", "law-5-2016": "BOE-A-2016-11098",
           "law-12-2022": "BOE-A-2023-13538", "law-6-2016": "BOE-A-2017-3069", "law-1-2015": "BOE-A-2015-6128",
           "law-9-2017": "BOE-A-2017-13988"}
ORDINALS = {"primera": 1, "segunda": 2, "tercera": 3, "cuarta": 4, "quinta": 5, "sexta": 6, "séptima": 7, "octava": 8,
            "novena": 9, "décima": 10, "única": 0}


def normalize(text: str) -> str:
    """Texto comparable: sin etiquetas, comillas ni espacios dobles, en minúsculas."""
    t = html.unescape(re.sub(r"<[^>]+>", " ", text))
    for a, b in (("\xa0", " "), ("“", '"'), ("”", '"'), ("«", '"'), ("»", '"'), ("­", "")):
        t = t.replace(a, b)
    t = re.sub(r"\s+", " ", t).strip().lower()
    return re.sub(r"\(\s+", "(", re.sub(r"\s+([.,;:)])", r"\1", t))


@dataclass
class BoeNorm:
    versions: set[str]
    amendments: list[tuple[str, str]]       # (relación, texto): «SE MODIFICA», «los arts. 2, 5 … por Ley 11/2022…»
    latest_text: str


def load_boe(boe_dir: Path, boe_id: str) -> BoeNorm:
    xml = (boe_dir / f"{boe_id}.texto.xml").read_text()
    versions = {f"{v[:4]}-{v[4:6]}-{v[6:]}" for v in re.findall(r'fecha_vigencia="(\d{8})"', xml)}
    latest = []
    for block in re.findall(r"<bloque[^>]*>(.*?)</bloque>", xml, re.S):
        vs = re.split(r"(?=<version )", block)[1:]
        if vs:
            latest.append(vs[-1])
    analysis = json.loads((boe_dir / f"{boe_id}.analisis.json").read_text())["data"]
    analysis = analysis[0] if isinstance(analysis, list) else analysis
    found: list[tuple[str, str]] = []

    def walk(o):
        if isinstance(o, dict):
            if "id_norma" in o and "relacion" in o:
                found.append((o["relacion"]["texto"], o["texto"]))
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk((analysis.get("referencias") or {}).get("posteriores", []))
    return BoeNorm(versions, found, normalize(" ".join(latest)))


def boe_targets(text: str) -> set[str]:
    """Artículos y disposiciones que cita una anotación del BOE: «los arts. 14 y 20 y la disposición adicional 2.2» → {A14, A20, DA2}."""
    out = set()
    for m in re.finditer(r"\barts?\.\s*((?:\d+(?:\.\w+)?(?:\s+bis)?(?:\s*(?:,|y)\s*)?)+)", text):
        for n in re.findall(r"\d+(?:[. ]bis)?", m.group(1)):
            out.add(f"A{n.replace('.bis', ' bis')}")
    for kind, n in re.findall(r"disposici[óo]n\s+(adicional|transitoria|final|derogatoria)\s+(\d+)", text):
        out.add(f"D{kind[0].upper()}{n}")
    return out


def our_target(label: str) -> str | None:
    """«Ley 6/2016 › Disposición transitoria primera › apartado 4» → «DT1»; «… › Artículo 13 › …» → «A13»."""
    for part in label.split(" › ")[1:]:
        if m := re.match(r"Artículo (\d+(?: bis)?)", part):
            return f"A{m.group(1)}"
        if m := re.match(r"Disposición (adicional|transitoria|final|derogatoria) (\w+)", part):
            return f"D{m.group(1)[0].upper()}{ORDINALS.get(m.group(2), m.group(2))}"
    return None


@dataclass
class NormReport:
    norm_id: str
    boe_dates: set[str]
    our_dates: set[str]
    boe_targets: set[str]
    our_targets: set[str]
    text_checked: int = 0
    text_exact: int = 0
    text_missing: list[str] = field(default_factory=list)

    @property
    def dates_ok(self) -> bool:
        return self.boe_dates == self.our_dates

    @property
    def targets_ok(self) -> bool:
        return self.boe_targets == self.our_targets


def verify(conn: sqlite3.Connection, boe_dir: Path) -> list[NormReport]:
    reports = []
    for norm_id, boe_id in BOE_IDS.items():
        if not conn.execute("SELECT 1 FROM norm WHERE norm_id = ?", (norm_id,)).fetchone():
            continue
        boe = load_boe(boe_dir, boe_id)
        number = conn.execute("SELECT number FROM norm WHERE norm_id = ?", (norm_id,)).fetchone()[0]
        label = f"Ley {number}"
        ops = conn.execute("SELECT * FROM operation WHERE target LIKE ? ORDER BY op_id", (f"{label}%",)).fetchall()
        dates = {o["effect_from"] for o in ops if o["effect_from"]}
        ours = {t for o in ops if o["op_type"] not in ("create", "correct") and (t := our_target(o["target"]))}
        boe_t = set().union(*(boe_targets(t) for r, t in boe.amendments if not r.lower().startswith("correcci")
                              and "corrig" not in r.lower()), set())
        rep = NormReport(norm_id, boe.versions, dates, boe_t, ours)
        for o in ops:
            if o["op_type"] in ("add", "replace") and o["new_text"]:
                probe = re.sub(r"^(art[ií]culo [\w ]+?\.\s+|\d+\.\s+|[a-zñ]\)\s*)", "", normalize(o["new_text"]))
                rep.text_checked += 1
                if probe in boe.latest_text:
                    rep.text_exact += 1
                else:
                    rep.text_missing.append(f"{o['op_id']} {o['target']}")
        reports.append(rep)
    return reports


# ---------------------------------------------------------------- texto completo, artículo por artículo y fecha por fecha

def _flat(text: str) -> str:
    """Solo letras y números en minúsculas: compara las palabras e ignora cómo se maqueta (espacios, tabuladores, comillas)."""
    t = normalize(text).replace("º", "o").replace("ª", "a").replace("°", "o")
    t = "".join(c for c in unicodedata.normalize("NFKD", t) if not unicodedata.combining(c))   # el BOE normaliza tildes («período»)
    return re.sub(r"[\W_]+", "", t)


RE_REPEALED_LINE = re.compile(r"^(?:\d+\.|[a-zñ]\)|[a-zñ]\.|\w+\.)?\s*\(?derogad[oa]s?\)?\.?$", re.I)


def boe_text(version_xml: str) -> str:
    """Texto legal de una versión del BOE. Se quitan las notas del propio BOE («Se modifica por…», «Téngase en cuenta…»)
    y las líneas que solo dicen «Derogado»: el BOE las conserva como marca y el BOCM no."""
    keep = []
    for cls, body in re.findall(r'<p class="([^"]*)">(.*?)</p>', version_xml, re.S):
        text = html.unescape(re.sub(r"<[^>]+>", "", body)).replace("\xa0", " ").strip()
        if cls.startswith("nota_pie") or RE_REPEALED_LINE.match(text) or re.match(r"(?i)t[eé]ngase en cuenta", text):
            continue
        keep.append(text)
    return "\n".join(keep)


# Fallos del propio XML del BOCM que no se pueden arreglar sin otra fuente: se documentan, no se esconden.
SOURCE_DEFECTS = {
    ("law-4-2012", "Artículo 23"): "el XML del BOCM pierde el texto que sigue a un «<» («It<4», «4<It<20»); el BOE conserva ese texto",
}


@dataclass
class Divergence:
    norm_id: str
    unit: str
    on: str
    kind: str                 # text | missing | derogated
    detail: str


@dataclass
class TextReport:
    norm_id: str
    checked: int = 0
    exact: int = 0
    expected: int = 0         # divergencias esperadas (el BOE conserva «Artículo N. (Derogado)»)
    divergences: list[Divergence] = field(default_factory=list)


def boe_versions(boe_dir: Path, boe_id: str) -> list[tuple[str, str, str]]:
    """(título del bloque, fecha de inicio de la versión, texto) de cada artículo o disposición del BOE y cada versión suya."""
    xml = (boe_dir / f"{boe_id}.texto.xml").read_text()
    out = []
    for _, tipo, titulo, body in re.findall(r'<bloque id="([^"]+)" tipo="([^"]+)" titulo="([^"]*)">(.*?)</bloque>', xml, re.S):
        if tipo != "precepto":
            continue
        for date_, content in re.findall(r'<version [^>]*fecha_vigencia="(\d{8})"[^>]*>(.*?)</version>', body, re.S):
            out.append((" ".join(html.unescape(titulo).split()), f"{date_[:4]}-{date_[4:6]}-{date_[6:]}", boe_text(content)))
    return out


def first_difference(ours: str, theirs: str, width: int = 50) -> str:
    n = next((i for i, (a, b) in enumerate(zip(ours, theirs)) if a != b), min(len(ours), len(theirs)))
    return f"en la letra {n}: nosotros «…{ours[max(0, n - 20):n + width]}» / BOE «…{theirs[max(0, n - 20):n + width]}»"


def _articles_under_review(conn: sqlite3.Connection, norm_id: str, skipped: set[str]) -> set[str]:
    """Artículos o disposiciones de la norma con alguna operación en revisión o saltada al aplicar."""
    number = conn.execute("SELECT number FROM norm WHERE norm_id = ?", (norm_id,)).fetchone()[0]
    out = set()
    for o in conn.execute("SELECT op_id, target, status FROM operation WHERE target LIKE ? AND op_type != 'create'",
                          (f"% {number} ›%",)):
        if o["status"] == "pending_review" or o["op_id"] in skipped:
            out.add(" ".join(o["target"].split(" › ")[1].split()))
    return out


def verify_text(conn: sqlite3.Connection, boe_dir: Path, skipped: set[str] = frozenset()) -> list[TextReport]:
    """Compara, para cada artículo o disposición del BOE y cada una de sus versiones, el texto completo con el nuestro.

    `skipped`: operaciones que el aplicador no pudo aplicar. Una divergencia en un artículo con operaciones en revisión
    o saltadas es una divergencia conocida (`known`): ya está en la cola de revisión. Las demás son fallos.
    """
    from .apply import text_at          # aquí para no crear una dependencia circular al importar
    reports = []
    for norm_id, boe_id in BOE_IDS.items():
        if not conn.execute("SELECT 1 FROM norm WHERE norm_id = ?", (norm_id,)).fetchone():
            continue
        rep = TextReport(norm_id)
        review = _articles_under_review(conn, norm_id, set(skipped))
        for titulo, on, content in boe_versions(boe_dir, boe_id):
            theirs = _flat(content)
            ours = text_at(conn, norm_id, titulo, on)
            rep.checked += 1
            if ours is None:
                if "\n" not in content.strip():            # el BOE solo conserva el título: «Artículo 22. … (Derogado)»
                    rep.expected += 1
                else:
                    rep.divergences.append(Divergence(norm_id, titulo, on, "missing", "el BOE tiene texto y nosotros no"))
                continue
            mine = _flat(ours.text)
            if mine == theirs:
                rep.exact += 1
            else:
                if (norm_id, titulo) in SOURCE_DEFECTS:
                    kind, why = "source_defect", SOURCE_DEFECTS[(norm_id, titulo)]
                else:
                    kind, why = ("known" if titulo in review else "text"), first_difference(mine, theirs)
                rep.divergences.append(Divergence(norm_id, titulo, on, kind, why))
        reports.append(rep)
    return reports
