# Spanish amendment language and temporal semantics (research notes)

Legend: [V] verified by fetching the source this session; [K] background knowledge, not re-verified; [I] my inference. Confidence in brackets where useful.

## 1. Normative framework

- **Directrices de técnica normativa** (Acuerdo del Consejo de Ministros 22-jul-2005, published by Resolución de la Subsecretaría 28-jul-2005, BOE-A-2005-13020) [V]. Applies to State-level drafting; regional gazettes (BOCM) follow similar conventions in practice but are not bound by it [I]. A BOCM item dated 27-feb-2026 that appears to be Madrid's own "Directrices propias de técnica normativa" surfaced in search, but I could not read the PDF text (compressed stream) - **unverified, worth opening manually** (https://www.bocm.es/boletin/CM_Orden_BOCM/2026/02/27/BOCM-20260227-17.PDF).
- **Ley 50/1997, del Gobierno** [K]: regulates the Government's rule-making procedure (title V); the Directrices are the technical complement. I did not verify article content. The user-suggested "Real Decreto 1090/2017" could not be found (search returned nothing; RD 1090/2020 exists and is unrelated, amending the cinema regulation). **Treat 1090/2017 as probably a mistaken citation.** [V that not found; low confidence it is irrelevant]
- **Código Civil art. 2** [V, read via BOE API]: 2.1 laws enter into force 20 days after complete publication in the BOE unless otherwise provided; 2.2 laws are repealed only by later laws, repeal has the scope expressly stated and extends to everything incompatible on the same matter; repealing a repealing law does not revive the first; 2.3 laws have no retroactive effect unless they say otherwise. For Madrid, the equivalent default is in the Madrid Statute/Ley 1/1983 [K, unverified]; **in practice nearly every Madrid norm states its own "entrada en vigor" (often "el día siguiente al de su publicación en el BOCM")** [I/K].

## 2. Directrices that matter (verified text, BOE consolidated HTML, https://www.boe.es/buscar/doc.php?id=BOE-A-2005-13020)

| Dir. | Content (paraphrased) |
|---|---|
| 35-42 | Parte final order: disposiciones adicionales, transitorias, derogatorias, finales |
| 40 | Transitorias: pervivencia/ultraactividad of old norm, retroactive or immediate application of new norm |
| 41 | Derogatorias: precise and express; avoid generic clauses; do not need to except transitorias |
| 42 | Finales: first the modifications to existing law (when not the main object), then salvaguardia, habilitación, entrada en vigor (last) |
| 44-49 | Anexos: numbered with roman numerals, must be referenced expressly in the dispositive part; "may authorise" amendment of annex content by regulation |
| 50 | Modifying provisions to be used restrictively |
| 51 | **Types: nueva redacción, adición, derogación, prórroga de vigencia, suspensión de vigencia** |
| 53 | Title: "por el/la que se modifica el/la ..." |
| 54 | Unit is the *artículo*, ordinal in letters ("Artículo primero. Modificación del...") |
| 55 | *Texto marco* = says what is modified and how (adición, nueva redacción, supresión) |
| 56 | *Texto de regulación* = new text, separate paragraph, quoted («...») and indented |
| 57 | Simple modification; sub-items numbered with cardinals in letters (**Uno., Dos., Tres.**) |
| 58 | Multiple modification: one article per modified norm |
| 59 | Non-modifying norms with modifications put them in disposiciones finales |
| 60 | Order: by approval order of modified norms; within a norm, by internal order |
| 61 | Reproduce whole apartados when several apartados change; for minor changes only the affected apartado/párrafo |
| 62 | **bis/ter/quáter** to avoid renumbering; >3 new articles that alter numbering should become a new norm |
| 63-67 | Remisiones (references): "de acuerdo con", "de conformidad con" |

(Search-engine summaries of Directrices numbering were off by one for some entries; the table above is from the primary text.) [V]

Practical consequence [I]: well-drafted amending acts have a very regular structure: *artículo (title) -> texto marco sentence -> «quoted new text»*. That regularity is what makes rule-based parsing viable on the happy path.

## 3. Grammar of amendment instructions

**Template (typical):** `[Unit(s)] de [norma] [verb phrase] [(con la siguiente redacción | en los siguientes términos | del siguiente modo | como sigue)]: «text»`

Operations and trigger phrases [K unless noted; dir. 55/57 verified for "queda redactado", "queda modificado como sigue", "en los siguientes términos"]:

| Operation | Typical Spanish formulas | Notes |
|---|---|---|
| REPLACE (nueva redacción) | "se modifica el artículo X, que queda redactado como sigue"; "el apartado 2 del artículo 5 queda redactado del siguiente modo"; "se da nueva redacción a ..."; "se sustituye el término X por Y" | May target a whole article, apartado, párrafo, letra, or a single word/phrase |
| ADD | "se añade un nuevo apartado 4 / un nuevo artículo 12 bis"; "se introduce un nuevo apartado"; "se añade una letra f)"; "se incorpora un párrafo ... al final" | Position given by number (bis/ter) or "tras/antes de/al final de" |
| DELETE (supresión) | "se suprime el apartado 3"; "se suprime la letra b)"; "queda suprimido"; "se suprimen las palabras «...»" | Often leaves a numbering gap or triggers renumbering |
| REPEAL (derogación) | "queda derogado el artículo 8"; "se deroga el apartado 2"; "quedan derogadas cuantas disposiciones se opongan a lo establecido en..." (generic, dir. 41 discourages) | Repeal of a whole norm vs. of units; "contenido" can be "sin contenido" in consolidation |
| RENUMBER | "el actual apartado 3 pasa a numerarse como apartado 4"; "los actuales apartados 4 y 5 pasan a ser 5 y 6"; "se renumera ..." | Cascade: later units shift, and cross-references inside the text may need updating (usually stated explicitly or left stale) |
| REORDER/MOVE | "se traslada ...", "pasa a ser el artículo ..." | Rare |
| EXTEND / SUSPEND validity | "se prorroga la vigencia de ...", "se suspende la vigencia de ..." (dir. 51) | Time-bounded effects; need end-date logic |
| TITLE/RUBRIC change | "se modifica la rúbrica del artículo X" | Block has separate title text |
| ANNEX/TABLE | "se modifica el anexo II", "se sustituye la tabla del anexo..." | Usually whole-annex replacement; tables are hard to diff |

Spanish enumerators: "Uno., Dos., Tres." (cardinals in letters for sub-items of an article, dir. 57) [V]; ordinals in letters for articles/disposiciones ("Artículo primero", "Disposición final segunda") [V].

### Special sentence shapes to expect
- **Multi-target, one text**: "Los apartados 1 y 2 del artículo 1 quedan redactados del siguiente modo" (verbatim in dir. 57 example) [V] -> one instruction, multiple targets, quoted text contains *both* apartados.
- **Partial edit within unit**: "En el artículo 7.2, donde dice «X», debe decir «Y»" / "se sustituye «X» por «Y»" -> needs string-level patch, ambiguity if X occurs twice.
- **Inline insertion**: "se añade, tras la palabra «Z», el texto «...»".
- **Range operations**: "se suprimen los artículos 15 a 18".
- **Conditional/temporal**: "con efectos desde el 1 de enero de 2020", "hasta el ...", "durante el ejercicio ...".

## 4. Edge cases (and what the system must do)

1. **Amending an amendment.** Act C modifies the article that act B introduced into A. Chain by version: A@t0 -> B@t1 -> C@t2 on the same block. Instruction applies to the *current* tree at the effect date, not to the original [I].
2. **Amending articles added by an earlier amendment (bis/ter).** Targets like "artículo 12 bis" may not exist in the original text; resolution must use the *consolidated state at that time*. Missing the earlier add makes the later one unresolvable -> flag for review [I].
3. **Renumbering cascades.** Inserting "nuevo apartado 2" and shifting old 2->3, 3->4 changes the *identity* of units. Design implication: use stable internal IDs separate from displayed labels (BOE does the opposite: block IDs are label-based, e.g. `a135`, so renumbering shows up as new blocks) [V for BOE ids; I for design].
4. **Partial edits (apartado/letra/word).** Need sub-article addressing (art -> apartado -> letra -> inciso/párrafo).
5. **Modification by reference to other norms.** "Se modifica el artículo 5 de la Ley 3/2001..."; also *indirect* amendments ("en toda referencia a X deberá entenderse hecha a Y") that change meaning without editing text. Such "implicit/derived" modifications are usually *not* consolidated by BOE (BOE consolidates only express modifications and repeals) [V from BOE FAQ]. Treat as annotation, not text change.
6. **Tables and annexes.** Whole-annex replacement is common; cell-level modification hard. Both the French LLM consolidation paper and common practice exclude tables [V, arXiv 2501.16794].
7. **Tacit repeal** (lex posterior, CC art. 2.2) - not consolidated; out of scope but must be flagged as limitation [V].
8. **Corrección de errores.** Published as separate item; corrects the text *as of original publication* (retroactive to the original), unlike an amendment. BOE folds corrections into the initial version rather than a new dated version [V, BOE FAQ: "la versión inicial ... aunque incorpore correcciones de errores"]. [I] For a bitemporal model: correction changes the content of already-existing versions (transaction-time revision, same valid time).
9. **Texto refundido** (consolidation by delegated legislation, e.g. Decreto Legislativo): a *new norm* replacing a set of norms, with its own numbering; derogatory clause repeals the refunded ones. Consolidation continues on the new norm [K].
10. **Efectos retroactivos / diferidos.** An amending act may say "con efectos desde ..." earlier than its publication (retroactive), or enter into force in phases (different units with different dates; "las disposiciones X entrarán en vigor a los tres meses"). The legalize-es project explicitly handles multi-phase entry into force with one commit per phase [V].
11. **Vacatio legis.** Default 20 days under CC 2.1 for State laws; Madrid norms usually specify. Publication date != entry-into-force date != effect date [V CC; K Madrid].
12. **Suspension / annulment by court ruling.** Sentencias of the Tribunal Constitucional (inconstitucionalidad, "nulidad") or Tribunal Supremo/TSJM annulling regulations (publication of the *fallo* in the gazette) create "anulación" with effect typically from publication (TC) or with specific scope. BOE metadata has `estatus_anulacion` and `estatus_derogacion` and `vigencia_agotada` flags [V]. For BOCM-only scope, court rulings affecting Madrid regs may appear in BOCM as "fallo/sentencia" notices [K, unverified frequency].
13. **Transitional provisions** that freeze old text for ongoing situations (dir. 40) mean "text in force" is situation-dependent. The consolidated text cannot represent that; show as note [I].
14. **Vigencia agotada / temporary norms** (e.g., budget laws): norms self-expire.
15. **Autonomic republication**: BOE republishes regional laws (diario = BOE, `fecha_publicacion` is the BOE date, e.g. Ley 1/1983 Madrid: fecha_disposicion 1983-12-13, BOE publication 1984-02-03, fecha_vigencia 1983-12-20) [V via API]. The BOCM original publication date is a different, earlier date; since the case is BOCM-only, the BOCM date is the publication date.

## 5. Three clocks (important modeling point)
1. **Disposition date** (signing).
2. **Publication date** (in BOCM; the legal "promulgation published" event; basis of provenance).
3. **Entry into force / effect date** (valid-time start for a given unit; may be per unit; may precede publication if retroactive).
Plus **Transaction time**: when *our system* learned/ingested it (relevant for corrections of errors and for system reproducibility) [I].
