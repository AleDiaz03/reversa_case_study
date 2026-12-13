"""Extractor: lee un acto modificador (o una corrección) y guarda en `operation` lo que entiende.

Por reglas, sin IA. Una instrucción es una frase del acto («Se modifica el apartado 1 del artículo 5, que queda
redactado de la siguiente manera:») seguida, casi siempre, de un texto entre « » con la redacción nueva.

Principios:
  * Solo se guardan las instrucciones cuyo destino es una norma que tenemos en `norm`; las demás se cuentan
    como «fuera de alcance».
  * Lo que las reglas no entienden queda en el informe; lo que entienden pero tiene una duda (el destino no
    existe en el texto base, hay una excepción en la entrada en vigor…) se guarda como `pending_review` con una
    nota. Nunca se adivina.
"""
import re
import sqlite3
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

from .effect import effect_for
from .enums import EffectType, Method, OpType, Status, UnitType
from .refs import NORM_REF, Target, parse_targets, path_label
from .split import CLOSE_QUOTES, OPEN_QUOTES, Node, render_unit, split_fragment, split_norm, word_to_int
from .xmlio import parse_publicacion

VERB = re.compile(r"\b(?:se\s+(?:modifica|modifican|adiciona|adicionan|a[ñn]ade|a[ñn]aden|incorpora|incorporan|introduce|"
                  r"introducen|inserta|insertan|crea|suprime|suprimen|deroga|derogan|sustituye|da\s+nueva\s+redacci[oó]n|"
                  r"dan\s+nueva\s+redacci[oó]n|renumera)|qued(?:a|an|ando)\s+(?:redactad|modificad|derogad|suprimid)|"
                  r"qued(?:a|an)\s+sin\s+contenido)", re.I)
GENERIC_REPEAL = re.compile(r"cuantas\s+disposiciones.*se\s+opongan", re.I)
LEAD_IN = re.compile(r"(?:qued(?:a|an)\s+modificad[ao]s?\s+como\s+sigue|en\s+los\s+siguientes\s+t[eé]rminos|:\s*$)", re.I)
SAME_LAW = re.compile(r"\b(?:de\s+)?la\s+misma\s+ley\b", re.I)
STRUCTURE = {UnitType.TITLE, UnitType.CHAPTER, UnitType.SECTION, UnitType.ANNEX}
TOP_LEVEL = {UnitType.ARTICLE, UnitType.ADDITIONAL_PROVISION, UnitType.TRANSITIONAL_PROVISION,
             UnitType.REPEALING_PROVISION, UnitType.FINAL_PROVISION}


@dataclass
class Report:
    pub_id: str
    status: str                                   # extracted | exists | error
    operations: list[str] = field(default_factory=list)
    out_of_scope: int = 0
    generic_repeals: int = 0
    unrecognized: list[str] = field(default_factory=list)
    detail: str = ""

    @property
    def to_review(self) -> list[str]:
        return [o for o in self.operations if "pending_review" in o]


# ---------------------------------------------------------------- citas

def segments(text: str) -> list[tuple[str, str]]:
    """Separa un texto en ('text', párrafo) y ('quote', contenido entre comillas) en orden.

    Una comilla de apertura al principio de línea dentro de una cita es la continuación de la misma cita.
    """
    out, buf, quote, depth, at_start = [], [], [], 0, True

    def flush() -> None:
        out.extend(("text", p.strip()) for p in "".join(buf).split("\n") if p.strip(" .,;"))

    for ch in text:
        if ch in OPEN_QUOTES and not (depth > 0 and at_start):
            depth += 1
            if depth == 1:
                flush()
                buf, quote, at_start = [], [], False
                continue
        elif ch in OPEN_QUOTES:
            continue                                   # continuación de párrafo: no se guarda
        elif ch in CLOSE_QUOTES and depth:
            depth -= 1
            if depth == 0:
                out.append(("quote", "".join(quote).strip()))
                at_start = False
                continue
        (quote if depth else buf).append(ch)
        at_start = ch == "\n" or (at_start and ch.isspace())
    if depth:                                          # comilla sin cerrar: se conserva lo leído
        out.append(("quote", "".join(quote).strip()))
    flush()
    return out


def _same(a: str, b: str) -> bool:
    """Compara designaciones: «2» == «Dos», «c» == «C»."""
    na = int(a) if a.isdigit() else word_to_int(a)
    nb = int(b) if b.isdigit() else word_to_int(b)
    return na == nb if na is not None and nb is not None else a.strip().lower() == b.strip().lower()


def pick_from_fragment(fragment: str, path: list[tuple[str, str]]) -> str | None:
    """Texto de la unidad `path` (sin el artículo) dentro de una cita. None si no se encuentra."""
    nodes = split_fragment(fragment)
    cur = nodes[0]
    for kind, des in path[1:]:                         # path[0] es el artículo: la raíz de la cita
        want = UnitType.PARAGRAPH if kind == "paragraph" else UnitType.LETTER
        hit = [n for n in nodes if n.unit_type == want and _same(n.designation, des)
               and (n.parent == cur.idx or (kind == "letter" and cur.unit_type == UnitType.ARTICLE))]
        if len(hit) != 1:
            return None
        cur = hit[0]
    return render_unit(nodes, cur.idx) if cur.idx else None


def has_structure(fragment: str) -> bool:
    """¿Trae la cita apartados o letras numerados? Si no, es el texto de una sola unidad."""
    return len(split_fragment(fragment)) > 1


# ---------------------------------------------------------------- base de datos

def _canon(des: str) -> str:
    """«2», «Dos» y «dos» son la misma designación; «Artículo 2 bis» y «c» se comparan en minúsculas."""
    d = des.strip().lower()
    if d.isdigit():
        return str(int(d))
    n = word_to_int(d)
    return str(n) if n is not None else d


_TYPES = {"article": ("article",), "paragraph": ("paragraph",), "letter": ("letter",), "chapter": ("chapter",),
          "title": ("title",), "section": ("section",),
          "provision": ("additional_provision", "transitional_provision", "repealing_provision", "final_provision")}


def find_unit(conn: sqlite3.Connection, norm_id: str, path: list[tuple[str, str]]) -> str | None:
    """unit_id de la unidad `path` en el texto base, o None si no existe o es ambigua.

    Cada elemento se busca entre los descendientes del anterior (o en toda la norma para el primero): así
    «artículo 1 b» encuentra la letra b aunque cuelgue del único apartado del artículo 1.
    """
    parent: str | None = None
    for kind, des in path:
        types = _TYPES.get(kind)
        if types is None:                                  # «punto»: el BOCM no los numera
            return None
        marks = ",".join("?" * len(types))
        if parent is None:
            rows = conn.execute(f"SELECT u.unit_id, v.designation FROM unit u JOIN unit_version v USING (unit_id) "
                                f"WHERE u.norm_id = ? AND u.unit_type IN ({marks})", (norm_id, *types)).fetchall()
        else:
            rows = conn.execute(
                "WITH RECURSIVE sub(unit_id) AS (SELECT unit_id FROM unit WHERE parent_id = ? UNION ALL "
                "SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) "
                f"SELECT u.unit_id, v.designation FROM sub JOIN unit u USING (unit_id) JOIN unit_version v USING (unit_id) "
                f"WHERE u.unit_type IN ({marks})", (parent, *types)).fetchall()
        hit = [r["unit_id"] for r in rows if _canon(r["designation"]) == _canon(des)]
        if len(hit) != 1:
            return None
        parent = hit[0]
    return parent


def _context_ref(nodes: list[Node], node: Node) -> re.Match | None:
    """Norma de la que habla una instrucción que no la cita: la del título del artículo o de su primera frase."""
    cur: Node | None = node
    while cur is not None:
        if m := NORM_REF.search(cur.heading) or NORM_REF.search(cur.content.split("\n", 2)[0] if cur.content else ""):
            return m
        cur = nodes[cur.parent] if cur.parent is not None else None
    return None


def _top(nodes: list[Node], node: Node) -> Node:
    while node.parent is not None and node.unit_type not in TOP_LEVEL:
        node = nodes[node.parent]
    return node


# ---------------------------------------------------------------- extracción

def extract(conn: sqlite3.Connection, pub_id: str) -> Report:
    row = conn.execute("SELECT p.date_published, p.category, p.title, i.file_path FROM publication p "
                       "JOIN ingested_publication i USING (pub_id) WHERE p.pub_id = ?", (pub_id,)).fetchone()
    if row is None:
        return Report(pub_id, "error", detail="la publicación no está clasificada (ejecuta bocm classify)")
    if conn.execute("SELECT 1 FROM operation WHERE source_pub_id = ? AND op_type != 'create'", (pub_id,)).fetchone():
        return Report(pub_id, "exists")
    pub = parse_publicacion(Path(row["file_path"]).read_bytes())
    if row["category"] == "correction":
        return _extract_correction(conn, pub_id, row["title"], pub.texto)
    published = date.fromisoformat(row["date_published"])
    res = split_norm(pub.texto)
    rep = Report(pub_id, "extracted", detail="; ".join(res.warnings))
    seq = [0]
    sticky: list[re.Match | None] = [None]            # última norma citada en un título: contexto de lo que va después
    inherited = [0]
    planned: set[tuple[str, str]] = set()               # (norma, destino) que este acto crea: sirven de contenedor a otros

    def emit(norm_id: str, label: str, tgt: Target, instruction: str, new_text: str | None,
             eff, exception: bool, notes: list[str]) -> None:
        if exception:
            notes.append("la entrada en vigor tiene una excepción que cita este artículo: revisar la fecha")
        existing = find_unit(conn, norm_id, tgt.path) if tgt.path else True
        parent = find_unit(conn, norm_id, tgt.path[:-1]) if len(tgt.path) > 1 else True
        key = (norm_id, path_label(tgt.path))
        if tgt.op == OpType.ADD:
            if existing and tgt.path:
                notes.append("el destino ya existe en el texto base")
            elif not parent and (norm_id, path_label(tgt.path[:-1])) not in planned:
                notes.append("el contenedor no existe en el texto base")
            planned.add(key)
        elif not existing and not any(n == norm_id and path_label(tgt.path).startswith(p) for n, p in planned):
            notes.append("el destino no existe en el texto base (los apartados «puntos» no llevan número en el BOCM)"
                         if any(k == "point" for k, _ in tgt.path) else "el destino no existe en el texto base")
        if tgt.op in (OpType.ADD, OpType.REPLACE) and not new_text:
            notes.append("no se ha encontrado el texto nuevo")
        eff_from = None if (exception or eff.type == EffectType.UNKNOWN) else eff.date.isoformat()
        eff_type = EffectType.UNKNOWN if exception else eff.type
        status = Status.PENDING_REVIEW if notes or eff_type == EffectType.UNKNOWN else Status.APPLIED
        seq[0] += 1
        target = " › ".join(p for p in (label, path_label(tgt.path)) if p)
        with conn:
            conn.execute(
                "INSERT INTO operation (op_id, source_pub_id, instruction, op_type, target, new_text, effect_from, "
                "effect_type, effect_ref, method, status, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (f"op-{pub_id}-{seq[0]:03d}", pub_id, instruction, tgt.op.value, target, new_text, eff_from,
                 eff_type.value, eff.ref, Method.RULE.value, status.value, "; ".join(notes) or None))
        rep.operations.append(f"{target}  [{tgt.op.value}, {status.value}, desde {eff_from or '?'}]")

    def handle(node: Node, sentence: str, following: list[tuple[str, str]], body: list[str]) -> None:
        ref = NORM_REF.search(sentence) or _context_ref(res.nodes, node)
        if SAME_LAW.search(sentence) and not NORM_REF.search(sentence):
            ref = _context_ref(res.nodes, node) or sticky[0] or ref
        if ref is None and sticky[0] is not None and parse_targets(sentence):
            # una cita partida por comillas sueltas deja instrucciones colgando de un «artículo» que no es del acto:
            # se hereda la última norma citada en un título (y se anota en el informe)
            ref = sticky[0]
            inherited[0] += 1
        tag = f"{node.designation}: {sentence[:110]}"
        if GENERIC_REPEAL.search(sentence):
            rep.generic_repeals += 1
            return
        targets = parse_targets(sentence)
        if not ref:
            if targets:
                rep.unrecognized.append(f"{tag} (ni la frase ni el título del artículo citan una norma con número)")
            return                                  # sin norma ni destino no es una instrucción de cambio («Se crea el Observatorio…»)
        if not targets and LEAD_IN.search(sentence):
            return                                  # frase de introducción: «La Ley X queda modificada como sigue:»
        norm = conn.execute("SELECT norm_id FROM norm WHERE number = ?", (ref.group(2),)).fetchone()
        if not norm:
            rep.out_of_scope += 1
            return
        if not targets or not all(t.complete for t in targets):
            rep.unrecognized.append(f"{tag} (no se entiende el destino dentro de la norma)")
            return
        label = f"{ref.group(1).capitalize()} {ref.group(2)}"
        quote = next((t for k, t in following if k == "quote"), None)
        title = next((t for k, t in following if k == "text"), None)      # «Formación especializada.» entre la frase y la cita
        fragment = quote if quote is not None else ("\n".join(body) if body else None)
        top = _top(res.nodes, node)
        eff, exception = effect_for(res.nodes, published, top)
        for tgt in targets:
            new_text, notes = None, []
            if tgt.op in (OpType.ADD, OpType.REPLACE) and fragment:
                if len(tgt.path) == 1:                  # artículo o disposición entera
                    head = title if (title and quote and not re.match(r"Art[ií]culo\s", quote)
                                     and tgt.path[0][0] == "article") else None
                    new_text = f"{tgt.path[0][1]}.  {head}\n{fragment}" if head else fragment
                else:
                    new_text = pick_from_fragment(fragment, tgt.path)
                    if new_text is None and len(targets) == 1 and not has_structure(fragment):
                        new_text = fragment                 # la cita es el texto de esa única unidad
                    if new_text is None:
                        new_text = fragment
                        notes.append("no se ha podido aislar el texto de este destino dentro de la cita")
            emit(norm["norm_id"], label, tgt, sentence, new_text, eff, exception, notes)

    for node in res.nodes:
        if node.unit_type in STRUCTURE:
            continue
        if node.unit_type in TOP_LEVEL and (m := NORM_REF.search(node.heading)):
            sticky[0] = m
        parent = res.nodes[node.parent] if node.parent is not None else None
        if node.unit_type in (UnitType.LETTER, UnitType.PARAGRAPH) and parent and re.search(
                r"(?:queda(?:n)?\s+derogad|se\s+deroga)", parent.content.split("\n")[0], re.I) and parent.content.rstrip().endswith(":"):
            handle(_top(res.nodes, node), f"Se deroga {node.content[:1].lower()}{node.content[1:]}", [], [])
            continue
        segs = segments(node.content)
        skip_until = -1
        for i, (kind, para) in enumerate(segs):
            if i <= skip_until or kind != "text" or not VERB.search(para):
                continue
            j = i + 1
            while j < len(segs) and (segs[j][0] == "quote" or not VERB.search(segs[j][1])):
                if segs[j][0] == "quote":
                    j += 1
                    break
                j += 1
            following = segs[i + 1:j]
            has_quote = any(k == "quote" for k, _ in following)
            body = [] if has_quote or not para.rstrip().endswith(":") else [t for k, t in segs[i + 1:] if k == "text"]
            handle(node, para, following, body)
            skip_until = len(segs) if body else j - 1
    if inherited[0]:
        rep.detail = f"{rep.detail}; {inherited[0]} instrucciones sin norma propia heredaron la del título anterior".strip("; ")
    return rep


# ---------------------------------------------------------------- correcciones

RE_CORR_ARTICLE = re.compile(r"^Art[ií]culo\s+(\d+)(?:\.(\d+))?\s*$")
RE_DICE = re.compile(r"^Donde dice", re.I)


def _extract_correction(conn: sqlite3.Connection, pub_id: str, title: str, text: str) -> Report:
    """«Donde dice / Debe decir»: una operación `correct` por cada pareja, con efecto retroactivo."""
    rep = Report(pub_id, "extracted")
    ref = NORM_REF.search(title)
    norm = ref and conn.execute("SELECT norm_id, base_pub_id FROM norm WHERE number = ?", (ref.group(2),)).fetchone()
    if not norm:
        rep.out_of_scope += 1
        return rep
    meta = len(re.findall(r"correcci[oó]n de errores", title, re.I)) > 1      # corrige otra corrección
    base = conn.execute("SELECT effect_from FROM operation WHERE source_pub_id = ? AND op_type = 'create'",
                        (norm["base_pub_id"],)).fetchone()
    label = f"{ref.group(1).capitalize()} {ref.group(2)}"
    art: tuple[str, str | None] | None = None
    context: list[str] = []
    in_pairs, seq = False, 0
    for raw in text.splitlines():
        line = raw.strip()
        if m := RE_CORR_ARTICLE.match(line):
            art, context, in_pairs = (m.group(1), m.group(2)), [], False
            continue
        if art is None or not line or line.startswith("(03/"):
            continue
        if RE_DICE.match(line):
            in_pairs = True
            continue
        cells = [c for c in re.split(r"\s*\t\s*|\s{2,}", line) if c]
        if in_pairs and len(cells) == 2:
            dice, debe = (c.strip() for c in cells)
            kind = "letter" if re.fullmatch(r"[a-zñ]\)", dice) else "paragraph"
            path = [("article", f"Artículo {art[0]}")]
            ctx = " ".join(context)
            if art[1]:
                path.append(("paragraph", art[1]))
            elif kind == "letter" and (m := re.search(r"apartado\s+(\d+)", ctx)):
                path.append(("paragraph", m.group(1)))
            path.append((kind, dice.rstrip(")")))
            tgt = Target(OpType.CORRECT, path)
            notes = []
            art_unit = find_unit(conn, norm["norm_id"], path[:1])
            same = 0
            if art_unit:
                same = conn.execute(
                    "WITH RECURSIVE sub(unit_id) AS (SELECT unit_id FROM unit WHERE parent_id = ? UNION ALL "
                    "SELECT u.unit_id FROM unit u JOIN sub ON u.parent_id = sub.unit_id) "
                    "SELECT count(*) FROM sub JOIN unit u USING (unit_id) JOIN unit_version v USING (unit_id) "
                    "WHERE u.unit_type = ? AND v.designation = ?", (art_unit, kind, dice.rstrip(")"))).fetchone()[0]
            if not art_unit:
                notes.append("el artículo no existe en el texto base")
            elif same != 1:
                notes.append(f"hay {same} unidades con la etiqueta «{dice}» en el artículo: el aplicador necesita el orden de aparición")
            if re.search(r"despu[eé]s\s+d(?:el|e\s+la)\s+(?:n[uú]mero|letra|apartado)", ctx, re.I):
                notes.append("la corrección habla de lo que va «después de» un número o letra: el BOCM repite esa numeración "
                             "y no se sabe a cuál de las dos unidades se refiere")
            if meta:
                notes.append("corrige otra corrección de errores: hay que resolver antes la corrección original")
            seq += 1
            instruction = f"{title}. Artículo {art[0]}{'.' + art[1] if art[1] else ''}: {ctx}. Donde dice «{dice}» debe decir «{debe}»".replace("..", ".")
            status = Status.PENDING_REVIEW if notes else Status.APPLIED
            conn.execute(
                "INSERT INTO operation (op_id, source_pub_id, instruction, op_type, target, new_text, effect_from, "
                "effect_type, effect_ref, method, status, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (f"op-{pub_id}-{seq:03d}", pub_id, instruction, OpType.CORRECT.value, f"{label} › {path_label(path)}",
                 debe.rstrip(")"), base["effect_from"] if base else None, EffectType.RETROACTIVE.value,
                 "corrección de errores: rige desde la entrada en vigor de la norma corregida", Method.RULE.value,
                 status.value, "; ".join(notes) or None))
            rep.operations.append(f"{label} › {path_label(path)} ← «{debe}»  [correct, {status.value}]")
        elif not in_pairs:
            context.append(line)
    conn.commit()
    return rep
