"""Fecha de entrada en vigor: lee la disposición final «Entrada en vigor» de una norma o de un acto modificador."""
import calendar
import re
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta

from .enums import EffectType, UnitType
from .split import Node, subtree_text

MONTHS = {m: i for i, m in enumerate(
    ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
     "noviembre", "diciembre"], start=1)}
NUMBERS = {"un": 1, "uno": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8,
           "nueve": 9, "diez": 10, "quince": 15, "veinte": 20, "treinta": 30, "sesenta": 60, "noventa": 90}
_NUM = r"(\d+|" + "|".join(NUMBERS) + r")"
RE_EXPLICIT = re.compile(r"(?:el\s+)?(?:d[ií]a\s+)?(\d{1,2}|uno)\s+de\s+(" + "|".join(MONTHS) + r")\s+de\s+(\d{4})", re.I)
RE_AFTER = re.compile(r"a los\s+" + _NUM + r"\s+(d[ií]as|meses)(?:\s+(?:naturales|h[aá]biles))?\s+de su publicaci[oó]n", re.I)
RE_MONTH_AFTER = re.compile(r"al mes de su publicaci[oó]n", re.I)
RE_NEXT_DAY = re.compile(r"(?:el\s+)?d[ií]a siguiente\s+(?:al\s+(?:de\s+)?|de\s+)su publicaci[oó]n", re.I)
RE_SAME_DAY = re.compile(r"(?:el\s+)?(?:mismo\s+)?d[ií]a de su publicaci[oó]n", re.I)


@dataclass
class Effect:
    date: date
    type: EffectType
    ref: str                 # frase o disposición que lo justifica


def _add_months(d: date, n: int = 1) -> date:
    y, m = divmod(d.year * 12 + d.month - 1 + n, 12)
    return date(y, m + 1, min(d.day, calendar.monthrange(y, m + 1)[1]))


def _number(word: str) -> int:
    return int(word) if word.isdigit() else NUMBERS[word.lower()]


def entry_into_force(clause: str, published: date) -> Effect:
    """Fecha a partir de la frase de entrada en vigor. Solo patrones conocidos; si no, `unknown` (nunca se inventa)."""
    c = " ".join(clause.split())
    if m := RE_MONTH_AFTER.search(c):
        return Effect(_add_months(published), EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))
    if m := RE_NEXT_DAY.search(c):
        return Effect(published + timedelta(days=1), EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))
    if m := RE_AFTER.search(c):
        n = _number(m.group(1))
        when = _add_months(published, n) if m.group(2).lower() == "meses" else published + timedelta(days=n)
        return Effect(when, EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))
    if m := RE_EXPLICIT.search(c):
        return Effect(date(int(m.group(3)), MONTHS[m.group(2).lower()], _number(m.group(1))),
                      EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))
    if m := RE_SAME_DAY.search(c):
        return Effect(published, EffectType.ENTRY_INTO_FORCE_CLAUSE, m.group(0))
    return Effect(published, EffectType.UNKNOWN, "cláusula no reconocida; se usa la fecha de publicación")


RE_EXCEPTION = re.compile(r"\b(?:salvo|no obstante|excepto|sin perjuicio)\b", re.I)
RE_CITED_ARTICLES = re.compile(r"\bart[ií]culos?\s+((?:\d+(?:\.\w+)?(?:\s+(?:bis|ter))?(?:\s*(?:,|y|e)\s*)?)+)", re.I)
RE_CITED_PROVISION = re.compile(r"\bdisposici[óo]n(?:es)?\s+(adicional|transitoria|final|derogatoria)\s+([a-záéíóúü]+)", re.I)


def cites(text: str, source: Node) -> bool:
    """¿Nombra `text` el artículo o la disposición `source`? Conservador: ante la duda, sí."""
    if source.unit_type == UnitType.ARTICLE:
        number = source.designation.removeprefix("Artículo ").split()[0]
        return any(re.match(rf"{re.escape(number)}\b", n) for m in RE_CITED_ARTICLES.finditer(text)
                   for n in re.findall(r"\d+(?:\.\w+)?", m.group(1)))
    return any(f"disposición {k.lower()} {o.lower()}" == source.designation.lower() for k, o in RE_CITED_PROVISION.findall(text))


def effect_for(nodes: list[Node], published: date, source: Node | None = None) -> tuple[Effect, bool]:
    """Efecto de una norma o de uno de sus artículos/disposiciones. Devuelve (efecto, hay_excepción).

    La regla general es lo que precede a «salvo / no obstante» en el apartado 1 (o en el texto entero si no hay
    apartados). Si el resto del texto cita el artículo o disposición `source`, hay una excepción que las reglas
    no resuelven y el llamante la manda a revisión en lugar de adivinar.
    """
    prov = next((n for n in nodes if n.unit_type == UnitType.FINAL_PROVISION and "entrada en vigor" in n.heading.lower()), None)
    if prov is None:
        return Effect(published, EffectType.UNKNOWN, "no hay disposición final de entrada en vigor"), False
    paras = [n for n in nodes if n.parent == prov.idx and n.unit_type == UnitType.PARAGRAPH]
    first = subtree_text(nodes, paras[0].idx) if paras else prov.content
    rest = "\n".join(subtree_text(nodes, p.idx) for p in paras[1:])
    cut = RE_EXCEPTION.search(first)
    general, after = (first[:cut.start()], first[cut.start():]) if cut else (first, "")
    eff = entry_into_force(general, published)
    eff.ref = f"{prov.designation}{', apartado 1' if paras else ''}: «{eff.ref}»"
    exceptions = f"{after}\n{rest}"
    return eff, source is not None and cites(exceptions, source)


RE_DEFERRED = re.compile(r"(?:no obstante|salvo|excepto)[^,.]*,\s*(?P<subject>[^.]*?)\s+entrar(?:á|an)\s+en\s+vigor\s+(?P<when>[^.]*)", re.I)


def _tokens(text: str) -> set[str]:
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    return {w for w in re.findall(r"[a-z]{4,}", plain)}


def deferred_effects(nodes: list[Node], published: date) -> list[tuple[str, Effect, Node | None]]:
    """Excepciones de la propia norma: «No obstante, la extinción de la Agencia… entrará en vigor el 1 de enero de 2013».

    Devuelve (frase, efecto, unidad). La unidad es la disposición o artículo cuyo título se parece de forma clara
    a lo que la frase nombra; si no hay una coincidencia clara es None y lo decide una persona.
    """
    prov = next((n for n in nodes if n.unit_type == UnitType.FINAL_PROVISION and "entrada en vigor" in n.heading.lower()), None)
    if prov is None:
        return []
    out = []
    for m in RE_DEFERRED.finditer(subtree_text(nodes, prov.idx)):
        eff = entry_into_force(m.group("when"), published)
        if eff.type == EffectType.UNKNOWN:
            continue
        subject = _tokens(m.group("subject"))
        scored = sorted(((len(_tokens(n.heading) & subject) / max(len(_tokens(n.heading)), 1), n.idx)
                         for n in nodes if n.heading and n.unit_type != UnitType.FINAL_PROVISION), reverse=True)
        best = scored[0] if scored else (0, -1)
        clear = best[0] >= 0.6 and (len(scored) < 2 or best[0] - scored[1][0] >= 0.2)
        eff.ref = f"{prov.designation}: «{m.group(0).strip()[:160]}»"
        out.append((m.group("subject").strip(), eff, nodes[best[1]] if clear else None))
    return out
