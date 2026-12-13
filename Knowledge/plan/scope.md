# Paso 1 · Alcance: normas de prueba del prototipo

**Resultado.** 7 normas núcleo (+2 opcionales) y 8 actos modificadores. Todas las normas tienen versión consolidada en el BOE para comprobar, tienen pocos cambios y ninguna tiene tablas en imagen. Todas las publicaciones listadas se han localizado en el BOCM y su XML se ha descargado con texto.

## Cómo se ha hecho (y qué es dato y qué es opinión)
1. **Universo.** API del BOE de legislación consolidada: 136 normas autonómicas de Madrid, de las que 133 son leyes y 3 decretos legislativos. **No hay decretos ni órdenes consolidados en el BOE**, así que el oráculo de comprobación solo existe para leyes y decretos legislativos (límite del caso, no de nuestro sistema).
2. **Datos por norma** (descargados del BOE el 2026-12-13): número de versiones, número de bloques, tablas, y actos que la modifican según las anotaciones del BOE (`SE MODIFICA`, `SE AÑADE`, `SE DEROGA`, `CORRECCIÓN de errores`…).
3. **Filtros.** Sin tablas, ≤200 bloques, 2–8 versiones, con al menos un acto modificador, **base publicada desde 2010** (ver «Hallazgo importante»).
4. **Elección** por cobertura de casos y por actos compartidos (ver tabla).
5. **Comprobación en el BOCM.** Para cada publicación se resolvió su URL ELI en bocm.es (→ identificador `BOCM-AAAAMMDD-K`) y se descargó el XML, con una petición cada 10 s y un User-Agent identificable. Las 15 publicaciones listadas abajo (7 normas base, 6 leyes modificadoras y 2 correcciones) devuelven XML con texto.

> Los datos «versiones/bloques/tablas» y las anotaciones de «quién modifica a quién» vienen del BOE: son anotaciones de terceros y pueden tener omisiones. **No he comprobado todavía que cada instrucción de cambio sea interpretable ni que el texto coincida con el del BOE**; eso es trabajo de los pasos siguientes.

## Hallazgo importante: normas anteriores a 2010 (comprobado el 2026-12-13)
El BOCM digital se publica por disposiciones en tres etapas:
- **Desde ~marzo de 2010:** una página por disposición con **XML**, PDF y HTML (p. ej. `BOCM-20100324-1`, con enlace `.xml`).
- **Julio–diciembre de 2009:** hay páginas por disposición con el texto completo en HTML y un **PDF propio** (p. ej. Ley 8/2009 → `BOCM-20091229-0012`, PDF de 16 páginas), pero **sin XML** y con otro formato de identificador.
- **Antes de mediados de 2009:** la búsqueda ELI no devuelve ninguna disposición («No se han encontrado disposiciones»). Solo existe la página del boletín completo (p. ej. 31-12-2005, núm. 312), que enlaza a un PDF del boletín entero bajo `/boletin/CM_Boletin_BOCM/`, ruta que el **robots.txt del BOCM prohíbe**.

Consecuencia: las leyes de 2005 y 2007 (Ley 8/2005, Ley 2/2007, Ley 4/2007) no se pueden obtener respetando el robots.txt, y por eso se descartan. No es que el BOCM no tenga nada anterior a 2010: tiene HTML/PDF desde mediados de 2009 y solo boletines completos (prohibidos) antes. Se pierde el caso «cambio con fecha futura» de la Ley 8/2005, que queda como opcional.

## Normas elegidas

| # | Norma | BOE (oráculo) | BOCM base | Cambios posteriores (según BOE) | Qué demuestra |
|---|---|---|---|---|---|
| 1 | **Ley 2/2012** de Dinamización de la Actividad Comercial | BOE-A-2012-12814 · 2 versiones · 30 bloques | BOCM-20120615-1 | AÑADE art. 2 bis (Ley 8/2012) | **Prueba de humo**: nueva norma + un único AÑADIR |
| 2 | **Ley 4/2012** de modificación de la Ley de Presupuestos 2012 | BOE-A-2012-12816 · 4 versiones · 46 bloques | BOCM-20120709-1 | MODIFICA art. 13.Dos (Ley 9/2015); DEROGA art. 22 (Ley 11/2022) | SUSTITUIR + DEROGAR; **efectos diferidos** dentro de la propia ley (2012-07-10 y 2013-01-01) |
| 3 | **Ley 5/2016** (Tribunal de Contratación Pública) | BOE-A-2016-11098 · 2 versiones · 7 bloques | BOCM-20160810-3 | DEROGA disp. transitoria 2.2 (Ley 11/2022) | Caso mínimo de **DEROGAR** (norma diminuta) |
| 4 | **Ley 12/2022** de Servicios Sociales | BOE-A-2023-13538 · 167 bloques | BOCM-20221222-2 | Corrección BOCM-20230111-1; **corrección de la corrección** BOCM-20230112-1 | **CORRECCIÓN** y corrección de una corrección (retroactividad, «qué sabíamos cuándo») |
| 5 | **Ley 6/2016** (profesiones del deporte) | BOE-A-2017-3069 · 4 versiones · 50 bloques | BOCM-20161215-1 | MODIFICA por Ley 1/2019, Ley 11/2022 (arts. 2, 5, 13, 25, 27, 28 y DT 1) y Ley 4/2023 (art. 13) | **Varios cambios apilados** sobre el mismo artículo (art. 13 tres veces); actos compartidos |
| 6 | **Ley 1/2015** del Voluntariado | BOE-A-2015-6128 · 2 versiones · 34 bloques | BOCM-20150303-1 | AÑADE art. 7 bis (Ley 4/2023) | Segundo AÑADIR, ligado a un acto compartido |
| 7 | **Ley 9/2017** (mecanismo compensatorio) | BOE-A-2017-13988 · 2 versiones · 16 bloques | BOCM-20170720-1 | DEROGA art. 1.b y MODIFICA art. 3 (Ley 7/2024) | **Dos acciones distintas en un mismo acto** |
| *opc.* | Ley 4/2016 (protección de animales) | BOE-A-2016-11097 · 2 versiones · 76 bloques | por resolver | MODIFICA, SUPRIME y AÑADE preceptos (Ley 7/2024) | Cubre SUPRIMIR; comparte Ley 7/2024 con la nº 7 |
| *opc.* | Ley 8/2005 (arbolado urbano) | BOE-A-2006-3669 · 3 versiones | **no disponible por ELI** | Leyes 9/2015, 7/2024 y 10/2026 (efecto 2027-01-04) | Solo si se encuentra la base por PDF: cambio con fecha futura |

## Actos modificadores (cada uno se analiza una vez y sirve para varias normas)
| Acto | BOCM | Normas núcleo a las que toca |
|---|---|---|
| Ley 8/2012 (Medidas Fiscales y Administrativas) | BOCM-20121229-2 | 2/2012 |
| Ley 9/2015 (Medidas Fiscales y Administrativas) | BOCM-20151231-1 | 4/2012 |
| Ley 1/2019 (modifica la Ley 6/2016) | BOCM-20190306-1 | 6/2016 |
| **Ley 11/2022** (Medidas Urgentes, ómnibus, 526 000 caracteres) | BOCM-20221222-1 | 4/2012, 5/2016, 6/2016 |
| Ley 4/2023 (Infancia y Adolescencia) | BOCM-20230327-1 | 1/2015, 6/2016 |
| **Ley 7/2024** (Medio ambiente y otras materias, ómnibus) | BOCM-20241227-1 | 9/2017 (y 4/2016 opc.) |
| Corrección de errores de la Ley 12/2022 | BOCM-20230111-1 | 12/2022 |
| Corrección de la corrección | BOCM-20230112-1 | 12/2022 |

La Ley 11/2022 (ómnibus) aparece como fuente en tres normas, y la Ley 4/2023 y la Ley 7/2024 en dos o más (contando las opcionales); analizar cada una una sola vez rinde varios ejemplos. En el texto de la Ley 11/2022 ya se ve que algunas derogaciones van en la **disposición derogatoria** (listas de normas, p. ej. el Decreto 48/2005 junto a la Ley 5/2016) y no en un artículo «queda derogado»: caso real que el extractor tiene que entender.

## Cobertura de casos
| Caso | Dónde se prueba |
|---|---|
| Norma nueva | todas |
| AÑADIR (bis/ter) | 2/2012, 1/2015 |
| SUSTITUIR | 4/2012, 6/2016 |
| DEROGAR | 4/2012, 5/2016, 9/2017 |
| SUPRIMIR | 4/2016 (opcional) |
| Cambios apilados en un artículo | 6/2016 |
| Varias acciones en un mismo acto | 9/2017, 6/2016 |
| Corrección y corrección de una corrección | 12/2022 |
| Efectos diferidos | 4/2012 |
| Ley ómnibus que toca varias normas | Leyes 8/2012, 9/2015, 11/2022, 7/2024 |
| **RENUMERAR** | **no cubierto** |
| **Cambio con fecha futura** | **solo opcional (Ley 8/2005)** |

**Huecos que quedan (a documentar):** renumeración (el único ejemplo claro es la Ley 9/2001, que se descartó por tener 23 versiones y 388 bloques) y cambio con fecha futura. Alternativa para renumeración: buscarlo dentro de los propios actos (p. ej. «pasa a ser» en la Ley 11/2022) en el paso del extractor.

## Descartes y por qué
- **Ley 9/2001 (Suelo)**: 23 versiones, 388 bloques, 1,4 MB. Demasiado grande para un prototipo.
- **Decretos Legislativos 1/2010 y 1/2002**: 16 y 10 tablas; 26 y 25 versiones.
- **Ley 2/2003 (Administración Local)**: 12 actos y una anulación del Tribunal Constitucional que no está en el BOCM; mejor como ejemplo de límite.
- **Leyes con 20–50 versiones** (1/1986, 9/1990, 1/1983…): fuera de escala.
- **Ordenanzas municipales**: no hay oráculo consolidado en el BOE.
- **Todo lo anterior a 2010**: ver «Hallazgo importante».

## Siguientes comprobaciones
1. Para cada acto, localizar en el XML la frase exacta que modifica cada norma (p. ej. «Ley 6/2016… artículo 13») y registrar si es interpretable por reglas o es un caso difícil.
2. Descargar el texto consolidado del BOE por versión (endpoint `/texto`) y guardarlo como oráculo.
3. Resolver el BOCM de la Ley 4/2016 si se quiere el caso SUPRIMIR.
4. Decidir si se intenta rescatar la Ley 8/2005 (PDF) para el caso «fecha futura».

*Datos del BOE: fuente de datos Agencia Estatal Boletín Oficial del Estado, usados solo para elegir y comprobar. Archivos de trabajo (JSON con las 136 normas y XML del BOCM descargados) en el directorio temporal de la sesión, no en el repo.*
