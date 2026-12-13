# Data model (prototype · SQLite)

Siete tablas. Fuente de verdad del código: `src/bocm_consol/db.py` (esquema) y `src/bocm_consol/enums.py` (valores permitidos). Base de datos: `data/consolidation.db` (`uv run bocm init-db`).

Convenciones: identificadores y valores categóricos en inglés y minúscula; fechas en texto ISO `YYYY-MM-DD`; los campos `*_id` son claves. Ejemplo: Ley 2/2012 y la Ley 8/2012 que le añade el artículo 2 bis.

## ingested_publication
Lo que descarga la ingesta, nada más: el archivo y su huella. Se escribe una vez y no se modifica nunca. No interpreta el contenido.

| Column | Description | Example |
|---|---|---|
| `pub_id` | Identificador de la publicación (`BOCM-AAAAMMDD-K`, K = posición en el boletín del día) | `BOCM-20120615-1` |
| `file_path` | Ruta al XML descargado, tal cual lo publicó el BOCM | `data/raw/BOCM-20120615-1.xml` |
| `sha256` | Huella (64 caracteres hexadecimales) de los bytes exactos del XML | `75894fb1…` |
| `fetched_at` | Cuándo se descargó (NULL si el archivo ya estaba en disco) | `2026-12-13T17:41:56+00:00` |

## publication
Lo que hemos entendido de cada publicación. La rellena la clasificación (`bocm classify`) leyendo el XML guardado. Una publicación ingerida **sin fila aquí** está pendiente de clasificar; con `category = ignore` está revisada y descartada.

| Column | Description | Example |
|---|---|---|
| `pub_id` | El mismo identificador; apunta a `ingested_publication` | `BOCM-20120615-1` |
| `doc_type` | Tipo de disposición tal como lo etiqueta el BOCM (34 valores posibles según su buscador; vacío en anuncios). **Dato crudo, no se traduce** | `LEY` |
| `date_published` | Fecha de publicación en el BOCM | `2012-06-15` |
| `date_signed` | Fecha en que se firmó la norma (no es la entrada en vigor) | `2012-06-12` |
| `title` | Título de la publicación | `Ley 2/2012, de 12 de junio, de Dinamización de…` |
| `category` | Reduce los 34 valores de `doc_type` a los que nos importan. Valores: `new` (norma que nace), `amends` (modifica otra norma), `correction`, `restated_text` (texto refundido), `ignore` | `new` |

## norm
Una norma por fila.

| Column | Description | Example |
|---|---|---|
| `norm_id` | Identificador interno | `N1` |
| `norm_type` | `law`, `decree`, `legislative_decree`, `order` | `law` |
| `number` | Número oficial | `2/2012` |
| `title` | Título corto | `Dinamización de la Actividad Comercial…` |
| `base_pub_id` | Publicación (`publication`) donde nació la norma (`new`) o, en algunos casos, la de su texto refundido (`restated_text`), que pasa a ser el nuevo punto de partida. **La base de datos lo comprueba** | `BOCM-20120615-1` |
| `eli` | Identificador europeo estable de legislación: una URL única y predecible por norma | `bocm.es/eli/es-md/l/2012/06/12/2` |

## unit
Cada pieza de una norma. Guarda solo lo estable; la designación y el texto, que cambian, viven en `unit_version`.

| Column | Description | Example |
|---|---|---|
| `unit_id` | Identificador interno que no cambia aunque se renumere | `u-002` |
| `norm_id` | Norma a la que pertenece | `N1` |
| `unit_type` | `title`, `chapter`, `section`, `article`, `paragraph` (apartado), `letter` (letra), `additional_provision`, `transitional_provision`, `repealing_provision`, `final_provision`, `annex` | `article` |
| `parent_id` | Unidad que la contiene (NULL = cuelga de la norma) | `NULL` |
| `position` | Clave de orden dentro del padre (no un contador: los artículos de la ley base van de 1000 en 1000, así el 2 bis cabe entre el 2 y el 3 sin reescribir filas). **Nombre elegido porque `ORDER` es palabra reservada en SQL** | `3000` |

## operation

> Añadido en el paso 6: columna `note` (por qué una operación está en `pending_review`) y tipo de efecto `retroactive` (correcciones de errores: valen desde la entrada en vigor de la norma corregida). Una ley base puede tener varias operaciones `create` (`op-create-<norma>`, `-d1`…) cuando una parte entra en vigor en otra fecha.
Una instrucción leída de una publicación, por fila. La creación de la norma también es una operación (`create`).

| Column | Description | Example |
|---|---|---|
| `op_id` | Identificador interno | `op-001` |
| `source_pub_id` | Publicación de donde se leyó la instrucción | `BOCM-20121229-2` |
| `instruction` | Frase original, copiada literal, para poder auditar | `«Se adiciona al Capítulo II de la Ley 2/2012… un nuevo artículo 2 bis…»` |
| `op_type` | `create`, `add`, `replace`, `delete` (suprimir), `repeal` (derogar), `renumber`, `replace_text` («donde dice… debe decir»), `correct` | `add` |
| `target` | Qué parte de qué norma cambia, de lo grande a lo pequeño | `Ley 2/2012 › cap. II › art. 2 bis` |
| `new_text` | Texto que entra, copiado literal de lo que va entre « » | `«Artículo 2 bis. Licencias urbanísticas…»` |
| `effect_from` | Fecha desde la que rige el cambio (NULL si es desconocida) | `2013-01-01` |
| `effect_type` | De dónde sale esa fecha: `explicit` (la dice la instrucción), `entry_into_force_clause` (la dice la disposición final del acto), `unknown` (nunca se inventa) | `entry_into_force_clause` |
| `effect_ref` | Disposición o frase exacta que lo justifica, en texto libre | `DF 3ª.1 de la Ley 8/2012` |
| `method` | Quién la extrajo: `rule`, `ai`, `human` | `rule` |
| `status` | `applied`, `pending_review`, `rejected` | `applied` |

## unit_version
Una fila por cada versión de cada unidad (tabla derivada: no se edita a mano, se reconstruye reproduciendo las operaciones). Responde a «¿qué decía X el día D?».

| Column | Description | Example |
|---|---|---|
| `version_id` | Identificador de la versión | `v-002` |
| `unit_id` | Unidad a la que pertenece | `u-003` |
| `designation` | Cómo se llama la unidad en este tramo (cambia si se renumera) | `Artículo 2 bis` |
| `content` | Texto completo mientras esta versión rige | `Licencias urbanísticas. El régimen jurídico aplicable a la inexigibilidad…` |
| `valid_from` | Primer día en que está en vigor | `2013-01-01` |
| `valid_until` | Último día en que rige; NULL si sigue vigente (también se cierra cuando una derogación la elimina) | `NULL` |

La base de datos impide versiones solapadas de una misma unidad.

## version_operation
Conecta cada versión con las operaciones de las que sale (una versión puede venir de varias: un acto y una corrección posterior). La procedencia se obtiene así: versión → operación → `source_pub_id`.

| Column | Description | Example |
|---|---|---|
| `version_id` | Versión | `v-002` |
| `op_id` | Operación | `op-001` |

## Decisiones tomadas al cerrar el paso 3
- La ingesta y la clasificación escriben en tablas distintas (`ingested_publication` y `publication`): lo que llega no se reescribe nunca; la categoría se puede recalcular sin tocar la ingesta.
- Nombres: `class`→`category` (palabra reservada en Python), `order`→`position` (reservada en SQL), `range`→`doc_type`, `type`→`norm_type`/`unit_type`, `destiny`→`target`, `state`→`status`, `parent`→`parent_id`, `id`→`pub_id`, `text`→`content`, `label`→`designation`.
- `doc_type` se guarda crudo (en español, como lo da el BOCM); solo las columnas de nuestra creación llevan valores en inglés.
- `position` es una clave de orden con huecos (múltiplos de 1000): una unidad nueva entre dos existentes toma un valor intermedio, y ninguna fila existente cambia. Queda por confirmar en el aplicador qué pasa si se agotan los huecos.
