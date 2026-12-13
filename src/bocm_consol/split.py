"""Troceador: convierte el texto plano de una norma base en un árbol de unidades.

Entrada: el campo `texto` de un XML del BOCM (texto plano, sin etiquetas de artículo).
Salida: una lista de `Node` en orden de documento, cada uno con su padre y su posición.

Solo trocea normas BASE (las que tienen una operación `create`). Un acto modificador no se trocea:
se leen sus instrucciones (paso siguiente). Reglas, no IA: cada tipo de unidad se reconoce por la
forma de la línea («Artículo 3», «1.  …», «a)\\t…», «DISPOSICIÓN FINAL TERCERA»).
"""
import re
from dataclasses import dataclass, field

from .enums import UnitType

ORD = r"(?:bis|ter|quáter|quater|quinquies|sexies|septies|octies|nonies|decies)"

_UNITS = {"un": 1, "uno": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8,
          "nueve": 9, "diez": 10, "once": 11, "doce": 12, "trece": 13, "catorce": 14, "quince": 15,
          "dieciséis": 16, "diecisiete": 17, "dieciocho": 18, "diecinueve": 19, "veinte": 20, "veintiuno": 21,
          "veintiún": 21, "veintidós": 22, "veintitrés": 23, "veinticuatro": 24, "veinticinco": 25,
          "veintiséis": 26, "veintisiete": 27, "veintiocho": 28, "veintinueve": 29}
_TENS = {"treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60, "setenta": 70, "ochenta": 80, "noventa": 90}
_WORD = "|".join(sorted([*_UNITS, *_TENS], key=len, reverse=True))
# «Uno», «Dos», «Treinta y ocho»: así numera sus apartados el BOCM en los actos modificadores.
CARDINAL = rf"(?:(?:{'|'.join(_TENS)})(?:\s+y\s+(?:{'|'.join(_UNITS)}))?|{'|'.join(sorted(_UNITS, key=len, reverse=True))})"


def word_to_int(word: str) -> int | None:
    """«treinta y ocho» → 38; None si no es un cardinal conocido."""
    w = " ".join(word.lower().split())
    if w in _UNITS:
        return _UNITS[w]
    base, _, unit = w.partition(" y ")
    if base in _TENS and (not unit or unit in _UNITS):
        return _TENS[base] + (_UNITS[unit] if unit else 0)
    return None
RE_TITLE = re.compile(r"^(?:T[ÍI]TULO)\s+(PRELIMINAR|[IVXLC]+|ÚNICO)\b\.?\s*(.*)$", re.I)
RE_CHAPTER = re.compile(r"^CAP[ÍI]TULO\s+([IVXLC]+|ÚNICO)\b\.?\s*(.*)$", re.I)
RE_SECTION = re.compile(r"^SECCI[ÓO]N\s+(\d+|[IVXLC]+|PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|ÚNICA)\b[.ªa]*\s*(.*)$", re.I)
# «Artículo 3», «Artículo 2 bis», «Artículo único», «Artículo uno.» (las leyes ómnibus numeran con palabras).
# Lo que sigue en la línea debe ser un título (mayúscula) o nada: «Artículo 4 de la presente ley…» es prosa.
RE_ARTICLE = re.compile(rf"^Art[ií]culo\s+(\d+(?:\s+{ORD})?|[a-záéíóú]+(?:\s+y\s+[a-záéíóú]+)?)\s*(?:\.\s*|\s+|$)(?![a-záéíóú])(.*)$")
RE_PROVISION = re.compile(r"^DISPOSICI[ÓO]N\s+(ADICIONAL|TRANSITORIA|DEROGATORIA|FINAL)\s*(.*)$", re.I)
RE_ANNEX = re.compile(r"^ANEXO(?:\s+([IVXLC]+|ÚNICO))?\s*\.?$", re.I)
RE_PARAGRAPH = re.compile(rf"^(\d+|{CARDINAL})(\s+{ORD})?\s*\.\s+(\S.*)$", re.I)
RE_LETTER = re.compile(r"^([a-zñ])\)\s*(.*)$")
RE_SIGNATURE = re.compile(r"^Por tanto, ordeno\b")
RE_FOOTER = re.compile(r"^\(\d{2}/[\d.]+/\d{2}\)$")

PROVISION = {
    "ADICIONAL": UnitType.ADDITIONAL_PROVISION,
    "TRANSITORIA": UnitType.TRANSITIONAL_PROVISION,
    "DEROGATORIA": UnitType.REPEALING_PROVISION,
    "FINAL": UnitType.FINAL_PROVISION,
}
HEADING_LEVEL = {UnitType.TITLE: 1, UnitType.CHAPTER: 2, UnitType.SECTION: 3}


@dataclass
class Node:
    idx: int                      # número de orden en el documento (0, 1, 2…)
    unit_type: UnitType
    designation: str              # «Artículo 2», «1», «a», «Disposición final tercera»…
    parent: int | None            # idx del padre; None = cuelga de la norma
    position: int                 # orden dentro del padre (1, 2, 3…)
    heading: str = ""             # título del artículo/capítulo («Ámbito de aplicación»)
    lines: list[str] = field(default_factory=list)   # texto propio, sin el de los hijos

    @property
    def content(self) -> str:
        """Texto propio de la unidad (título + texto), sin el de sus hijos."""
        body = "\n".join(self.lines).strip()
        return "\n".join(p for p in (self.heading, body) if p)


@dataclass
class SplitResult:
    nodes: list[Node]
    warnings: list[str]


def _clean(raw: str) -> list[str]:
    """Líneas sin sangría, sin la firma de promulgación ni el pie «(03/21.105/12)»."""
    out, skipping = [], False
    for ln in raw.splitlines():
        s = ln.replace("\xa0", " ").replace("­", "").strip()   # espacio duro y guion blando
        if RE_SIGNATURE.match(s):
            skipping = True
        if skipping and RE_ANNEX.match(s):
            skipping = False
        if skipping or not s or RE_FOOTER.match(s):
            continue
        out.append(s)
    return out


RE_PREAMBLE = re.compile(r"^(PRE[ÁA]MBULO|EXPOSICI[ÓO]N DE MOTIVOS)\.?$", re.I)


def _body_start(lines: list[str]) -> int:
    """Primera línea de la parte dispositiva: un título, capítulo, artículo o disposición.

    Si hay preámbulo se busca después de él: algunas leyes traen al principio un índice con las mismas
    líneas «Artículo 12. …» que el cuerpo, y se contarían dos veces.
    """
    first = max((i + 1 for i, s in enumerate(lines) if RE_PREAMBLE.match(s)), default=0)   # el último: antes puede haber un índice
    for i in range(first, len(lines)):
        s = lines[i]
        if RE_ARTICLE.match(s) or RE_CHAPTER.match(s) or RE_TITLE.match(s) or RE_PROVISION.match(s):
            return i
    raise ValueError("no se encuentra ningún artículo: ¿es una norma base?")


OPEN_QUOTES, CLOSE_QUOTES = "“«", "”»"
# Encabezado de disposición en MAYÚSCULAS y sin comilla inicial: el BOCM nunca lo pone dentro de una cita.
RE_UPPER_PROVISION = re.compile(r"^DISPOSICI[ÓO]N (ADICIONAL|TRANSITORIA|DEROGATORIA|FINAL)\b")


def advance_quotes(line: str, depth: int) -> int:
    """Profundidad de comillas (“ ” o « ») tras leer una línea.

    El BOCM abre con « “ » cada párrafo de una cita larga y solo cierra el último: una « “ » al principio de
    línea, dentro de una cita ya abierta, es una continuación y no una cita anidada.
    """
    if depth and RE_UPPER_PROVISION.match(line):
        depth = 0      # válvula: una comilla sin cerrar en el texto no debe tragarse el resto del acto
    at_start = True
    for ch in line:
        if ch in OPEN_QUOTES:
            if not (depth > 0 and at_start):
                depth += 1
        elif ch in CLOSE_QUOTES:
            depth = max(0, depth - 1)
        if not ch.isspace():
            at_start = False
    return depth


def split_norm(text: str) -> SplitResult:
    lines = _clean(text)
    start = _body_start(lines)
    nodes: list[Node] = []
    warnings: list[str] = []
    counters: dict[int | None, int] = {}
    last_num: dict[int, int] = {}            # último número de apartado visto en cada artículo/disposición
    heading_stack: list[Node] = []          # título > capítulo > sección abiertos
    article: Node | None = None             # artículo o disposición abierta
    paragraph: Node | None = None
    letter: Node | None = None
    current: Node | None = None             # unidad que recibe las líneas de texto
    in_annex = False
    quote_depth = 0
    expect_heading_name = False             # la línea siguiente a «Artículo 3» es su título

    def add(unit_type, designation, parent, heading="") -> Node:
        counters[parent.idx if parent else None] = counters.get(parent.idx if parent else None, 0) + 1
        n = Node(len(nodes), unit_type, designation, parent.idx if parent else None,
                 counters[parent.idx if parent else None], heading)
        nodes.append(n)
        return n

    for s in lines[start:]:
        if quote_depth and RE_UPPER_PROVISION.match(s):
            quote_depth = 0                 # válvula (ver advance_quotes): decide también si esta línea es un encabezado
        at_top = quote_depth == 0 and not in_annex
        quote_depth = advance_quotes(s, quote_depth)

        if at_top:
            if m := RE_ARTICLE.match(s):
                num = " ".join(m.group(1).split()).lower()
                parent = heading_stack[-1] if heading_stack else None
                article = add(UnitType.ARTICLE, f"Artículo {num}", parent, m.group(2).strip().rstrip("."))
                paragraph = letter = None
                current = article
                expect_heading_name = not article.heading
                continue
            if (m := RE_CHAPTER.match(s)) or (m := RE_TITLE.match(s)) or (m := RE_SECTION.match(s)):
                kind = (UnitType.CHAPTER if RE_CHAPTER.match(s) else
                        UnitType.TITLE if RE_TITLE.match(s) else UnitType.SECTION)
                word = {"chapter": "Capítulo", "title": "Título", "section": "Sección"}[kind.value]
                level = HEADING_LEVEL[kind]
                while heading_stack and HEADING_LEVEL[heading_stack[-1].unit_type] >= level:
                    heading_stack.pop()
                parent = heading_stack[-1] if heading_stack else None
                node = add(kind, f"{word} {m.group(1).upper() if len(m.group(1)) < 6 else m.group(1).capitalize()}",
                           parent, m.group(2).strip())
                heading_stack.append(node)
                article = paragraph = letter = None
                current = node
                expect_heading_name = not node.heading
                continue
            if m := RE_PROVISION.match(s):
                kind = PROVISION[m.group(1).upper()]
                ordinal, _, inline_title = m.group(2).strip().partition(".")     # «Décima. Entrada en vigor.» o «PRIMERA»
                heading_stack.clear()
                article = add(kind, f"Disposición {m.group(1).lower()} {ordinal.strip().lower()}".strip(), None,
                              inline_title.strip().rstrip("."))
                paragraph = letter = None
                current = article
                expect_heading_name = not article.heading
                continue
            if RE_ANNEX.match(s):
                m = RE_ANNEX.match(s)
                heading_stack.clear()
                article = add(UnitType.ANNEX, "Anexo" + (f" {m.group(1).upper()}" if m.group(1) else ""), None)
                paragraph = letter = None
                current = article
                in_annex = True
                expect_heading_name = True
                continue
            if expect_heading_name and current is not None:
                current.heading = s
                expect_heading_name = False
                continue
            if article is not None and article.unit_type != UnitType.ANNEX:
                if m := RE_PARAGRAPH.match(s):
                    num = int(m.group(1)) if m.group(1).isdigit() else word_to_int(m.group(1))
                    suffix = (m.group(2) or "").strip().lower()
                    last = last_num.get(article.idx, 0)
                    # secuencial: 1, 2, 3… (un «bis» repite el número); así «3.  Esto…» dentro del texto no cuenta
                    if num is not None and ((not suffix and num == last + 1) or (suffix and num == last)):
                        label = m.group(1) if m.group(1).isdigit() else m.group(1).capitalize()
                        paragraph = add(UnitType.PARAGRAPH, f"{label} {suffix}".strip(), article)
                        paragraph.lines.append(m.group(3))
                        last_num[article.idx] = num
                        letter = None
                        current = paragraph
                        continue
                if m := RE_LETTER.match(s):
                    owner = paragraph or article
                    last_letter = counters.get(owner.idx, 0)
                    if m.group(1) == chr(ord("a") + last_letter):
                        letter = add(UnitType.LETTER, m.group(1), owner)
                        letter.lines.append(m.group(2))
                        current = letter
                        continue
        elif in_annex and quote_depth == 0 and (RE_PROVISION.match(s) or RE_ARTICLE.match(s)):
            warnings.append(f"línea dentro de un anexo que parece una unidad: {s[:60]!r}")
        if expect_heading_name and current is not None:
            current.heading = s
            expect_heading_name = False
            continue
        if current is not None:
            current.lines.append(s)
    if quote_depth:
        warnings.append(f"comillas sin cerrar al final del texto (profundidad {quote_depth})")
    return SplitResult(nodes, warnings)


def subtree_text(nodes: list[Node], idx: int) -> str:
    """Texto de una unidad y de todo lo que cuelga de ella, en orden de documento."""
    out, todo = [], {idx}
    for n in nodes[idx:]:
        if n.idx == idx or n.parent in todo:
            todo.add(n.idx)
            out.append(n.content)
    return "\n".join(out)


def split_fragment(text: str) -> list[Node]:
    """Trocea una cita (un artículo entero, o solo apartados o letras) en unidades. Más tolerante que `split_norm`.

    Una cita puede empezar en cualquier apartado («3.  Quienes ejerzan…») o letra, así que aquí no se exige
    empezar en 1 ni en «a»; sí se exige que cada número o letra siguiente sea mayor que el anterior.
    La unidad 0 es la raíz: el artículo si la cita empieza por «Artículo N.  Título», o una raíz anónima.
    """
    lines = [ln.replace("\xa0", " ").replace("­", "").strip() for ln in text.splitlines()]
    lines = [ln for ln in lines if ln]
    root = Node(0, UnitType.ARTICLE, "", None, 1)
    nodes = [root]
    if lines and (m := RE_ARTICLE.match(lines[0])):
        root.designation, root.heading = f"Artículo {' '.join(m.group(1).split()).lower()}", m.group(2).strip().rstrip(".")
        lines = lines[1:]
    paragraph: Node | None = None
    cur = root
    last_par, last_letter = 0, {}
    for ln in lines:
        if m := RE_PARAGRAPH.match(ln):
            num = int(m.group(1)) if m.group(1).isdigit() else word_to_int(m.group(1))
            suffix = (m.group(2) or "").strip().lower()
            if num is not None and ((not suffix and num > last_par) or (suffix and num == last_par)):
                label = m.group(1) if m.group(1).isdigit() else m.group(1).capitalize()
                paragraph = Node(len(nodes), UnitType.PARAGRAPH, f"{label} {suffix}".strip(), 0, len(nodes))
                paragraph.lines.append(m.group(3))
                nodes.append(paragraph)
                last_par, cur = num, paragraph
                continue
        if m := RE_LETTER.match(ln):
            owner = paragraph or root
            prev = last_letter.get(owner.idx)
            if prev is None or ord(m.group(1)) > ord(prev):
                letter = Node(len(nodes), UnitType.LETTER, m.group(1), owner.idx, len(nodes))
                letter.lines.append(m.group(2))
                nodes.append(letter)
                last_letter[owner.idx] = m.group(1)
                cur = letter
                continue
        cur.lines.append(ln)
    return nodes


def render_unit(nodes: list[Node], idx: int) -> str:
    """Texto de una unidad y de lo que cuelga de ella, con sus etiquetas («2.  …», «a)\\t…»), como se escribiría."""
    n = nodes[idx]
    own = [ln for ln in n.lines]
    if n.unit_type == UnitType.PARAGRAPH and own:
        own[0] = f"{n.designation}.  {own[0]}"
    elif n.unit_type == UnitType.LETTER and own:
        own[0] = f"{n.designation})\t{own[0]}"
    elif n.unit_type == UnitType.ARTICLE and n.designation:
        own.insert(0, f"{n.designation}.  {n.heading}".rstrip())
    parts = ["\n".join(own)] + [render_unit(nodes, k.idx) for k in nodes if k.parent == idx]
    return "\n".join(p for p in parts if p)
