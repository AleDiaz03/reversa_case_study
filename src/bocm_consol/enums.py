"""Valores permitidos de las columnas categóricas (única fuente de verdad: el DDL y los modelos las usan)."""
from enum import StrEnum


class Category(StrEnum):
    """publication.category: qué tipo de publicación es, para decidir si hay que leerla."""
    NEW = "new"                      # norma que nace
    AMENDS = "amends"                # modifica otra norma
    CORRECTION = "correction"        # corrección de errores
    RESTATED_TEXT = "restated_text"  # texto refundido
    IGNORE = "ignore"                # convenios, anuncios, nombramientos...


class NormType(StrEnum):
    LAW = "law"
    DECREE = "decree"
    LEGISLATIVE_DECREE = "legislative_decree"
    ORDER = "order"


class UnitType(StrEnum):
    TITLE = "title"
    CHAPTER = "chapter"
    SECTION = "section"
    ARTICLE = "article"
    PARAGRAPH = "paragraph"          # «apartado»
    LETTER = "letter"                # «letra»
    ADDITIONAL_PROVISION = "additional_provision"
    TRANSITIONAL_PROVISION = "transitional_provision"
    REPEALING_PROVISION = "repealing_provision"
    FINAL_PROVISION = "final_provision"
    ANNEX = "annex"


class OpType(StrEnum):
    CREATE = "create"                # nace la norma (texto original)
    ADD = "add"
    REPLACE = "replace"
    DELETE = "delete"                # «se suprime»
    REPEAL = "repeal"                # «se deroga»
    RENUMBER = "renumber"
    REPLACE_TEXT = "replace_text"    # «donde dice… debe decir»
    CORRECT = "correct"              # corrección de errores


class EffectType(StrEnum):
    EXPLICIT = "explicit"                              # la dice la propia instrucción
    ENTRY_INTO_FORCE_CLAUSE = "entry_into_force_clause"  # la dice la disposición final del acto
    RETROACTIVE = "retroactive"                        # corrección de errores: rige desde la entrada en vigor de la norma corregida
    UNKNOWN = "unknown"                                # no se pudo deducir; nunca se inventa


class Method(StrEnum):
    RULE = "rule"
    AI = "ai"
    HUMAN = "human"


class Status(StrEnum):
    APPLIED = "applied"
    PENDING_REVIEW = "pending_review"
    REJECTED = "rejected"
