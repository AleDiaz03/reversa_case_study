# bocm-consol

Texto consolidado de normas de la Comunidad de Madrid **usando solo el BOCM como fuente**. Para cualquier artículo de una norma del alcance se ve el texto en vigor en una fecha y las publicaciones de las que sale. El BOE consolidado se usa únicamente para **comprobar** resultados, nunca para producirlos.

## Resultado en una línea
7 leyes reconstruidas desde 15 publicaciones del BOCM. Al compararlas con el BOE, las fechas de cambio y los artículos modificados coinciden en las 7, y 271 de 283 comparaciones de texto completo (artículo × versión) son idénticas; las 12 restantes están explicadas (en la cola de revisión o defecto del XML del BOCM). Ninguna queda sin explicar.

## Probarlo (2 minutos)
```bash
make all        # uv sync + pruebas + reconstruir todo + comparar con el BOE (sin conexión, sin clave de API)
open results/viewer/index.html     # visor: norma + fecha + artículo → texto, fuentes y avisos
uv run bocm text "Ley 6/2016" 13 2023-04-16
```
Requisitos: [uv](https://docs.astral.sh/uv/) (instala Python 3.12 si hace falta). `make all` solo necesita red la primera vez (`uv sync`).

## Qué hay en `results/`
| Archivo | Contenido |
|---|---|
| `viewer/index.html` | Visor de una sola página, sin servidor |
| `norms/<norma>.json` / `.md` | Historial de cada artículo: fechas de cambio, texto, fuentes y avisos |
| `verification.csv` | Cada comprobación contra el BOE (fechas, artículos, texto nuevo, texto completo) |
| `review_queue.csv` | Lo que una persona tiene que revisar, con el motivo (35 elementos) |
| `summary.json` | Cifras principales |

## Cómo está hecho
`ingest` (archivo + huella) → `classify` → `load` (trocea la ley base) → `extract` (lee las instrucciones de cambio, por reglas) → `apply` (reproduce los cambios y crea versiones con vigencia) → `verify` / `review` / `site` / `export`. Todo lo dudoso queda marcado y nunca se adivina; la IA no interviene.

Comandos sueltos:
```bash
uv run bocm build                     # reconstruye TODO desde data/raw (sin red), según data/scope_ids.txt
uv run bocm text "Ley 6/2016" 13 2023-04-16 [--as-of 2023-01-01]   # texto en vigor y de dónde sale
uv run bocm verify                    # compara con el BOE guardado en data/boe
uv run bocm review                    # cola de revisión → results/review_queue.csv
uv run bocm site | export             # visor y resultados
uv run bocm ingest                    # descarga del BOCM lo que falte (robots.txt: pausa de 10 s)
uv run bocm init-db | classify | load ID | extract ID | apply | inspect    # pasos sueltos
uv run pytest                         # pruebas (incluye la comparación completa con el BOE)
```

## Datos (`data/`): qué es cada cosa y qué pasa si falta
| Carpeta o archivo | Qué es | Si falta |
|---|---|---|
| `data/scope_ids.txt` | Lista de publicaciones del alcance (7 leyes base + 8 actos) | No se puede construir nada |
| `data/raw/` | XML del BOCM tal cual (la única fuente), con huella SHA-256 | `make fetch` los vuelve a descargar del BOCM (unos 3 min: pausa de 10 s entre peticiones) |
| `data/boe/` | Respuestas del BOE guardadas, **solo para comprobar** | `bocm verify` y varias pruebas fallan; no hay comando para regenerarlas |
| `data/consolidation.db` | Base de datos derivada | Se recrea con `make build` (está en `.gitignore`) |

Por eso `data/` **no debe ir entero a `.gitignore`**: sin `scope_ids.txt` y `data/boe/`, un clon nuevo no puede ejecutar `make all`. Si se prefiere no subir `data/raw/` (las condiciones del BOCM restringen la redistribución), basta con ignorar solo esa carpeta y ejecutar `make fetch` antes de `make all`.

## Documentación
- `Knowledge/plan/` — plan y decisiones de diseño (`plan_prototipo.md`, `data_model.md`, `scope.md`, `plan_produccion.md`).
- `Knowledge/bocm_web/index.html` — explicación interactiva del dominio, la metodología, los retos y el código.
- Documento de decisiones y guion de demo: se entregan aparte (`docs/decisiones.md`, `docs/demo.md`; la carpeta `docs/` no está en el repositorio).

## Límites conocidos
Alcance de 7 leyes (anteriores a 2010 no hay XML). 30 operaciones en revisión: 3 supresiones de «puntos» que el BOCM no numera y 27 correcciones de numeración ambiguas. Un defecto del XML del BOCM (texto tras un «<», Ley 4/2012 art. 23). Derogaciones genéricas avisadas, nunca aplicadas. Sin derogación tácita ni sentencias del TC (solo BOCM).
