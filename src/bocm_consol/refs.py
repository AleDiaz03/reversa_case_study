"""Gramática de referencias: de una frase como «Se modifica el apartado 1 del artículo 5» saca los destinos.

Una instrucción nombra partes de una norma de lo pequeño a lo grande («la letra c) del apartado 2 del
artículo 28»). Se buscan las menciones («letra c», «apartado 2», «artículo 28»), cada una se engancha a la
siguiente mención de nivel superior (su contenedor) y los destinos son las menciones que no contienen a
ninguna otra (las «hojas»). Cada hoja toma el verbo más cercano que la precede (o, si no hay, el que la sigue):
«Se modifica el apartado 1 y se añade un apartado 5 al artículo 25» da dos destinos con verbos distintos.
"""
import re
from dataclasses import dataclass

from .enums import OpType
from .split import CARDINAL, ORD

NORM_REF = re.compile(r"\b(Ley|Decreto Legislativo|Decreto|Orden)\s+(\d+/\d{4})", re.I)

# nivel de cada tipo de unidad: 1 = el más grande (artículo, disposición); 3 = el más pequeño
LEVEL = {"title": 0.1, "chapter": 0.3, "section": 0.6, "article": 1, "provision": 1, "paragraph": 2, "point": 3, "letter": 3}

_NUM = rf"\d+(?:\s+{ORD})?"
_LIST = r"(?:\s*,\s*|\s+y\s+|\s+e\s+)"
_WORD = rf"(?!una?\b){CARDINAL}"        # «apartado Dos», pero «un apartado» / «una letra» son artículos, no números
RE_ARTICLES = re.compile(rf"\bart[ií]culos?\s+(?P<ids>{_NUM}(?:{_LIST}{_NUM})*)(?P<sfx>(?:\.\s?\d+|\s+{CARDINAL}\b|\s+[b-df-hj-np-tv-xzñ]\b)?)", re.I)
RE_PARAGRAPHS = re.compile(rf"\b(?:apartados?|p[áa]rrafos?)\s+(?P<ids>(?:{_NUM}|{_WORD})(?:{_LIST}(?:{_NUM}|{_WORD}))*)", re.I)
RE_POINTS = re.compile(rf"\bpuntos?\s+(?P<ids>\d+(?:{_LIST}\d+)*)", re.I)
RE_LETTERS = re.compile(rf"\bletras?\s+(?P<ids>[a-zñ]\)?(?:{_LIST}[a-zñ]\)?)*)", re.I)
RE_DIVISIONS = re.compile(r"\b(?P<kind>cap[íi]tulos?|t[íi]tulos?|secci[óo]n(?:es)?)\s+(?P<id>(?-i:[IVXLC]+|\d+)|[úu]nico)\b", re.I)
RE_PROVISION = re.compile(r"\bdisposici[óo]n(?:es)?\s+(?P<kind>adicional|transitoria|final|derogatoria)\s+(?P<ord>[a-záéíóúü]+)", re.I)

VERBS = [
    (OpType.REPEAL, re.compile(r"\b(?:se\s+deroga(?:n)?|qued(?:a|an)\s+derogad[oa]s?)\b", re.I)),
    (OpType.DELETE, re.compile(r"\b(?:se\s+suprim(?:e|en)|qued(?:a|an)\s+suprimid[oa]s?|qued(?:a|an)\s+sin\s+contenido)\b", re.I)),
    (OpType.ADD, re.compile(r"\bse\s+(?:a[ñn]ad(?:e|en)|adiciona(?:n)?|incorpora(?:n)?|introduce(?:n)?|inserta(?:n)?|crea(?:n)?)\b|"
                            r"^a[ñn]adir\b", re.I)),
    (OpType.REPLACE, re.compile(r"\b(?:se\s+modifica(?:n)?|qued(?:a|an|ando)\s+(?:redactad[oa]s?|modificad[oa]s?)|"
                                r"se\s+da\s+nueva\s+redacci[oó]n|se\s+sustituye(?:n)?)\b", re.I)),
]


@dataclass
class Target:
    op: OpType
    path: list[tuple[str, str]]          # [(tipo, designación)] de lo grande a lo pequeño; [] = la norma entera

    @property
    def complete(self) -> bool:
        """¿Empieza por un artículo o disposición? Si no, falta el contenedor (viene del contexto)."""
        return any(k in ("article", "provision") for k, _ in self.path)


def _ids(raw: str, pattern: str) -> list[str]:
    return [m.group(0) for m in re.finditer(pattern, raw, re.I)]


def _mentions(text: str) -> list[tuple[int, str, str]]:
    """[(posición, tipo, designación)] de todas las menciones; un sufijo («13.Dos», «1 b») añade otra, más pequeña."""
    out: list[tuple[float, str, str]] = []
    for m in RE_ARTICLES.finditer(text):
        ids = _ids(m.group("ids"), _NUM)
        sfx = (m.group("sfx") or "").strip()
        for i, n in enumerate(ids):
            out.append((m.start() + i * 1e-3, "article", f"Artículo {' '.join(n.split()).lower()}"))
        if sfx and len(ids) == 1:                                  # «13.Dos», «13.1», «13 Dos», «1 b»
            s = sfx.lstrip(". ").strip()
            kind = "paragraph" if (s.isdigit() or len(s) > 1) else "letter"
            out.append((m.start() - 0.5, kind, s.capitalize() if len(s) > 1 else s.lower()))
    for m in RE_PARAGRAPHS.finditer(text):
        for i, n in enumerate(_ids(m.group("ids"), rf"{_NUM}|{_WORD}")):
            out.append((m.start() + i * 1e-3, "paragraph", n.capitalize() if not n[0].isdigit() else n))
    for m in RE_POINTS.finditer(text):
        for i, n in enumerate(_ids(m.group("ids"), r"\d+")):
            out.append((m.start() + i * 1e-3, "point", n))
    for m in RE_LETTERS.finditer(text):
        for i, n in enumerate(_ids(m.group("ids"), r"[a-zñ]\)?")):
            out.append((m.start() + i * 1e-3, "letter", n.rstrip(")").lower()))
    for m in RE_DIVISIONS.finditer(text):
        word = m.group("kind").lower()
        kind, label = (("chapter", "Capítulo") if word.startswith("cap") else ("title", "Título") if word.startswith("t")
                       else ("section", "Sección"))
        out.append((m.start(), kind, f"{label} {m.group('id').upper()}"))
    for m in RE_PROVISION.finditer(text):
        out.append((m.start(), "provision", f"Disposición {m.group('kind').lower()} {m.group('ord').lower()}"))
    return sorted(out)


def _verbs(text: str) -> list[tuple[int, OpType]]:
    found = [(m.start(), op) for op, rx in VERBS for m in rx.finditer(text)]
    return sorted(found)


def parse_targets(sentence: str) -> list[Target]:
    """Destinos (con su operación) de una frase de instrucción, en el orden en que se mencionan."""
    text = " ".join(sentence.split())
    ments = _mentions(text)
    verbs = _verbs(text)
    if not ments or not verbs:
        return []
    container: dict[int, int | None] = {}
    for i, (_, kind, _) in enumerate(ments):
        container[i] = next((j for j in range(i + 1, len(ments)) if LEVEL[ments[j][1]] < LEVEL[kind]), None)
        if container[i] is None and LEVEL[kind] >= 1:       # «Se añade al Capítulo II … un nuevo artículo»: la división va antes
            container[i] = next((j for j in range(i - 1, -1, -1) if LEVEL[ments[j][1]] < 1), None)
    is_container = {j for j in container.values() if j is not None}
    targets = []
    for i, (pos, kind, des) in enumerate(ments):
        if i in is_container:
            continue
        path, j = [], i
        while j is not None:
            path.append((ments[j][1], ments[j][2]))
            j = container[j]
        before = [op for p, op in verbs if p <= pos]
        op = before[-1] if before else verbs[0][1]
        targets.append(Target(op, path[::-1]))
    return targets


KIND_LABEL = {"paragraph": "apartado", "letter": "letra", "point": "punto"}
DIVISIONS = ("title", "chapter", "section")


def path_label(path: list[tuple[str, str]]) -> str:
    """«Artículo 13 › apartado 2 › letra c»: la forma legible, y que `parse_path` sabe leer."""
    return " › ".join(d if k in ("article", "provision", *DIVISIONS) else f"{KIND_LABEL[k]} {d}" for k, d in path)


def parse_path(label: str) -> list[tuple[str, str]]:
    out = []
    for part in label.split(" › "):
        if part.startswith("Artículo "):
            out.append(("article", part))
        elif part.startswith(("Capítulo ", "Título ", "Sección ")):
            out.append(({"Capítulo": "chapter", "Título": "title", "Sección": "section"}[part.split()[0]], part))
        elif part.startswith("Disposición "):
            out.append(("provision", part))
        else:
            word, _, des = part.partition(" ")
            out.append(({v: k for k, v in KIND_LABEL.items()}[word], des))
    return out
