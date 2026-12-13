# Un solo comando para rehacerlo todo sin conexión y sin clave de API: make all
# (solo `uv sync` necesita red, y solo la primera vez; `make fetch` descarga del BOCM y no forma parte de `all`).
.PHONY: all sync test build verify fetch clean

all: sync test build verify

sync:
	uv sync

test:
	uv run pytest -q

# Reconstruye la base de datos desde data/raw y escribe results/ (JSON y Markdown por norma, visor, cola de revisión)
build:
	uv run bocm build

# Compara con el BOE guardado en data/boe (solo comprueba, nunca produce)
verify:
	uv run bocm verify

# Descarga del BOCM las publicaciones de data/scope_ids.txt que falten (pausa de 10 s entre peticiones)
fetch:
	uv run bocm ingest

clean:
	rm -rf results data/consolidation.db
