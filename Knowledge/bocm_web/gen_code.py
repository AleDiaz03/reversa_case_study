"""Genera bocm_web/code.js a partir del código REAL de src/bocm_consol/.

Uso (desde la raíz del repo):  uv run python Knowledge/bocm_web/gen_code.py
Si se añade una función o clase sin explicación aquí, el script falla: así la web no se queda desfasada.
"""
import ast
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "src" / "bocm_consol"
OUT = Path(__file__).with_name("code.js")
sys.path.insert(0, str(ROOT / "src"))
from bocm_consol import db as dbmod  # noqa: E402

FILES = {
 "cli.py": dict(role="La puerta de entrada", one="Los comandos que escribes en la terminal.",
  purpose="Aquí viven los comandos `bocm inspect`, `init-db`, `ingest`, `classify`, `load`, `extract`, `build` y `verify`. Este archivo casi no tiene lógica: lee lo que escribes en la terminal (argumentos y opciones), llama a las funciones de los otros archivos y muestra el resultado. Si quieres saber «qué ocurre cuando ejecuto un comando», empieza por aquí."),
 "ingest.py": dict(role="La ingesta", one="Descarga, valida y guarda archivo + huella.",
  purpose="Trae los XML del BOCM a nuestro sistema de forma fiable y repetible: construye la URL, descarga con educación (una petición cada 10 s), comprueba que lo descargado es de verdad una publicación, calcula su huella y registra archivo + huella en `ingested_publication`. No interpreta el contenido: eso lo hace `classify.py`. Es idempotente: ejecutarlo dos veces no duplica ni sobrescribe nada."),
 "apply.py": dict(role="El aplicador", one="Reproduce los cambios en orden y construye el texto de cada fecha.",
  purpose="Parte del texto original (`load`) y de las operaciones (`extract`) y las reproduce por orden de fecha: sustituir cambia el texto, añadir crea una unidad nueva en su sitio, suprimir y derogar cierran la unidad el día anterior. Cada cambio crea una versión nueva con su fecha de inicio y fin y la enlaza con la operación de la que sale. Si una operación no se puede aplicar con seguridad, se salta y se explica; nunca adivina. `text_at` responde la pregunta del caso: el texto de un artículo en una fecha y las publicaciones de las que sale."),
 "review.py": dict(role="La cola de revisión", one="Reúne todo lo que una persona debe mirar, con el motivo.",
  purpose="Junta cuatro tipos de duda: operaciones que el extractor dejó en revisión, operaciones que el aplicador tuvo que saltar, derogaciones genéricas (se avisan, nunca se aplican) y defectos conocidos del XML del BOCM. Las escribe en `results/review_queue.csv`. Así nada dudoso se pierde ni se aplica a escondidas."),
 "site.py": dict(role="El visor", one="Genera una página web única con el texto de cada artículo en cada fecha.",
  purpose="Para cada artículo y disposición calcula sus puntos de cambio (las fechas en las que cambia su texto o el de algo que cuelga de él) y guarda el texto completo desde cada una, con las publicaciones de las que sale y los avisos de revisión. Todo va dentro de un HTML sin servidor: el navegador solo elige el último punto anterior a la fecha pedida, no calcula nada de derecho. Marca cada artículo como idéntico al BOE, por revisar, defecto de la fuente o automático."),
 "export.py": dict(role="La entrega", one="Escribe `results/`: lo que se entrega, legible sin ejecutar nada.",
  purpose="Genera un JSON y un Markdown por norma con el historial de cada artículo (fechas de cambio, texto, fuentes y avisos), `verification.csv` con cada comprobación contra el BOE y `summary.json` con las cifras principales. Reutiliza los datos del visor para que todo cuente lo mismo."),
 "pipeline.py": dict(role="El director de orquesta", one="Ejecuta todos los pasos en orden, de cero.",
  purpose="Reconstruye la base de datos entera desde los XML ya guardados: crea la BD, registra los archivos, clasifica, trocea las leyes base y lee las instrucciones de los actos modificadores y las correcciones. Es determinista: la misma entrada da siempre la misma base de datos. Lo usa el comando `bocm build`."),
 "split.py": dict(role="El troceador de leyes", one="Convierte el texto plano de una ley en un árbol de unidades.",
  purpose="El XML del BOCM trae la ley como un bloque de texto plano. Este archivo la recorre línea a línea y reconoce capítulos, artículos, apartados (`1.`, `Uno.`), letras (`a)`), disposiciones y anexos por su aspecto. El resultado es un árbol: cada unidad con su padre, su posición y su texto. Tiene que aguantar los formatos reales del BOCM: índices, comillas sueltas, números escritos con palabras…"),
 "effect.py": dict(role="Las fechas de entrada en vigor", one="Calcula desde cuándo rige una norma o un cambio.",
  purpose="Lee la disposición final «Entrada en vigor» y saca la fecha: «al mes de su publicación», «a los veinte días», «el día 1 de enero de 2013»… También detecta las excepciones («salvo lo previsto en el artículo 8») y, si una excepción afecta a lo que estamos leyendo, no adivina: lo manda a revisión."),
 "refs.py": dict(role="La gramática de referencias", one="Entiende «el apartado 2 del artículo 13» y qué verbo le afecta.",
  purpose="Una instrucción nombra partes de una ley de lo pequeño a lo grande («la letra c) del apartado 2 del artículo 28»). Este archivo encuentra esas menciones, las engancha entre sí y decide, para cada destino, qué hay que hacer con él (añadir, sustituir, suprimir, derogar). Es el cerebro del extractor."),
 "extract.py": dict(role="El lector de instrucciones", one="Lee un acto modificador y guarda cada cambio en `operation`.",
  purpose="Recorre un acto modificador (o una corrección de errores), encuentra cada instrucción («Se modifica el artículo 5, que queda redactado así: «…»»), averigua a qué norma y a qué parte afecta, saca el texto nuevo de entre las comillas y calcula desde cuándo rige. Lo que cae fuera de nuestras leyes se cuenta aparte; lo dudoso queda en revisión con una nota; nada se adivina."),
 "load.py": dict(role="La carga de una ley base", one="Crea la norma, sus unidades y su primera versión.",
  purpose="Toma una ley ya clasificada, la trocea con `split.py`, calcula cuándo entró en vigor con `effect.py` y guarda la norma, todas sus unidades, la operación `create` y la primera versión de cada unidad. Si la ley tiene partes que entran en vigor más tarde, les da su propia fecha."),
 "verify.py": dict(role="El contraste con el BOE", one="Comprueba nuestros resultados contra el BOE consolidado.",
  purpose="El BOE solo sirve para comprobar, nunca para producir. Aquí se comparan tres cosas por ley: las fechas en las que cambia el texto, los artículos que el BOE dice que se tocaron y si el texto nuevo que extrajimos aparece tal cual en el texto vigente del BOE."),
 "classify.py": dict(role="La clasificación", one="Promueve lo ingerido a `publication`, con su categoría.",
  purpose="Lee los XML ya guardados (nunca la red), comprueba que su huella sigue igual que cuando se ingirieron, extrae tipo, fechas y título y decide la categoría (`new`, `amends`, `correction`, `restated_text`, `ignore`). Escribe en `publication`. De momento la categoría es provisional; el clasificador real llegará en el paso 6."),
 "xmlio.py": dict(role="El lector de XML", one="Convierte los bytes de un XML del BOCM en un objeto Python.",
  purpose="Lee un XML del BOCM y devuelve un objeto `Publicacion` con los datos que nos interesan (identificador, tipo, fechas, título y texto). Está configurado para ser seguro: los archivos descargados de Internet no son de fiar y no se les permite cargar archivos externos ni usar la red."),
 "db.py": dict(role="El esquema de la base de datos", one="Las 6 tablas, sus reglas y cómo crearlas.",
  purpose="Define las 6 tablas de SQLite con todas las reglas de integridad (valores permitidos, claves foráneas, versiones sin solapes…) y las funciones para abrir y crear la base de datos. Las reglas viven aquí, en SQL, y no en Python: así ningún código futuro puede saltárselas por accidente."),
 "enums.py": dict(role="Los valores permitidos", one="Las listas de valores de cada columna categórica.",
  purpose="Es el único sitio donde están escritos los valores permitidos de las columnas categóricas (`new`, `amends`, `add`, `repeal`…). `db.py` los lee para generar las restricciones SQL. Si añades un valor aquí, la base de datos lo admite automáticamente."),
}
ORDER = ["cli.py", "pipeline.py", "apply.py", "review.py", "site.py", "export.py", "ingest.py", "classify.py", "load.py", "split.py", "effect.py", "extract.py", "refs.py", "verify.py", "xmlio.py", "db.py", "enums.py"]

# kind, qué hace, por qué así
E = {
"enums.py": {
 "Category": ("clase", "Los 5 tipos de publicación: `new`, `amends`, `correction`, `restated_text`, `ignore`. Decide si hay que leerla o se descarta.", "Se usa una `StrEnum` (una lista cerrada de textos) para que un error tipográfico como «NUEVA» o «nuevo» sea imposible: solo existen estos valores."),
 "NormType": ("clase", "El tipo de norma que consolidamos: ley, decreto, decreto legislativo, orden.", "Es una lista distinta de `doc_type` (lo que dice el BOCM): aquí solo van las clases que de verdad consolidamos."),
 "UnitType": ("clase", "Las piezas en que se divide una norma: título, capítulo, sección, artículo, apartado, letra, las cuatro clases de disposición y anexo.", "Los actos modifican artículos, apartados y letras; título y capítulo solo agrupan, pero los guardamos para poder reconstruir el texto entero."),
 "OpType": ("clase", "Qué hace una instrucción de cambio: `create`, `add`, `replace`, `delete`, `repeal`, `renumber`, `replace_text`, `correct`.", "Es el vocabulario con el que describiremos cada «Uno., Dos., Tres.» de un acto modificador. `create` es especial: representa el nacimiento de la norma."),
 "EffectType": ("clase", "De dónde sale la fecha de efecto: `explicit`, `entry_into_force_clause` o `unknown`.", "Distinguir el origen permite medir la fiabilidad y auditar. `unknown` existe para no inventar nunca una fecha."),
 "Method": ("clase", "Quién extrajo la operación: `rule`, `ai` o `human`.", "Sirve para medir qué porcentaje se resuelve automáticamente y para revisar solo lo que viene de la IA."),
 "Status": ("clase", "En qué punto está una operación: `applied`, `pending_review` o `rejected`.", "Alimenta la cola de revisión: lo dudoso queda `pending_review` y no se aplica hasta que una persona lo valide."),
},
"db.py": {
 "Constantes": ("constante", "`DEFAULT_DB` es la ruta por defecto de la base de datos: `data/consolidation.db`.", "Un solo sitio para la ruta; todos los comandos la usan salvo que les pases otra."),
 "_in": ("función", "Genera un trozo de SQL `CHECK (columna IN ('a', 'b', ...))` a partir de una lista de valores (un `StrEnum`).", "Así los valores permitidos no se escriben dos veces (en Python y en SQL): se escriben en `enums.py` y de ahí salen las restricciones."),
 "connect": ("función", "Abre la base de datos y activa las claves foráneas (`PRAGMA foreign_keys = ON`). Las filas se devuelven como diccionarios (`row['sha256']`).", "SQLite trae las claves foráneas desactivadas por defecto; sin esa línea no comprobaría que `norm.base_pub_id` apunta a una publicación real."),
 "init_db": ("función", "Crea el archivo de la base de datos con las 6 tablas. Si ya existe y no pides `overwrite`, no hace nada.", "Idempotente: puedes lanzarlo siempre al principio sin riesgo de borrar datos."),
 "table ingested_publication": ("SQL · tabla", "Una fila por XML descargado: identificador, ruta del archivo, huella SHA-256 (exactamente 64 caracteres) y cuándo se descargó.", "La ingesta solo escribe aquí y nunca modifica lo escrito. Así lo que llega y lo que se entiende están separados."),
 "table publication": ("SQL · tabla", "Una fila por publicación ya clasificada: tipo del BOCM, fechas, título y `category` (solo valores permitidos). Su `pub_id` apunta a `ingested_publication`.", "Una publicación ingerida sin fila aquí está pendiente de clasificar; con `category = ignore` está revisada y descartada. Al estar separada, la categoría puede recalcularse sin tocar la ingesta."),
 "table norm": ("SQL · tabla", "Una fila por norma. `base_pub_id` apunta a la publicación donde nació; `UNIQUE (norm_type, number)` impide registrar dos veces la misma norma.", "Separar la norma de su publicación permite que una norma tenga muchas publicaciones (la original y las modificaciones)."),
 "table unit": ("SQL · tabla", "Cada pieza de una norma (artículo, apartado…). Guarda solo lo estable: identificador, tipo, padre y posición.", "El texto y el nombre («art. 2 bis») cambian con el tiempo, así que viven en `unit_version`. Con un identificador que no cambia, renumerar no rompe la historia."),
 "table operation": ("SQL · tabla", "Cada instrucción leída de una publicación: qué hace, sobre qué, con qué texto y desde cuándo. Incluye de dónde sale la fecha y quién la extrajo.", "Guardar la frase original (`instruction`) permite auditar cualquier resultado volviendo a lo que dijo el BOCM."),
 "table unit_version": ("SQL · tabla", "Una fila por cada versión de cada unidad, con `valid_from` y `valid_until`. La restricción exige que `valid_until` no sea anterior a `valid_from`.", "Es la tabla que responde a «¿qué decía el artículo X el día D?». Está pensada para reconstruirse, no para editarse a mano."),
 "table version_operation": ("SQL · tabla", "Une cada versión con las operaciones de las que sale.", "Una versión puede salir de varias operaciones (un acto y una corrección posterior). Así la procedencia se obtiene sin guardar listas dentro de una columna."),
 "índices": ("SQL · índices", "Tres índices para que las búsquedas frecuentes (unidades de una norma, operaciones de una publicación, versiones de una unidad por fecha) sean rápidas.", "Sin índices SQLite recorrería la tabla entera; con ellos, consultar una fecha no depende de cuántas versiones haya."),
 "regla: base de la norma": ("SQL · trigger", "Dos *triggers* (reglas que se ejecutan antes de insertar o actualizar) que rechazan una norma cuya `base_pub_id` no sea una publicación `new` o `restated_text`.", "SQL no puede expresar esto con un simple `CHECK` porque hay que mirar otra tabla; un trigger sí."),
 "regla: sin solapes": ("SQL · trigger", "Dos *triggers* que rechazan una versión si sus fechas se solapan con otra versión de la misma unidad.", "Garantiza que para una unidad y un día solo hay una versión en vigor, o ninguna. Sin esto, un fallo del aplicador podría dar dos textos para el mismo día."),
},
"xmlio.py": {
 "_PARSER": ("constante", "El lector de XML, configurado sin entidades externas (`resolve_entities=False`), sin DTD y sin red.", "Los XML vienen de Internet. Un XML malicioso podría intentar leer archivos locales o hacer peticiones de red; así se cierra esa puerta."),
 "Publicacion": ("clase", "Un objeto con los 6 datos que sacamos de un XML: id, rango, fechas, título y texto. Es un modelo de `pydantic`, que valida los tipos.", "Trabajar con un objeto en vez de con un árbol XML hace el resto del código más simple y fácil de probar."),
 "_t": ("función", "Lee el texto de una etiqueta (por ejemplo `<titulo>`) y colapsa los espacios y saltos de línea en uno solo.", "Los títulos del BOCM traen saltos de línea («Ley\\n– Ley 2/2012…»); esto los deja en una línea limpia."),
 "parse_publicacion": ("función", "Recibe los bytes de un XML, lo parsea y devuelve una `Publicacion`. Lanza `ValueError` si el XML está mal formado o no es un documento del BOCM.", "Comprobar la raíz `<documento>` y la etiqueta `<identificador>` rechaza, por ejemplo, la página HTML de error que el BOCM devuelve con un 404."),
 "leer_publicacion": ("función", "Atajo: lee un archivo del disco y llama a `parse_publicacion`.", "Separar «leer bytes» de «interpretar bytes» permite usar el mismo parser con lo descargado de la red o con lo guardado en disco."),
},
"ingest.py": {
 "Constantes": ("constante", "La URL base, el User-Agent, los 10 s de pausa mínima y la expresión regular que valida un identificador (`BOCM-AAAAMMDD-K`).", "Los 10 s vienen del `Crawl-delay` del robots.txt del BOCM. El User-Agent identifica nuestro programa (sin datos personales)."),
 "FetchError": ("clase", "Una excepción propia para fallos de descarga (red caída, HTTP distinto de 200).", "Permite distinguir «falló la descarga» de cualquier otro error del programa y devolver un resultado en vez de romper toda la ingesta."),
 "xml_url": ("función", "Convierte `BOCM-20120615-1` en `https://www.bocm.es/boletin/CM_Orden_BOCM/2012/06/15/BOCM-20120615-1.xml`. Lanza error si el identificador no tiene el formato esperado.", "Validar el formato evita construir URL a partir de entradas raras (como `../etc/passwd`)."),
 "PoliteFetcher": ("clase", "Descarga una URL, pero antes espera lo necesario para que pasen al menos 10 s desde la petición anterior. Solo acepta respuestas HTTP 200.", "El reloj y la función de espera se pueden sustituir al crearla, así la prueba de la pausa se hace sin esperar 10 s de verdad."),
 "Result": ("clase", "El resultado de ingerir una publicación: su identificador, un estado (`downloaded`, `registered`, `unchanged`, `changed`, `missing`, `error`) y un detalle.", "Devolver un resultado por publicación, en vez de lanzar un error, permite seguir con las demás y mostrar un resumen al final."),
 "_atomic_write": ("función", "Escribe el archivo en un `.part` temporal y lo renombra al nombre final.", "Si el programa se corta a mitad, nunca queda un XML a medio escribir con el nombre bueno."),
 "ingest_one": ("función", "Procesa una publicación: la obtiene (disco o red), comprueba que es del BOCM, calcula su huella, la compara con `ingested_publication` y registra archivo + huella.", "Es la función central. Solo guarda el archivo y su huella; no extrae ni guarda título, fechas ni categoría (eso lo hace `classify.py`). Está escrita para no sobrescribir nunca nada y para que repetirla sea inofensivo."),
 "ingest": ("función", "Procesa una lista de identificadores (sin repetidos) llamando a `ingest_one`, y reescribe `manifest.json` al final.", "El manifiesto se carga una vez, se va completando y se guarda una sola vez, en lugar de leer y escribir el archivo por cada publicación."),
},
"split.py": {
 "Constantes": ("constante", "Las expresiones regulares que reconocen cada tipo de línea (capítulo, artículo, apartado, letra, disposición, anexo), las palabras-número («uno»…«noventa») y las comillas que abren y cierran citas.", "Cada formato del BOCM se reconoce por cómo empieza la línea. Que sean datos y no código hace fácil añadir un formato nuevo cuando aparece uno."),
 "word_to_int": ("función", "Convierte «treinta y ocho» en 38 (y devuelve nada si no es un número).", "Los actos modificadores numeran sus apartados con palabras («Uno.», «Dos.»). Para comprobar que van en orden hay que saber qué número es cada palabra."),
 "Node": ("clase", "Una unidad del árbol: tipo, designación («Artículo 2», «a»), padre, posición, título y sus líneas de texto propias.", "Guarda solo el texto propio, sin el de sus hijos; el árbol se recompone con `subtree_text`. Es lo mismo que luego irá a las tablas `unit` y `unit_version`."),
 "SplitResult": ("clase", "El resultado de trocear: la lista de unidades en orden de documento y los avisos (por ejemplo, comillas sin cerrar).", "Los avisos permiten no fiarse a ciegas: si algo raro pasa, queda dicho."),
 "_clean": ("función", "Limpia el texto: quita sangrías, espacios duros, guiones blandos, la firma de promulgación («Por tanto, ordeno…») y el pie «(03/21.105/12)».", "El texto plano del BOCM trae restos de maquetación que no son ley. La firma se quita pero el anexo que viene detrás se conserva."),
 "_body_start": ("función", "Busca dónde empieza la parte dispositiva: después del último «PREÁMBULO» o «EXPOSICIÓN DE MOTIVOS».", "Algunas leyes traen un índice al principio con las mismas líneas «Artículo 12. …» que el cuerpo. Sin esto, cada artículo se contaría dos veces. Se usa el último preámbulo porque el primero puede ser una línea del índice."),
 "advance_quotes": ("función", "Lleva la cuenta de si estamos dentro de una cita («…» o “…”) al leer cada línea.", "Lo que va entre comillas es texto de OTRA ley y no se debe trocear. El BOCM abre cada párrafo de una cita larga con comilla y solo cierra el último, y a veces deja comillas sueltas: por eso hay una válvula que reinicia la cuenta al ver un encabezado «DISPOSICIÓN FINAL…» en mayúsculas."),
 "split_norm": ("función", "Recorre la ley línea a línea y construye el árbol de unidades. Reconoce capítulos y títulos, artículos (con su título), apartados («1.» o «Uno.»), letras («a)»), disposiciones y anexos.", "Los apartados solo cuentan si siguen la secuencia (1, 2, 3…): así un «3.  Esto…» dentro de un párrafo no se confunde con un apartado. Lo que está dentro de comillas no se trocea."),
 "subtree_text": ("función", "Devuelve el texto de una unidad más el de todo lo que cuelga de ella.", "Para leer un artículo completo, o una disposición con sus apartados, hay que juntar lo que hay debajo."),
 "split_fragment": ("función", "Trocea una cita (un artículo entero, o solo apartados o letras) en unidades. Es más tolerante que `split_norm`.", "Una cita puede empezar en el apartado 3 o en la letra c). Aquí no se exige empezar en 1 ni en «a», solo que lo siguiente sea mayor."),
 "render_unit": ("función", "Vuelve a escribir una unidad con sus etiquetas («2.  …», «a)\\t…») y la de sus hijos.", "El texto nuevo de una operación se guarda tal cual se escribiría, con etiquetas, para que el aplicador pueda volver a trocearlo."),
},
"effect.py": {
 "Constantes": ("constante", "Los nombres de los meses, las palabras-número y las expresiones que reconocen «al mes de su publicación», «el día siguiente», «a los N días/meses», «el día D de mes de AAAA» y las excepciones («salvo», «no obstante»).", "Cada fórmula legal es un patrón explícito: si aparece una nueva, se añade y se prueba."),
 "Effect": ("clase", "Una fecha de efecto con su tipo (`entry_into_force_clause`, `unknown`…) y la frase que la justifica.", "Guardar la frase permite auditar: cualquier fecha se puede rastrear hasta el texto que la dijo."),
 "_add_months": ("función", "Suma meses a una fecha («15 de junio» + 1 mes = «15 de julio»). Si el mes siguiente no tiene ese día, usa el último.", "«Al mes de su publicación» se cuenta de fecha a fecha. Comprobado contra el BOE: Ley 2/2012 → 15 de julio de 2012."),
 "_number": ("función", "Convierte «20» o «veinte» en 20.", "Los plazos se escriben de las dos formas."),
 "entry_into_force": ("función", "A partir de una frase, calcula la fecha de entrada en vigor. Si no reconoce la fórmula, devuelve `unknown` con la fecha de publicación como relleno visible.", "Nunca se inventa una fecha: lo desconocido se marca como desconocido y pasa a revisión."),
 "cites": ("función", "¿Menciona este texto el artículo o la disposición que estamos mirando? Sí/no.", "Es conservador: ante la duda dice que sí, porque preferimos mandar algo a revisión que dar una fecha equivocada."),
 "effect_for": ("función", "Calcula el efecto de una norma o de un artículo concreto. Usa la regla general (lo que precede a «salvo» en el apartado 1) y mira si las excepciones citan ese artículo.", "Ejemplo real: la Ley 9/2015 entra en vigor el 1/1/2016 «salvo lo previsto en el artículo 2.Seis… y el artículo 8». Para el artículo 21 vale la regla general; para el artículo 8 hay excepción y se revisa."),
 "_tokens": ("función", "Saca las palabras significativas de un texto, sin tildes ni mayúsculas.", "Sirve para comparar el título de una disposición con la frase que la nombra."),
 "deferred_effects": ("función", "Encuentra excepciones de la propia norma («No obstante, la extinción de la Agencia… entrará en vigor el 1 de enero de 2013») y las asocia con la disposición cuyo título se parece.", "Solo asocia si la coincidencia es clara; si no, lo deja anotado para una persona. Es lo que reproduce el caso de la Ley 4/2012, que el BOE muestra con una versión del 2013-01-01."),
},
"refs.py": {
 "Constantes": ("constante", "Los patrones para encontrar «artículo», «apartado», «letra», «punto», «capítulo», «disposición…» y los verbos (añadir, sustituir, suprimir, derogar), y el nivel de cada tipo de unidad.", "Que cada tipo tenga un nivel (artículo = 1, apartado = 2, letra = 3) es lo que permite saber qué contiene a qué."),
 "Target": ("clase", "Un destino: una operación (`add`, `replace`…) y el camino hasta la unidad, de lo grande a lo pequeño.", "Es el resultado de la gramática: «replace, [Artículo 13, apartado 2]»."),
 "_ids": ("función", "Saca los identificadores de una lista: «1, 2, 3 y 5» → 1, 2, 3, 5.", "Una sola mención puede nombrar varias unidades."),
 "_mentions": ("función", "Encuentra todas las menciones de una frase en orden: artículos, apartados, letras, puntos, capítulos, disposiciones. «Artículo 13 Dos» o «13.2» se convierten en dos menciones (artículo y apartado).", "Es el primer paso de la gramática: todavía no sabe qué contiene a qué."),
 "_verbs": ("función", "Encuentra los verbos de acción de la frase y su posición.", "Una misma frase puede llevar varios: «Se modifica el apartado 1 y se añade un apartado 5»."),
 "parse_targets": ("función", "Engancha cada mención a la siguiente de nivel superior (su contenedor), se queda con las que no contienen a ninguna otra (los destinos) y asigna a cada una el verbo más cercano.", "Así «Se añade una letra c) al apartado 2 y una letra g) al apartado 3 del artículo 28» da dos destinos distintos, cada uno con su camino completo."),
 "path_label": ("función", "Escribe un camino como «Artículo 13 › apartado 2 › letra c».", "Es la forma legible que se guarda en `operation.target`."),
 "parse_path": ("función", "Lee de vuelta un camino escrito: «Artículo 13 › apartado 2» → [(artículo, …), (apartado, 2)].", "El aplicador necesitará entender los destinos que guardamos."),
},
"extract.py": {
 "Constantes": ("constante", "Los patrones de verbos de modificación, de «frase de introducción» («queda modificada como sigue:»), de derogación genérica («cuantas disposiciones se opongan») y los tipos de unidad que cuentan como artículo o disposición.", "Separar lo que es una instrucción de lo que es una frase de introducción evita falsos «no entendidos»."),
 "Report": ("clase", "El informe de una extracción: operaciones guardadas, instrucciones fuera de alcance, derogaciones genéricas y las que no se entendieron.", "Es el «informe de cobertura». Nada se pierde en silencio: cada instrucción acaba en una de esas cuentas."),
 "segments": ("función", "Parte un texto en párrafos normales y citas entre comillas, en orden.", "La instrucción es el párrafo; la redacción nueva es la cita que le sigue. Una cita larga con varios párrafos es UNA cita."),
 "_same": ("función", "Compara designaciones: «2» = «Dos», «c» = «C».", "Los apartados se llaman de formas distintas según la ley."),
 "pick_from_fragment": ("función", "De una cita que trae un artículo entero, saca solo el apartado o la letra que se está cambiando.", "Ejemplo real: «Se añade una letra c) al apartado 2 y una letra g) al apartado 3 del artículo 28» viene con el artículo 28 completo entre comillas; a cada operación le toca solo su trozo."),
 "has_structure": ("función", "¿Trae la cita apartados o letras numerados?", "Si no, la cita entera es el texto de la única unidad afectada."),
 "_canon": ("función", "Forma canónica de una designación para compararla.", "«2», «Dos» y «dos» son lo mismo."),
 "find_unit": ("función", "Busca en la base de datos la unidad a la que apunta un camino (por ejemplo «Artículo 14 › apartado 1»). Cada paso se busca entre los descendientes del anterior.", "Sirve para comprobar que el destino de una instrucción existe de verdad en el texto base. Si no existe, la operación pasa a revisión."),
 "_context_ref": ("función", "Averigua de qué norma habla una instrucción que no la nombra: mira el título del artículo y su primera frase.", "«Artículo 8. Modificación de la Ley 16/1999» y luego «Uno. Se suprime el artículo 19»: la ley está en el título."),
 "_top": ("función", "Sube hasta el artículo o disposición que contiene una unidad.", "Las excepciones de fecha se miran por artículo."),
 "extract": ("función", "Lee un acto modificador completo: recorre sus unidades, encuentra instrucciones, resuelve la norma y el destino, saca el texto nuevo, calcula la fecha y guarda cada operación.", "Es la función central. Respeta el alcance (solo nuestras normas), nunca adivina (lo dudoso queda `pending_review` con una nota) y es idempotente."),
 "_extract_correction": ("función", "Lee una corrección de errores: cada pareja «Donde dice / Debe decir» se guarda como una operación `correct` con efecto retroactivo.", "Una corrección rige desde que entró en vigor la ley corregida, no desde que se publica. Si una etiqueta aparece más de una vez en el artículo, se necesita el orden de aparición y queda en revisión."),
},
"load.py": {
 "Constantes": ("constante", "El patrón que saca «Ley 2/2012» del título, la tabla tipo-de-norma y el paso entre posiciones (1000).", "Las posiciones van de 1000 en 1000 para que el artículo 2 bis quepa entre el 2 y el 3 sin reescribir nada."),
 "Plan": ("clase", "Todo lo que sale de trocear una ley base y está listo para guardarse: identificadores, fecha de entrada en vigor, excepciones y unidades.", "Separar «preparar» de «guardar» permite rehacer las unidades originales cuando el aplicador reinicia una norma."),
 "_plan": ("función", "Lee la publicación, trocea el texto, calcula la entrada en vigor y sus excepciones; no escribe nada.", "Es la parte que puede fallar; si falla, no queda nada a medias."),
 "_insert_units": ("función", "Guarda cada unidad y su primera versión enlazada con la operación `create`.", "Lo usan la carga y el reinicio."),
 "reset_units": ("función", "Deja las unidades y versiones de una norma como recién cargadas, sin tocar las operaciones.", "Las versiones son datos derivados: se pueden borrar y rehacer siempre."),
 "Loaded": ("clase", "El resultado de cargar una ley: estado, identificador, número de unidades y avisos.", "Mismo patrón que la ingesta: un resultado por ley en vez de romper todo el proceso."),
 "load_norm": ("función", "Carga una ley base: trocea el texto, calcula la entrada en vigor, y guarda la norma, la operación `create`, todas las unidades y su primera versión. Si una disposición tiene fecha propia (excepción de la ley), crea una segunda operación `create` para ella.", "Cada versión apunta a la operación de la que sale; así, la fecha de cualquier unidad se puede rastrear hasta la frase del BOCM. Es idempotente."),
},
"verify.py": {
 "Constantes": ("constante", "La correspondencia entre nuestras normas y sus identificadores del BOE, y los ordinales («primera» = 1).", "Es lo único del BOE que el sistema conoce, y solo se usa para comprobar."),
 "normalize": ("función", "Deja un texto comparable: sin etiquetas ni comillas ni dobles espacios, en minúsculas.", "El BOE y el BOCM escriben lo mismo con pequeñas diferencias tipográficas."),
 "BoeNorm": ("clase", "Lo que sabemos de una norma según el BOE: fechas de versión, anotaciones de modificación y texto vigente.", "Se guarda en `data/boe/`, así las pruebas funcionan sin red."),
 "load_boe": ("función", "Lee los archivos del BOE de una norma y extrae sus versiones, sus anotaciones y el texto vigente.", "Las anotaciones del BOE las hace un tercero y pueden tener huecos: por eso son una comprobación, no la fuente."),
 "boe_targets": ("función", "Saca de una anotación del BOE («los arts. 14 y 20 y la disposición adicional 2.2») la lista de artículos y disposiciones tocados.", "Para poder compararla con lo que hemos extraído."),
 "our_target": ("función", "Convierte un destino nuestro («Ley 6/2016 › Artículo 13 › apartado 2») en el mismo formato: «A13».", "Misma forma, misma comparación."),
 "_flat": ("función", "Deja solo letras y números, en minúsculas y sin tildes.", "Compara las palabras e ignora cómo se maqueta. Las tildes se ignoran porque el BOE normaliza la ortografía («período» → «periodo»)."),
 "RE_REPEALED_LINE": ("constante", "Reconoce las líneas que solo dicen «(Derogado)».", "El BOE las conserva como marca y el BOCM no."),
 "boe_text": ("función", "Saca el texto legal de una versión del BOE, sin sus notas («Se modifica por…», «Téngase en cuenta…») ni las líneas «Derogado».", "Las notas son del BOE, no de la ley: contarlas daría falsas diferencias."),
 "SOURCE_DEFECTS": ("constante", "Defectos conocidos del propio XML del BOCM que no se pueden arreglar sin otra fuente.", "Se documentan, no se esconden: Ley 4/2012 art. 23, el texto tras un «<» se pierde."),
 "Divergence": ("clase", "Una diferencia con el BOE: norma, artículo, fecha, tipo (`known`, `source_defect`, `text`, `missing`) y detalle.", "Solo `text` y `missing` son fallos sin explicar."),
 "TextReport": ("clase", "El resultado de comparar el texto completo de una norma: cuántas comparaciones, cuántas idénticas y las diferencias.", ""),
 "boe_versions": ("función", "Lista cada artículo o disposición del BOE con la fecha de inicio y el texto de cada una de sus versiones.", "Cada versión del BOE es una fecha en la que comparar."),
 "first_difference": ("función", "Dónde empiezan a diferir dos textos, con un trozo de cada uno.", "Para entender una diferencia de un vistazo."),
 "_articles_under_review": ("función", "Artículos con alguna operación en revisión o saltada al aplicar.", "Una diferencia ahí ya está en la cola de revisión: es una divergencia conocida."),
 "verify_text": ("función", "Para cada artículo del BOE y cada versión suya, compara el texto completo con el que da `text_at` en esa fecha.", "La prueba más dura: 283 comparaciones. Hoy 270 idénticas, 1 esperada («Derogado») y 12 explicadas."),
 "NormReport": ("clase", "El resultado de la comprobación de una norma: fechas, artículos tocados y texto nuevo, nuestros y del BOE.", "Es lo que se enseña en la tabla de resultados."),
 "verify": ("función", "Para cada norma compara: (1) las fechas de cambio, (2) los artículos que cada fuente dice que se modificaron, (3) que el texto nuevo extraído esté tal cual en el texto vigente del BOE.", "Tres comprobaciones independientes. Hoy las 7 leyes salen ✓ en las tres."),
},
"apply.py": {
 "Constantes": ("constante", "Qué tipos de operación se reproducen (añadir, sustituir, suprimir, derogar), los sufijos «bis, ter, quater…» y la fecha lejana usada como «sin fin».", "Los sufijos permiten ordenar «2 bis» entre el 2 y el 3."),
 "Skip": ("clase", "Error especial: «esta operación no se puede aplicar con seguridad».", "No es un fallo del programa: se anota el motivo y se sigue con la siguiente. Es la forma de no adivinar."),
 "ApplyReport": ("clase", "Informe de aplicar una norma: cuántas operaciones se aplicaron y cuáles se saltaron, con el motivo.", "Alimenta la cola de revisión."),
 "_day_before": ("función", "El día anterior a una fecha.", "Una versión termina el día antes de que empiece la siguiente."),
 "_sort_key": ("función", "Clave de orden de una unidad nueva entre sus hermanas: artículo 2 < 2 bis < 3; apartado «Dos» = 2; letra a < b.", "Con ella se decide dónde se inserta lo añadido."),
 "Replay": ("clase", "El estado de una norma mientras se reproducen sus cambios: busca unidades, abre y cierra versiones, calcula posiciones y crea unidades nuevas.", "Todo vive en la base de datos, así que cada paso es una consulta o escritura y se puede deshacer si algo falla."),
 "Fragment": ("clase", "El texto nuevo de una operación ya troceado: la unidad y lo que cuelga de ella.", "Un artículo nuevo puede traer apartados y letras: hay que crear cada unidad."),
 "parse_fragment": ("función", "Trocea el texto nuevo y averigua cuál es la unidad que sustituye o se añade (un artículo, un apartado suelto…).", "Si el texto trae varias unidades para un solo destino, se salta: no se sabe cuál es."),
 "_set_subtree": ("función", "Sustituye el texto de una unidad y de sus hijas: lo que coincide se cambia, lo nuevo se añade y lo que ya no está se suprime.", "Sustituir un artículo entero sustituye también sus apartados."),
 "_add_subtree": ("función", "Crea una unidad nueva con todo lo que cuelga de ella.", "Una letra o un artículo añadido pueden traer sus propios apartados."),
 "_target_path": ("función", "Lee el destino guardado («Ley 6/2016 › Artículo 13 › apartado 2») como camino.", "Vuelve a entender lo que escribió el extractor."),
 "_do_replace": ("función", "Aplica «sustituir»: valida que el destino existe y que hay texto nuevo, y cambia la unidad.", "Antes de cambiar nada se comprueba el destino."),
 "_do_add": ("función", "Aplica «añadir»: busca el contenedor, comprueba que no existe ya y crea la unidad en su sitio.", "Si la instrucción no dice dónde (artículo 7 bis), va junto al artículo anterior."),
 "_provision_type": ("función", "Deduce si una disposición es adicional, transitoria, derogatoria o final por su nombre.", "Se guarda el tipo para poder ordenarlas y buscarlas."),
 "_do_remove": ("función", "Aplica «suprimir» y «derogar»: la unidad y lo que cuelga de ella terminan el día anterior a la fecha de efecto.", "No se borra nada: se cierra la versión, así sigue consultable en fechas anteriores."),
 "_apply_corrections": ("función", "Aplica las correcciones de numeración. Se resuelven todas contra el texto original y se aplican a la vez; si dos tocan la misma unidad, se saltan las dos.", "Cambian las versiones que ya existen (retroactivo), no crean una nueva. Si hay conflicto, no se sabe cuál manda."),
 "apply_norm": ("función", "Rehace las versiones de una norma: restablece el texto original, aplica las correcciones y reproduce el resto de operaciones por orden de fecha. Con `as_of` solo cuenta las publicaciones hasta ese día.", "Es repetible: da siempre el mismo resultado. Cada operación va en un punto de guardado: si falla, se deshace solo esa."),
 "apply_all": ("función", "Aplica todas las normas.", "Lo usa `bocm build`."),
 "Source": ("clase", "Una publicación de origen de un texto: qué publicación, qué operación y qué unidad.", "Es la «procedencia» que pide el caso."),
 "TextAt": ("clase", "El resultado de una consulta: el texto y sus fuentes.", ""),
 "_render": ("función", "Escribe una unidad con su etiqueta («2.  …», «a)  …», «Artículo 5.  Título»).", "El texto final se parece al de una ley."),
 "unit_text": ("función", "Texto de una unidad y de todo lo que cuelga de ella en una fecha, con sus fuentes y avisos. Devuelve nada si no estaba en vigor.", "Es la pieza que usan `text_at` y el visor: por unidad en vez de por nombre, así no hay ambigüedades."),
 "_text_from_db": ("función", "Busca el artículo en la fecha pedida y junta, en orden, las versiones vigentes ese día de él y de todo lo que cuelga.", "Cada versión aporta además sus operaciones: de ahí sale la procedencia."),
 "text_at": ("función", "La consulta del caso: texto de un artículo en una fecha. Con `as_of` rehace el cálculo en una copia en memoria con solo las publicaciones conocidas entonces.", "Dos tiempos: cuándo rige el texto y qué sabíamos. La base de datos real no se toca."),
},
"review.py": {
 "COLUMNS": ("constante", "Las columnas del CSV: tipo, norma, publicación, operación, destino, fecha, motivo e instrucción original.", "Todo lo necesario para decidir sin abrir nada más."),
 "Item": ("clase", "Un elemento de la cola: qué es, dónde está y por qué hay que mirarlo.", "El motivo es obligatorio: una duda sin explicar no sirve."),
 "build_queue": ("función", "Recorre las operaciones y recoge las que están en revisión o se saltaron al aplicar; añade las derogaciones genéricas y los defectos conocidos de la fuente.", "Las operaciones limpias no aparecen: la cola solo tiene trabajo humano."),
 "write_csv": ("función", "Guarda la cola en un CSV.", "Se puede abrir con una hoja de cálculo."),
},
"site.py": {
 "Constantes": ("constante", "Los tipos de unidad que cuentan como artículo o disposición, los nombres en español de cada tipo de norma y la ruta de la plantilla HTML.", "Los valores de la base de datos van en inglés; lo que ve el usuario, en español."),
 "_change_points": ("función", "Las fechas en las que cambia un artículo: el inicio de cada versión suya o de lo que cuelga de él, y el día siguiente al fin de cada una.", "Entre dos fechas de cambio el texto es el mismo, así que basta guardar una copia por punto."),
 "build_data": ("función", "Recorre las normas y sus artículos, calcula el texto en cada punto de cambio con `unit_text`, y añade fuentes, avisos y el estado (idéntico al BOE, por revisar, defecto de la fuente).", "El resultado es un diccionario que se incrusta en el HTML."),
 "write_viewer": ("función", "Mete los datos en la plantilla HTML y escribe un archivo único.", "Sin servidor ni dependencias: se puede abrir con doble clic o publicar en GitHub Pages."),
},
"export.py": {
 "STATUS": ("constante", "El nombre en español de cada estado de un artículo.", "Idéntico al BOE, por revisar, defecto del XML o automático."),
 "_markdown": ("función", "Escribe una norma en Markdown: cada artículo con su texto vigente, su estado, sus avisos y su historial de cambios con las publicaciones de origen.", "Se puede leer sin abrir nada más, también en GitHub."),
 "verification_rows": ("función", "Convierte todas las comprobaciones contra el BOE en filas de una tabla.", "Una fila por comprobación; las diferencias explicadas llevan su tipo."),
 "export": ("función", "Escribe JSON y Markdown por norma, `verification.csv` y `summary.json`.", "Las cifras del resumen salen de la base de datos, no están escritas a mano."),
},
"pipeline.py": {
 "Scope": ("clase", "El alcance: qué publicaciones son leyes base y cuáles son actos modificadores o correcciones.", "Está en `data/scope_ids.txt`, a la vista de todos."),
 "read_scope": ("función", "Lee `data/scope_ids.txt`: lo que va bajo el comentario «Leyes base» son bases; el resto, actos.", "Un archivo de texto sencillo que cualquiera puede revisar."),
 "BuildResult": ("clase", "Lo que devuelve la reconstrucción: resultados de ingesta, de carga y de extracción.", "Permite contar problemas en un solo sitio."),
 "build": ("función", "Reconstruye todo de cero: crea la BD, registra los XML (sin red), clasifica, carga las leyes base y extrae los actos por orden de fecha.", "Reproducibilidad: es el comando que demuestra que todo sale de los XML guardados."),
},
"classify.py": {
 "provisional_category": ("función", "Asigna una `category` provisional a partir del `doc_type`: `CORRECCIÓN`→`correction`; ley, decreto, decreto legislativo y orden→`new`; el resto→`ignore`.", "Es un apaño temporal: no distingue norma nueva de modificación (una ley ómnibus es las dos cosas). El clasificador real, que lee título y texto, lo sustituirá."),
 "_iso": ("función", "Cambia las fechas del XML de `2012/06/15` a `2012-06-15`.", "El formato ISO se ordena bien como texto y es el que usamos en toda la base de datos."),
 "_clean_title": ("función", "Quita el prefijo que el BOCM antepone al título («Ley – Ley 2/2012…» pasa a «Ley 2/2012…») cuando coincide con el tipo.", "Deja el título tal como lo conoce un abogado. Si el prefijo no coincide con el tipo, no se toca para no dañar títulos reales."),
 "Classified": ("clase", "El resultado de clasificar una publicación: su identificador, la categoría asignada (o `None`) y un mensaje de error.", "Igual que en la ingesta, se devuelve un resultado por publicación en vez de romper todo el proceso."),
 "classify": ("función", "Busca las publicaciones ingeridas que aún no tienen fila en `publication`, relee su XML, comprueba que la huella no ha cambiado y las inserta con su categoría.", "Separar clasificar de ingerir significa que se puede mejorar el clasificador y volver a ejecutarlo sin descargar nada. Es idempotente: lo que ya está clasificado no se vuelve a tocar."),
},
"cli.py": {
 "app": ("constante", "La aplicación `typer`: el objeto al que se enganchan los comandos.", "`pyproject.toml` apunta el comando `bocm` a este objeto."),
 "main": ("función", "Callback vacío que fuerza a `typer` a tratar `inspect`, `init-db` e `ingest` como subcomandos.", "Sin él, con un solo comando `typer` lo convertiría en el comando principal y `bocm ingest` no existiría como tal."),
 "inspect": ("comando", "`bocm inspect`: lista las publicaciones XML de una carpeta con id, rango, fecha, tamaño y título.", "Herramienta de comprobación rápida: no usa la base de datos, solo lee los archivos."),
 "init_db": ("comando", "`bocm init-db`: crea `data/consolidation.db` con sus tablas y las lista. Con `--overwrite` la recrea.", "Delega en `db.init_db`; este comando solo se ocupa de los argumentos y de mostrar el mensaje."),
 "_read_ids": ("función", "Lee un archivo de identificadores, uno por línea, ignorando los comentarios que empiezan por `#`.", "Permite comentar cada identificador con el nombre de su ley en `data/scope_ids.txt`."),
 "classify_cmd": ("comando", "`bocm classify`: clasifica las publicaciones ingeridas que aún no están en `publication` e imprime la categoría de cada una.", "Es un comando aparte de `ingest` para poder repetir la clasificación (por ejemplo, con un clasificador mejor) sin volver a descargar nada."),
 "load_cmd": ("comando", "`bocm load ID…`: trocea una ley base y guarda su norma, sus unidades y su primera versión.", "Es un comando aparte para poder trocear una ley concreta mientras se desarrolla."),
 "extract_cmd": ("comando", "`bocm extract ID…`: lee las instrucciones de un acto modificador y las guarda en `operation`, con un informe de lo que entendió y lo que no.", "Imprime cada operación y cada instrucción sin entender: sirve para depurar."),
 "apply_cmd": ("comando", "`bocm apply`: reproduce las operaciones sobre cada norma, rehace sus versiones e informa de lo que tuvo que saltarse y por qué.", "Se puede ejecutar de nuevo sin riesgo: las versiones son datos derivados y se rehacen siempre igual."),
 "text_cmd": ("comando", "`bocm text \"Ley 6/2016\" 13 2023-04-16`: muestra el texto en vigor de un artículo en una fecha y las publicaciones de las que sale. Con `--as-of` solo usa publicaciones hasta ese día.", "Es la pregunta del caso hecha comando."),
 "review_cmd": ("comando", "`bocm review`: escribe la cola de revisión en `results/review_queue.csv` y cuenta los elementos por tipo.", "`bocm build` también la escribe."),
 "site_cmd": ("comando", "`bocm site`: genera `results/viewer/index.html`, el visor que se abre en el navegador.", "`bocm build` también lo genera."),
 "export_cmd": ("comando", "`bocm export`: escribe `results/` (JSON y Markdown por norma, verification.csv y summary.json).", "`bocm build` también lo hace."),
 "build_cmd": ("comando", "`bocm build`: reconstruye toda la base de datos desde los XML guardados, en un solo paso.", "El comando que usaría un revisor para reproducir los resultados."),
 "verify_cmd": ("comando", "`bocm verify`: compara con el BOE (fechas, artículos y texto) y muestra ✓ o ✗ por ley.", "Sale con error si algo no coincide: se puede usar en una integración continua."),
 "ingest_cmd": ("comando", "`bocm ingest`: obtiene la lista de identificadores (argumentos o archivo), crea la base de datos si hace falta, elige descarga con pausa o modo sin red, llama a `ingest()` e imprime el resumen.", "Si alguna publicación falla, termina con código de salida 1, para que un script o un CI detecte el problema."),
},
}

# Pasos línea a línea de las funciones clave
STEPS = {
 ("ingest.py", "ingest_one"): [
  "Construye la URL y la ruta del archivo (`data/raw/<id>.xml`).",
  "Si el archivo ya existe en disco, lo lee. Si no, y estamos en modo sin red, devuelve `missing`; si hay red, lo descarga y marca `downloaded = True`.",
  "Parsea el XML solo para validarlo: si no es un documento del BOCM, devuelve `error`. Si el identificador del XML no coincide con el pedido, también.",
  "Calcula el SHA-256 de los bytes exactos.",
  "Busca la publicación en `ingested_publication`. Si existe con otra huella, devuelve `changed` y no toca nada.",
  "Solo ahora, si era una descarga nueva, guarda el archivo en disco (de forma atómica).",
  "Si no estaba registrada, inserta una fila con archivo, huella y fecha de descarga.",
  "Actualiza el manifiesto y devuelve el estado: `unchanged` (ya estaba), `downloaded` o `registered`."],
 ("extract.py", "extract"): [
  "Comprueba que la publicación está clasificada y que no se ha extraído ya (idempotente). Si es una corrección de errores, se va a `_extract_correction`.",
  "Trocea el acto con `split_norm`, como si fuera una ley.",
  "Para cada unidad, separa su texto en párrafos y citas (`segments`) y busca los párrafos con verbo de modificación.",
  "Averigua de qué norma habla: la frase, el título del artículo o la última norma citada. Si no es una de nuestras normas, la cuenta como fuera de alcance.",
  "Entiende el destino con `parse_targets` («apartado 2 del artículo 13» y qué verbo le afecta).",
  "Saca el texto nuevo de la cita que sigue (`pick_from_fragment`) y calcula la fecha con `effect_for`.",
  "Comprueba en la base que el destino existe. Si algo no cuadra, lo guarda igualmente como `pending_review` con una nota.",
  "Guarda una operación por cada destino y devuelve el informe."],
 ("split.py", "split_norm"): [
  "Limpia el texto (`_clean`) y busca dónde empieza la parte dispositiva (`_body_start`).",
  "Por cada línea, mira si estamos dentro de una cita (`advance_quotes`). Dentro de una cita no se trocea.",
  "Si la línea es un capítulo, título o sección, ajusta el nivel de los encabezados abiertos.",
  "Si es un artículo, una disposición o un anexo, abre una unidad nueva; la línea siguiente suele ser su título.",
  "Si es un apartado o una letra y cumple la secuencia (1, 2, 3… / a, b, c…), crea la unidad hija.",
  "Cualquier otra línea es texto de la unidad que está abierta."],
 ("refs.py", "parse_targets"): [
  "Encuentra todas las menciones de la frase y sus verbos.",
  "Cada mención busca hacia delante la siguiente de nivel superior: ese es su contenedor.",
  "Las divisiones («al Capítulo II») que van antes también pueden ser el contenedor de lo que se añade.",
  "Los destinos son las menciones que no contienen a ninguna otra.",
  "A cada destino se le asigna el verbo más cercano que lo precede (o el que lo sigue, en pasiva)."],
 ("classify.py", "classify"): [
  "Busca las filas de `ingested_publication` que no tienen fila en `publication`.",
  "Lee el archivo guardado; si no se puede leer, anota el error y sigue con la siguiente.",
  "Recalcula la huella y la compara con la guardada; si no coincide, anota el error (el archivo se ha modificado).",
  "Parsea el XML y decide la categoría.",
  "Inserta la fila en `publication` con tipo, fechas, título y categoría."],
 ("ingest.py", "PoliteFetcher"): [
  "Al crearla guarda el cliente HTTP con el User-Agent, la pausa mínima y un reloj sustituible.",
  "Al llamarla, si ya hizo una petición antes, calcula cuánto falta para cumplir los 10 s y espera esa diferencia.",
  "Hace la petición `GET`. Si hay un error de red, lanza `FetchError`.",
  "Pase lo que pase, apunta la hora de esta petición (bloque `finally`).",
  "Si la respuesta no es 200, lanza `FetchError`; si lo es, devuelve los bytes."],
 ("xmlio.py", "parse_publicacion"): [
  "Parsea los bytes con el parser seguro; un XML mal formado se convierte en `ValueError`.",
  "Comprueba que la raíz es `<documento>` y que existe `<identificador>`.",
  "Junta todo el texto de la etiqueta `<texto>` (que es texto plano, sin etiquetas de artículo).",
  "Construye y devuelve la `Publicacion`."],
 ("cli.py", "ingest_cmd"): [
  "Si no das identificadores, los lee de `data/scope_ids.txt`.",
  "Crea la base de datos si no existe.",
  "Si usas `--offline` no crea descargador (`fetch = None`); si no, crea un `PoliteFetcher`.",
  "Llama a `ingest.ingest()` y recoge los resultados.",
  "Imprime una línea por publicación y un resumen, y sale con código 1 si hubo problemas."],
}

# Recorrido de un dato: (archivo, parte, título corto, explicación)
FLOW_INGEST = [
 ("cli.py", "ingest_cmd", "Escribes el comando", "`bocm ingest` lee la lista de identificadores, crea la base de datos y prepara el descargador."),
 ("db.py", "init_db", "Se asegura la base de datos", "Si `data/consolidation.db` no existe, la crea con sus tablas y reglas. Si existe, no la toca."),
 ("ingest.py", "ingest", "Recorre los identificadores", "Carga el manifiesto, procesa cada identificador una vez y guarda el manifiesto al final."),
 ("ingest.py", "xml_url", "Construye la URL", "`BOCM-20120615-1` se convierte en la URL exacta del XML en bocm.es."),
 ("ingest.py", "PoliteFetcher", "Descarga (si falta)", "Si el XML no está en `data/raw/`, lo pide con una pausa de 10 s desde la petición anterior."),
 ("xmlio.py", "parse_publicacion", "Valida el XML", "Comprueba que es un documento del BOCM con el identificador esperado."),
 ("ingest.py", "ingest_one", "Compara la huella", "Calcula el SHA-256 y lo compara con la base de datos: mismo, igual; distinto, `changed` y no se toca."),
 ("db.py", "table ingested_publication", "Se registra archivo + huella", "Se inserta la fila en `ingested_publication`. Aquí acaba la ingesta: no se ha interpretado nada del contenido."),
 ("cli.py", "classify_cmd", "Ejecutas la clasificación", "`bocm classify` busca lo ingerido que aún no se ha clasificado."),
 ("classify.py", "classify", "Se lee y se clasifica", "Relee cada XML guardado, comprueba su huella, extrae tipo, fechas y título y decide la categoría."),
 ("db.py", "table publication", "Se registra la publicación", "Se inserta la fila en `publication`; la base de datos rechaza categorías no permitidas."),
]

FLOW_EXTRACT = [
 ("cli.py", "load_cmd", "Cargas una ley base", "`bocm load BOCM-20120615-1` pide cargar la Ley 2/2012."),
 ("load.py", "load_norm", "Se prepara la carga", "Lee el XML guardado y saca «Ley 2/2012» del título."),
 ("split.py", "split_norm", "Se trocea la ley", "El texto plano se convierte en un árbol: capítulos, artículos, apartados, letras, disposiciones."),
 ("effect.py", "effect_for", "Se calcula la entrada en vigor", "La disposición final séptima dice «al mes de su publicación»: 15 de junio + 1 mes = 15 de julio de 2012."),
 ("load.py", "load_norm", "Se guarda todo", "La norma, la operación `create`, las 64 unidades y la primera versión de cada una, todas con valid_from 2012-07-15."),
 ("cli.py", "extract_cmd", "Lees un acto modificador", "`bocm extract BOCM-20121229-2` pide leer la Ley 8/2012."),
 ("extract.py", "segments", "Separa frases y citas", "En el artículo 13: la frase «Se adiciona al Capítulo II de la Ley 2/2012…» y la cita «Artículo 2 bis. Licencias urbanísticas…»."),
 ("refs.py", "parse_targets", "Entiende el destino", "Capítulo II › Artículo 2 bis, con el verbo «adiciona»: operación `add`."),
 ("effect.py", "effect_for", "Calcula desde cuándo rige", "La Ley 8/2012 entra en vigor «el día 1 de enero de 2013» y ninguna excepción cita el artículo 13."),
 ("extract.py", "find_unit", "Comprueba que el destino existe", "El Capítulo II existe en la Ley 2/2012 y el 2 bis aún no: todo cuadra."),
 ("extract.py", "extract", "Guarda la operación", "Una fila en `operation`: add, desde 2013-01-01, con la frase original y el texto nuevo."),
 ("verify.py", "verify", "Se contrasta con el BOE", "El BOE dice que la Ley 2/2012 cambia el 2012-07-15 y el 2013-01-01, y que se añadió el art. 2 bis: coincide."),
]

def seg(src, node):
    start = min([node.lineno] + [d.lineno for d in getattr(node, "decorator_list", [])])
    return start, node.end_lineno, "\n".join(src.splitlines()[start - 1:node.end_lineno])

def sql_parts():
    text = dbmod.SCHEMA.strip("\n")
    blocks, cur = [], []
    for line in text.splitlines():
        if line.startswith("CREATE ") and (not cur or not all(l.startswith("--") or not l.strip() for l in cur)):
            blocks.append("\n".join(cur).strip("\n")); cur = []
        cur.append(line)
    blocks.append("\n".join(cur).strip("\n"))
    blocks = [b for b in blocks if b.strip()]
    parts, idx, trg_base, trg_ov = [], [], [], []
    for b in blocks:
        m = re.search(r"CREATE (TABLE|INDEX|TRIGGER) (\w+)", b)
        kind, name = m.group(1), m.group(2)
        if kind == "TABLE": parts.append(("table " + name, b))
        elif kind == "INDEX": idx.append(b)
        elif name.startswith("norm_base"): trg_base.append(b)
        else: trg_ov.append(b)
    parts.append(("índices", "\n".join(idx)))
    parts.append(("regla: base de la norma", "\n\n".join(trg_base)))
    parts.append(("regla: sin solapes", "\n\n".join(trg_ov)))
    return parts

def main():
    files = []
    deps = {}
    for fname in ORDER:
        src = (SRC / fname).read_text()
        tree = ast.parse(src)
        found = set()
        for n in ast.walk(tree):
            if isinstance(n, ast.ImportFrom) and n.level == 1:
                if n.module:
                    found.add(n.module + ".py")           # from .xmlio import ...
                else:
                    found.update(a.name + ".py" for a in n.names)  # from . import db
        deps[fname] = sorted(found)
        parts, consts = [], []
        for node in tree.body:
            if isinstance(node, (ast.FunctionDef, ast.ClassDef)):
                name = node.name
                if name not in E[fname]:
                    raise SystemExit(f"Falta la explicación de {fname}:{name} en gen_code.py")
                s, e, code = seg(src, node)
                kind, what, why = E[fname][name]
                parts.append(dict(name=name, kind=kind, lines=[s, e], code=code, what=what, why=why, steps=STEPS.get((fname, name), [])))
            elif isinstance(node, (ast.Assign, ast.AnnAssign)):
                tg = node.targets[0] if isinstance(node, ast.Assign) else node.target
                nm = getattr(tg, "id", None)
                if nm in ("SCHEMA",): continue
                s, e, code = seg(src, node)
                if nm in E[fname]:
                    kind, what, why = E[fname][nm]
                    parts.append(dict(name=nm, kind=kind, lines=[s, e], code=code, what=what, why=why, steps=[]))
                else:
                    consts.append((s, e, code))
        if consts:
            kind, what, why = E[fname]["Constantes"]
            parts.insert(0, dict(name="Constantes", kind=kind, lines=[consts[0][0], consts[-1][1]],
                                 code="\n".join(c[2] for c in consts), what=what, why=why, steps=[]))
        if fname == "db.py":
            for name, code in sql_parts():
                kind, what, why = E[fname][name]
                parts.append(dict(name=name, kind=kind, lines=None, code=code, what=what, why=why, steps=[]))
        known = {p["name"] for p in parts}
        for k in E[fname]:
            if k not in known:
                raise SystemExit(f"Explicación sobrante {fname}:{k} (¿se renombró algo?)")
        meta = FILES[fname]
        files.append(dict(file=fname, role=meta["role"], one=meta["one"], purpose=meta["purpose"],
                          lines=len(src.splitlines()), deps=deps[fname], parts=parts))
    for f in files:
        f["usedBy"] = [g["file"] for g in files if f["file"] in g["deps"]]
    for fl in FLOW_INGEST + FLOW_EXTRACT:
        assert any(f["file"] == fl[0] and any(p["name"] == fl[1] for p in f["parts"]) for f in files), fl
    mk = lambda fl: [dict(file=a, part=b, title=c, text=d) for a, b, c, d in fl]
    data = dict(files=files, flows=[dict(id="ingest", title="Ingesta y clasificación", steps=mk(FLOW_INGEST)),
                                    dict(id="extract", title="Trocear y extraer", steps=mk(FLOW_EXTRACT))])
    OUT.write_text("// Generado por gen_code.py a partir de src/bocm_consol/. No editar a mano.\nwindow.CODE = " +
                   json.dumps(data, ensure_ascii=False, indent=1) + ";\n")
    print("OK", OUT, sum(len(f["parts"]) for f in files), "partes en", len(files), "archivos")

main()
