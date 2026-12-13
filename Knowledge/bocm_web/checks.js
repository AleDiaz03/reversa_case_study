// Puntos de control. q = pregunta, o = opciones, c = índice correcto, ok = explicación de la correcta, no = por qué falla cada opción (índice -> texto)
window.CHECKS = {
sr:[
 {q:"Una instrucción dice «se suprimen los puntos 1, 2 y 3» pero el texto del BOCM no numera esos puntos. ¿Qué hace el sistema?",o:["Elimina las tres primeras líneas del apartado","Lo guarda en revisión con una nota explicando por qué","Consulta el BOE para saber cuáles son","Lo ignora"],c:1,ok:"Nunca se adivina: la operación queda como pending_review con su nota. El BOE solo comprueba, no produce.",no:{0:"Eso sería adivinar: sin numeración no se sabe qué líneas son.",2:"El BOE no puede usarse para producir resultados, solo para comprobarlos.",3:"Ignorarla perdería un cambio real; todo acaba en alguna cuenta del informe."}},
 {q:"¿Por qué la Ley 11/2022 tiene 216 instrucciones «fuera de alcance»?",o:["Porque falló la lectura","Porque modifica muchas leyes que no están entre las 7 del prototipo","Porque son derogaciones genéricas","Porque no tienen fecha"],c:1,ok:"Es una ley ómnibus: toca muchas normas. Solo importan las que apuntan a nuestras 7 leyes; el resto se cuenta aparte para no perder nada en silencio.",no:{0:"La lectura no falló: 0 instrucciones sin entender.",2:"Las derogaciones genéricas se cuentan en otra cuenta.",3:"Las fechas no tienen que ver con esta cuenta."}}
],
sc:[
 {q:"Quieres añadir un nuevo tipo de operación, por ejemplo «move». ¿Dónde lo escribes?",o:["En db.py, dentro del SQL de la tabla operation","En enums.py, en la clase OpType","En cli.py, en el comando ingest","En xmlio.py, en la clase Publicacion"],c:1,
  ok:"Los valores permitidos viven solo en enums.py. db.py los lee para generar la restricción CHECK de la tabla, así que al añadirlo en OpType la base de datos lo admite sin tocar nada más (en una base de datos nueva; una ya creada habría que recrearla).",
  no:["Ahí no se escriben a mano: el SQL se genera a partir de enums.py con la función _in(). Si lo escribieras aquí, tendrías dos listas que pueden desincronizarse.","","cli.py solo recibe órdenes de la terminal; no conoce los valores de las columnas.","Publicacion solo lleva los datos que sacamos de un XML; no tiene operaciones."]},
 {q:"Ejecutas «bocm ingest» dos veces seguidas sin cambiar nada. ¿Qué ocurre la segunda vez?",o:["Se duplican las 15 filas de ingested_publication","Se vuelven a descargar los 15 XML","Cada publicación sale como unchanged y no cambia nada","Falla porque la base de datos ya existe"],c:2,
  ok:"ingest_one() comprueba si el archivo ya está en disco y si la publicación ya está en ingested_publication con la misma huella SHA-256. Si coincide, devuelve unchanged y no toca nada: eso es ser idempotente.",
  no:["La clave primaria pub_id lo impediría, y además el código mira si ya existe antes de insertar.","Si el archivo está en data/raw/, no se descarga: se lee de disco.","","init_db() es idempotente: si el archivo existe y no pides overwrite, no hace nada."]},
 {q:"El BOCM devuelve una página HTML de error en lugar de un XML. ¿Qué evita que acabe guardada como si fuera una publicación?",o:["El User-Agent del descargador","La pausa de 10 segundos","parse_publicacion rechaza lo que no sea un <documento> con <identificador>","El trigger de la tabla norm"],c:2,
  ok:"Antes de guardar o registrar nada, ingest_one() pasa los bytes por parse_publicacion(). Una página de error no tiene la raíz <documento>, así que lanza ValueError y el resultado es error: no se escribe el archivo ni se inserta la fila.",
  no:["El User-Agent solo identifica nuestro programa ante el BOCM.","La pausa evita saturar al servidor; no valida el contenido.","","Ese trigger comprueba que la base de una norma sea una publicación new o restated_text; no interviene en la ingesta, que ni siquiera clasifica."]}
],
sp:[
 {q:"Ya tienes descargada la Ley de Parques original (sin cambios). ¿Qué fase te permite ya responder «¿qué decía el artículo 2 el 15-4-2020?» sin haber mirado ningún acto modificador?",o:["La fase de extraer operaciones","La fase de leer la estructura de la ley original","La verificación con el BOE","La cola de revisión"],c:1,
  ok:"Al leer la estructura sacas los artículos de la ley base y los guardas como versiones con su fecha de entrada en vigor. Con eso ya puedes consultar cualquier fecha de una ley sin cambios. Por eso se construye primero: es la primera rebanada que funciona de principio a fin.",
  no:["Extraer operaciones trabaja sobre los actos que modifican; no hace falta para una ley que aún no ha sido modificada.","","El BOE sirve para comprobar el resultado, no para producirlo; además se usa al final.","La cola de revisión recoge lo dudoso; no produce texto."]},
 {q:"El extractor lee «Se añade un artículo 2 bis…» y produce una fila AÑADIR / art. 2 bis / texto / fecha. ¿Qué fase la convierte en una versión nueva del artículo?",o:["Descargar","Clasificar","Aplicar (reproducir las operaciones)","Consultar"],c:2,
  ok:"Extraer solo describe el cambio (es una «instrucción estructurada»). Quien lo ejecuta es el aplicador: toma la versión vigente, aplica la operación en orden de fechas y guarda una versión nueva con su fecha de inicio y su procedencia.",
  no:["Descargar solo trae los archivos del BOCM.","Clasificar decide de qué tipo es la publicación (norma nueva, modificación, corrección…), no cambia ningún texto.","","Consultar solo lee lo ya guardado."]},
 {q:"¿Para qué se usa el BOE en tu prototipo?",o:["Para obtener el texto de las leyes cuando el BOCM falla","Para comprobar, al final, que tu texto consolidado coincide con el suyo","Para descargar las correcciones de errores","Para averiguar la fecha de entrada en vigor"],c:1,
  ok:"El caso dice que la fuente única es el BOCM. El BOE solo sirve de «solucionario»: comparas tus versiones con las suyas, cuentas aciertos y explicas cada diferencia. Si lo usaras para producir, incumplirías el caso.",
  no:["Eso rompe la regla: el texto debe salir solo del BOCM.","","Las correcciones también las publica el BOCM; esa es nuestra fuente.","La fecha de efecto se lee en el propio BOCM (disposición final)."]},
 {q:"En la base de datos, ¿por qué el artículo 2 bis de la Ley 2/2012 tiene valid_from = 2013-01-01 si la Ley 8/2012 que lo añade se publicó el 29-12-2012?",o:["Porque el BOCM se retrasó en publicarla","Porque la disposición final de la Ley 8/2012 dice que entra en vigor el 1 de enero de 2013","Porque 1 de enero es siempre la fecha de entrada en vigor","Porque es la fecha_disposicion de la norma"],c:1,
  ok:"Publicar y entrar en vigor son cosas distintas. El acto dice cuándo rige cada parte (aquí, en su disposición final tercera). Por eso guardamos por separado date_published y valid_from: si las mezcláramos, responderíamos mal a «qué decía el artículo el 30 de diciembre».",
  no:["No hay retraso: el BOCM publicó el 29-12-2012, un día después de la firma.","","No existe una fecha fija: cada norma establece la suya («al día siguiente», «a los tres meses», una fecha concreta…).","La date_signed es cuándo se firma la norma (28-12-2012), no cuándo entra en vigor."]}
],
s1:[
 {q:"¿Qué es una «publicación» del BOCM?",o:["Todo el boletín de un día","Un documento individual dentro del boletín (una ley, un anuncio, un nombramiento...)","Solo las leyes","Una norma ya consolidada"],c:1,
  ok:"Un boletín es como el periódico de un día; dentro hay muchos documentos separados y cada uno es una publicación con su propio ID (por ejemplo BOCM-20261110-1). Tu sistema trabaja publicación por publicación.",
  no:["Eso es el boletín, la «edición» completa. Un boletín contiene unas 70 publicaciones.","","Las leyes son solo un tipo de publicación; hay también decretos, anuncios, nombramientos, avisos de juzgados...","El BOCM no consolida nada: solo publica documentos tal y como se aprueban. Consolidar es tu trabajo."]},
 {q:"Un boletín trae unas 70 publicaciones. ¿Cuántas son normas generales (leyes, decretos, órdenes)?",o:["Casi todas","Más o menos la mitad","Menos del 1 % (entre 40 y 100 al año, sobre unas 20.000)","Ninguna: las normas no se publican en el BOCM"],c:2,
  ok:"La auditoría contó unas 20.000 publicaciones al año y solo 40–100 normas generales (0,2–0,4 %). El resto son nombramientos, anuncios, contratos, avisos de juzgados... Por eso el primer paso del sistema es filtrar.",
  no:["Al contrario: la inmensa mayoría son anuncios y avisos sin efecto sobre las leyes.","Aún sería muchísimo. La realidad es mucho menor.","","Sí se publican; el BOCM es justamente donde nacen."]},
 {q:"¿Qué identifica el código BOCM-20261110-1?",o:["La norma «Ley 8/2026»","La publicación: salió el 10-11-2026 y fue la nº 1 de ese día","El número de boletín del año","El número de artículo modificado"],c:1,
  ok:"BOCM = el diario; 20261110 = año-mes-día de publicación (10 de noviembre de 2026); 1 = posición dentro de ese día. Identifica el DOCUMENTO publicado. La norma tiene su propio nombre (Ley 8/2026) y su propio identificador ELI.",
  no:["La norma se llama «Ley 8/2026». El código identifica dónde y cuándo se publicó, no la norma en sí.","","El número de boletín del año es otro dato (p. ej. 270).","No tiene nada que ver con artículos."]},
 {q:"Es domingo y no encuentras boletín. ¿Qué debe hacer tu sistema?",o:["Lanzar un error y avisar","No pasa nada: no hay boletín los domingos (ni en algunos festivos); espera al siguiente","Reprocesar el sábado","Inventar un boletín vacío"],c:1,
  ok:"El BOCM se publica de lunes a sábado (con alguna excepción). Un día sin boletín es normal. Lo que SÍ debe hacer tu sistema es poder «ponerse al día» si un día laborable falla la descarga.",
  no:["Los domingos es normal. Avisar solo si falta un día en que debía haber boletín.","","Reprocesarlo no aportaría nada nuevo.","No tiene sentido crear datos que no existen."]}
],
s2:[
 {q:"Título: «Ley 8/2026, de 4 de noviembre, por la que se modifica la Ley 1/1999, de Ordenación del Turismo». ¿Cuál es la norma que se va a modificar?",o:["Ley 8/2026","Ley 1/1999","El 4 de noviembre","Ordenación del Turismo (sin número)"],c:1,
  ok:"Lo que va después de «por la que se modifica» es la norma objetivo: Ley 1/1999. La Ley 8/2026 es el acto que modifica (el «mensajero» del cambio). Leer bien el título te da ya el 10 % de la solución.",
  no:["Es el acto que modifica, no la norma modificada.","","Es la fecha en que se firmó el acto modificador.","El nombre sin número es ambiguo; el número/año (1/1999) es lo que identifica la norma."]},
 {q:"Un decreto afirma que «modifica el artículo 5 de la Ley 2/2003». ¿Qué deberías pensar?",o:["Es normal: los decretos pueden cambiar leyes","Es raro: una norma de rango inferior normalmente no puede modificar una ley; hay que revisarlo","Es un error de lectura: seguro","Que la ley en realidad es un decreto"],c:1,
  ok:"Por jerarquía, una norma solo cambia otra de su mismo rango o inferior. Un decreto «normal» no puede cambiar una ley. Excepción: un decreto legislativo sí tiene fuerza de ley. Para tu sistema, es una señal para marcar «revisar» en vez de aplicar a ciegas.",
  no:["No: un decreto está por debajo de una ley.","","No es seguro que sea un error: podría ser un decreto legislativo, que tiene rango de ley.","No hay motivo para pensarlo."]},
 {q:"¿Quién aprueba una ordenanza?",o:["La Asamblea de Madrid","El Consejo de Gobierno","Un ayuntamiento","Cada consejero"],c:2,
  ok:"Una ordenanza es una norma local: la aprueba el pleno del ayuntamiento y solo vale en su municipio. La Asamblea aprueba leyes, el Consejo de Gobierno decretos y un consejero órdenes.",
  no:["Eso son las leyes.","Eso son los decretos.","","Eso son las órdenes."]}
],
s3:[
 {q:"¿Cuál es la «dirección» de «la letra b) del apartado 2 del artículo 2»?",o:["Artículo 2 › letra b)","Artículo 2 › apartado 2 › letra b)","Apartado 2 › artículo 2 › letra b)","Letra b) › apartado 2"],c:1,
  ok:"Se escribe de lo más grande a lo más pequeño: artículo › apartado › letra. Así apuntan los cambios. Para tu sistema, cada pieza necesita poder localizarse con una dirección así.",
  no:["Falta el apartado intermedio: la letra b) está dentro de un apartado.","","El orden está al revés: el artículo contiene el apartado, no al revés.","Falta el artículo, que es el contenedor principal."]},
 {q:"¿Qué es el «Artículo 12 bis»?",o:["Una copia del 12","Un artículo añadido después, que se coloca entre el 12 y el 13 sin tener que renumerar los demás","Un artículo derogado","El segundo apartado del 12"],c:1,
  ok:"bis significa «otra vez»: es el truco legal para insertar un artículo nuevo sin cambiar el número de los demás. Si hay más: ter, quáter... Implica que un artículo puede no existir en la ley original y aparecer más tarde.",
  no:["No es una copia, es un contenido distinto.","","Un artículo derogado conserva su número y se marca como derogado.","Un apartado se escribiría «12.2»."]},
 {q:"Necesitas saber cuándo empieza a aplicarse una ley. ¿Dónde lo buscas?",o:["En el preámbulo","En el título","En una disposición final llamada «Entrada en vigor»","En el número de inserción"],c:2,
  ok:"La entrada en vigor está casi siempre en una disposición final («entrará en vigor al día siguiente de su publicación»). Está escrita en texto libre, así que hay que leerla; no hay campo estructurado para ello.",
  no:["El preámbulo es la introducción: no fija fechas.","El título no dice cuándo empieza.","","Es solo un código de identificación."]},
 {q:"Un preámbulo dice «se suprime la obligación de...». ¿Debes aplicar eso como un cambio?",o:["Sí, es una instrucción","No: el preámbulo solo explica; los cambios reales están en los artículos","Solo si lleva comillas","Solo si es una ley"],c:1,
  ok:"El preámbulo cuenta el porqué, a menudo con verbos de cambio («se incorporan», «se suprime») que describen lo que hace el articulado. Los cambios reales están en el articulado. Si analizas el preámbulo, duplicas o inventas cambios.",
  no:["Las instrucciones vinculantes están en el articulado.","","Las comillas no cambian la naturaleza del preámbulo.","Aplica a cualquier tipo de norma."]}
],
s4:[
 {q:"Un decreto de la sección I.A se titula «por el que se aprueba la oferta de empleo público». ¿Lo consolidas?",o:["Sí, está en I.A y es un decreto","No: no modifica el texto de ninguna norma; es una decisión puntual","Sí, pero solo si tiene artículos","Depende del día de la semana"],c:1,
  ok:"Estar en I.A y llamarse «decreto» no basta. Una oferta de empleo público es una decisión puntual: no crea una regla general ni cambia otra. Por eso conviene mirar el contenido además de la etiqueta.",
  no:["La sección y el rango son pistas, no pruebas.","","Tener artículos no lo convierte en norma general.","No tiene sentido."]},
 {q:"Una «corrección de errores» ¿es una modificación?",o:["Sí, igual que cualquier modificación","No: no cambia la ley, repara un error de lo ya publicado, como si siempre hubiera estado bien","Sí, pero solo si cambia números","No, se ignora siempre"],c:1,
  ok:"Una modificación cambia la ley a partir de una fecha. Una corrección dice «hubo un error de copia»; el texto correcto es el que se quería publicar desde el principio. Por eso se aplica con efecto retroactivo y no se ignora.",
  no:["Son distintas: una cambia el futuro, la otra arregla el pasado.","","El tipo de error no cambia su naturaleza.","Si se ignorase, el consolidado quedaría con el error."]},
 {q:"El BOCM publica «aprobado inicialmente» una ordenanza, con 30 días de información pública y sin el texto. ¿Qué haces?",o:["La consolidas con lo poco que hay","No hay texto que consolidar todavía: lo anotas y esperas la aprobación definitiva con el texto íntegro","La descartas para siempre","Buscas el texto en otra web y lo usas"],c:1,
  ok:"Un aviso inicial no trae el texto. Tampoco es definitivo, porque puede cambiar tras las alegaciones. Anótalo como «pendiente». Y recuerda la regla del caso: el BOCM es tu única fuente para producir el texto; otras webs solo para comprobar.",
  no:["No hay nada que consolidar sin texto.","","Más tarde puede aparecer el texto definitivo.","Prohibido por el enunciado: otras fuentes solo comprueban."]}
],
s5:[
 {q:"«Se suprime la letra b) del apartado 3 del artículo 12.» ¿Qué acción es?",o:["Sustituir","Añadir","Suprimir (borrar)","Renumerar"],c:2,
  ok:"«Se suprime» = quitar. El objetivo es artículo 12 › apartado 3 › letra b). No lleva texto nuevo entre comillas porque no hay nada que poner.",
  no:["Sustituir llevaría un texto nuevo entre « ».","Añadir usaría «se añade».","","Renumerar cambia números, no quita texto."]},
 {q:"Una modificación contiene «Uno.», «Dos.» y «Tres.». ¿Cuántas instrucciones son?",o:["Una sola","Tres, una por cada «Uno/Dos/Tres»","Depende del número de artículos","No se puede saber"],c:1,
  ok:"Cada ordinal («Uno.», «Dos.»...) es un cambio independiente, con su propio objetivo y acción. La Ley 8/2026 tiene 27 apartados: 27 cambios dentro de un solo «artículo único».",
  no:["Una sola solo si no hubiera numeración.","","El número de artículos de la ley modificadora no cuenta.","Sí se puede: cuenta los ordinales."]},
 {q:"«Queda derogado el artículo 15.2 del Decreto 24/2008...» aparece dentro del Decreto 66/2022. ¿Cuál es la norma afectada?",o:["Decreto 66/2022","Decreto 24/2008","Las dos","Ninguna"],c:1,
  ok:"El artículo 15.2 pertenece al Decreto 24/2008. El Decreto 66/2022 es solo el «mensajero». Un mismo acto puede modificar una norma en su texto principal (el Decreto 88/2021) y derogar un artículo de otra (el Decreto 24/2008).",
  no:["Es el acto que contiene la orden.","","Solo cambia 24/2008 con esta frase.","Evidentemente hay una."]},
 {q:"Se renumera el apartado 3 como apartado 4. ¿Por qué es peligroso?",o:["No lo es: solo cambia un número","Otras referencias («véase el apartado 3») pueden dejar de apuntar a lo correcto, y tu sistema puede confundir la pieza antigua con la nueva","Porque se pierde el texto","Porque obliga a derogar la ley"],c:1,
  ok:"El texto de la pieza no cambia, pero su «dirección» sí. Por eso conviene tener un identificador interno que no cambie con el número que se ve. Así las versiones antiguas y nuevas siguen siendo la misma pieza.",
  no:["Hay efectos en cadena.","","El texto se conserva.","No tiene relación."]}
],
s6:[
 {q:"En la máquina del tiempo, el 15-03-2021 (con la opción «fecha de entrada en vigor»), ¿existe el artículo 2 bis?",o:["Sí, porque el Acto B se publicó el 10-02-2021","No: el Acto B está publicado, pero entra en vigor el 10-05-2021 (a los tres meses)","Sí, desde la ley original","No, nunca existirá"],c:1,
  ok:"Publicación ≠ vigencia. El Acto B dice «entra en vigor a los tres meses de su publicación». Entre el 10-02 y el 10-05 el artículo 2 bis aún no se aplica. Si usas la fecha de publicación, das una respuesta equivocada.",
  no:["Esa es la fecha de publicación, no la de entrada en vigor.","","La ley original no lo contenía.","Sí existe a partir del 10-05-2021."]},
 {q:"Hoy (sabiéndolo todo), ¿qué dice el apartado 1 del artículo 2 el 15-06-2021?",o:["De 8 a 20 horas (original)","De 8 a 22 horas (Acto A)","De 8 a 21 horas (Acto A ya corregido)","El artículo está derogado"],c:2,
  ok:"El Acto A puso «22 horas»; la Corrección D (julio de 2021) dice que debe decir «21 horas». Como una corrección actúa como si el error nunca hubiera existido, hoy el texto de junio de 2021 es «21 horas». Ojo: si preguntas «¿qué se sabía el 15-06-2021?», la respuesta era 22 (usa el control avanzado).",
  no:["Eso era antes del Acto A.","Es lo que se publicó, pero la corrección lo arregla retroactivamente.","","Se derogó el artículo 3, no el 2."]},
 {q:"¿Por qué el artículo 3 aparece como «derogado» el 15-06-2021 pero no el 01-05-2021?",o:["Por un error del simulador","Porque el Acto C lo deroga y entra en vigor el 02-06-2021","Porque lo derogó la corrección","Porque pasó un año"],c:1,
  ok:"Derogar tiene fecha: el Acto C se publica el 01-06-2021 y entra en vigor el 02-06-2021. Antes de esa fecha el artículo 3 sigue vigente con su texto; después, aparece derogado. Nunca se borra el historial.",
  no:["Es el comportamiento correcto.","","Una corrección no deroga nada.","No hay caducidad por el paso del tiempo."]}
],
s7:[
 {q:"Un decreto se publica el 10 de febrero y dice «entrará en vigor a los tres meses de su publicación». Sustituye el artículo 4. ¿Qué texto del artículo 4 tiene tu sistema el 1 de abril?",o:["El nuevo, porque ya está publicado","El antiguo: la sustitución no entra en vigor hasta ~10 de mayo","Ninguno","Los dos a la vez"],c:1,
  ok:"Entre la publicación (10-02) y la entrada en vigor (~10-05) rige el texto antiguo. Para responder necesitas: la fecha de publicación, la fecha de entrada en vigor (leída de la disposición final) y qué publicación aporta cada texto. El recuento exacto de «tres meses» es un detalle a confirmar.",
  no:["La publicación no implica que se aplique ya.","","Siempre hay un texto vigente.","No: solo uno está en vigor en cada fecha."]},
 {q:"Se publica una corrección de errores con «Donde dice... Debe decir...» sobre un artículo. ¿Qué haces con las versiones?",o:["Creas una versión nueva desde la fecha de la corrección","Corriges el texto de la versión afectada, como si el error nunca hubiera existido, y registras que fue corregida","La ignoras","Borras la norma"],c:1,
  ok:"La corrección no cambia la ley; repara una copia mal hecha. Por eso se aplica desde el origen de la versión corregida. Tu sistema debería guardar además cuándo se enteró de la corrección, para distinguir «qué dice la ley» de «qué sabíamos nosotros en esa fecha». Es razonamiento jurídico: conviene confirmarlo con tus entrevistadores.",
  no:["Eso la trataría como modificación y dejaría el texto erróneo vigente en el pasado.","","El consolidado quedaría con el error.","Desproporcionado."]},
 {q:"Una orden se firma el 28-07-2026, se publica el 05-08-2026 y entra en vigor «al día siguiente de su publicación». ¿Desde cuándo vale?",o:["Desde el 28-07-2026","Desde el 05-08-2026","Desde el 06-08-2026","No se puede saber"],c:2,
  ok:"Fecha de firma (28-07) ≠ publicación (05-08) ≠ entrada en vigor (06-08). Para «el texto vigente el día X» cuenta la tercera. La fecha de publicación (05-08) sirve como procedencia: de qué publicación viene el texto.",
  no:["Es la fecha de firma.","Es la de publicación; la orden dice «al día siguiente».","","Sí se puede: está escrito en la disposición final."]}
],
s8:[
 {q:"¿Qué campo de los datos del BOCM te ayuda más para una primera clasificación?",o:["<departamento>","<rango> (LEY, DECRETO, ORDEN, CORRECCIÓN)","<diario_numero>","<url_pdf>"],c:1,
  ok:"El <rango> te dice casi directamente qué tipo de documento es (y CORRECCIÓN identifica las correcciones). Falta en los avisos locales. Luego se afina con el título («por el que se modifica...»).",
  no:["El departamento cambia con cada remodelación del gobierno.","","Es solo un número correlativo.","Es un enlace."]},
 {q:"¿Qué versión de un documento del BOCM tiene validez legal (es auténtica)?",o:["El HTML","El XML","El PDF firmado","Todas igual"],c:2,
  ok:"El PDF firmado electrónicamente es el único auténtico; HTML y XML son informativos. Además, en algunos casos (tablas, correcciones) el contenido solo está en el PDF.",
  no:["El HTML indica que no es auténtico.","También informativo.","","No: solo el PDF."]},
 {q:"El robots.txt pide 10 segundos entre peticiones. ¿Qué haces?",o:["Lo ignoras para ir más rápido","Lo respetas: espaciar las peticiones y cachear lo ya descargado","Usas varias máquinas a la vez","Solo lo respetas por la noche"],c:1,
  ok:"Es cuestión de buenas prácticas y de legalidad: no saturar la web de una administración. Cachear lo descargado hace tu sistema reproducible y evita repetir peticiones. Con un solo boletín diario no hace falta prisa.",
  no:["No es ético y puede bloquear tu acceso.","","Eso multiplicaría la carga.","La regla vale siempre."]}
],
s9:[
 {q:"La disposición derogatoria dice «cuantas disposiciones se opongan a lo establecido en esta ley». ¿Puede tu sistema actuar sobre eso?",o:["Sí, deroga todo lo que contradiga","No: no nombra artículos concretos; tu sistema no sabe qué se deroga. Lo señala para revisión humana","Sí, con una expresión regular","Sí, buscando artículos parecidos"],c:1,
  ok:"Es una derogación genérica: determinar qué normas contradicen a la nueva exige interpretación jurídica. El sistema no debe adivinar; lo correcto es anotarlo como limitación y marcarlo para revisión.",
  no:["Esa es justamente la dificultad: no se sabe cuál.","","Una regex no entiende contradicciones.","Adivinar produce errores silenciosos."]},
 {q:"Una modificación cambia una tabla que en el BOCM es una imagen. ¿Qué haces?",o:["Inventas el texto de la tabla","Lo marcas como «no procesable» (o intentas OCR/PDF con aviso) y no afirmas que el consolidado es completo","Ignoras el cambio sin avisar","Copias la imagen como texto"],c:1,
  ok:"Mejor un fallo honesto que un dato inventado. Las tablas son uno de los fallos más frecuentes en consolidación automática, y el enunciado pide explícitamente declarar limitaciones.",
  no:["Nunca inventes texto legal.","","Un fallo silencioso es lo peor.","Una imagen no es texto."]},
 {q:"El Acto C modifica un artículo que añadió el Acto B a la Ley A. ¿Cómo aplicas los cambios?",o:["Todos sobre el texto original de A","En orden cronológico: primero B y luego C sobre el estado ya modificado","En el orden en que los descargaste","Solo C"],c:1,
  ok:"C se refiere a algo que solo existe tras B. Por eso hay que reproducir la historia en orden de fecha (de entrada en vigor). Si falta B, C no se puede aplicar: se marca como «no resuelto».",
  no:["El artículo de B no existe en el texto original.","","El orden de descarga no tiene relación con el orden legal.","Dejaría sin aplicar B y la historia quedaría rota."]}
],
s10:[
 {q:"Una ley dice «Queda derogada la Ley 3/1999 y cuantas disposiciones se opongan a lo establecido en esta ley». ¿Qué parte es automatizable?",o:["Ninguna","Solo «Ley 3/1999»: está nombrada. «Cuantas disposiciones se opongan» no se puede determinar","Las dos","Solo la segunda"],c:1,
  ok:"La derogación expresa (Ley 3/1999) se puede aplicar con fecha de entrada en vigor. La genérica no dice qué artículos desaparecen, así que se marca para revisión y se documenta como limitación.",
  no:["La primera parte es muy clara.","","La segunda no.","Al revés."]},
 {q:"¿Para qué pueden usarse el BOE u otras webs de legislación consolidada?",o:["Para generar el texto consolidado más rápido","Solo para comprobar los resultados de tu sistema","Para rellenar lo que no se pueda procesar","Para elegir qué normas procesar"],c:1,
  ok:"El enunciado es claro: el BOCM es la única fuente de producción; otras fuentes solo comprueban. Es tu «verdad de referencia» para medir aciertos y detectar errores.",
  no:["Prohibido por el enunciado.","","Eso también sería producir con otra fuente.","Tampoco: mezclar fuentes."]},
 {q:"¿Cuáles crees que son los pasos más difíciles del sistema?",o:["Descargar y clasificar","Extraer las instrucciones de cambio y aplicarlas en orden con fechas","Guardar en un fichero","Mostrar resultados"],c:1,
  ok:"Es mi valoración: entender frases en lenguaje natural y aplicarlas bien (renumeraciones, entradas en vigor diferidas, correcciones) es lo difícil. Descargar, clasificar y guardar son problemas conocidos. Dónde pones tu esfuerzo es una decisión a justificar.",
  no:["Son pasos más sencillos.","","Es un paso técnico simple.","Idem."]}
]
};
