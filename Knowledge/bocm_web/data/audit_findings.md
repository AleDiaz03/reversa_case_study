# BOCM data audit (hands-on, 2026-12-12)

Method: 49 polite requests to bocm.es (>=11 s apart, robots.txt respected: only `/advanced-search`, `/boletin/CM_Orden_BOCM/...xml`; no `/search/`, EPUB, or `/boletin/CM_Boletin_BOCM/`). Earlier notes in `Knowledge/bocm_*.md` and `bocm_samples/` were read first and are not repeated. Local copies were parsed with `python3 -I`. **Everything below is a sample or a derived count; flagged UNVERIFIED where inferred.**

## 1. Volume per year (counts derived from the last pager page of `/advanced-search` filtered by year, 10 rows/page, so +-10)
Each row is one "inserción" (one publication item).

| Year | all items | I.A Disp. Generales | I.C Otras disp. | last bulletin no. seen |
|---|---|---|---|---|
| 2010 | ~66,250 | ~90 | ~1,820 | 311 |
| 2014 | ~51,750 | ~40 | ~1,000 | 310 |
| 2018 | ~42,260 | ~90 | ~1,270 | 311 |
| 2022 | ~25,570 | ~100 | ~1,560 | 312 |
| 2024 | ~21,580 | ~70 | ~1,520 | 311 |
| 2026 (to 12 Dec) | ~20,120 | ~60 | ~1,720 | 298 |

Full section split, only for 2024 and 2010 (sections sum to the "all" total, which cross-checks the method):
- 2024: I.A 70, I.B 4,490, I.C 1,520, I.D 6,040, II Estado 190, III Local 8,570, IV Justicia 460, V Otros 270.
- 2010: I.A 90, I.B 1,840, I.C 1,820, I.D 8,640, II 1,270, III 14,420, IV Justicia 37,600, V 590.
- Items per bulletin (derived = items / last bulletin no.): ~69 (2024), ~68 (2026), ~82 (2022), ~136 (2018), ~167 (2014), ~213 (2010). The 105 items in bulletin 297 (earlier notes) is in this range. Volume fell ~3x since 2010, mainly because Justicia (court notices) shrank from ~37,600 to ~460 and Local from ~14,400 to ~8,600.

**Norm-bearing share (rough):** general regulations (Ley, Decreto, Orden, Acuerdo of general character, corrections of them) are almost only in section I.A: ~0.2-0.4% of all items (40-100 per year). Adding I.C (mostly individual acts, agreements, convenios, resolutions: NOT general norms) gives ~5-8%. Section III (local) has ~90 "Ordenanza" matches in 2024 under ORGANIZACIÓN Y FUNCIONAMIENTO (see 4; semantics UNVERIFIED), a second small norm-bearing pocket. The rest (I.B personnel, I.D announcements/contracts, IV court notices, V private notices) is irrelevant for norm consolidation (~90%+ of items; this is an estimate from section counts, not from reading every item).

## 2. Title and type patterns (sample: 70 I.A titles = first result page for 2010, 2014, 2018, 2022, 2024, 2026 + second page for 2010; skewed toward each year's end because results sort newest-first)
- Starts "Ley –": 23 | "Decreto –": 31 (incl. 3 "Decreto Legislativo") | "Orden –": 5 | "Acuerdo –": 2 | "Corrección de errores": 7 (10%) | contains "por el que/la que se modifica(n)" or "de modificación": 13 | "por el que se aprueba": 10 | "Texto Refundido": 3 | "se deroga": 0 (repeal is not announced in titles).
- Many Decretos in I.A are NOT general norms: oferta de empleo público, declaración de luto oficial, creación de escuelas, autorización de universidad, structure decrees. So "section I.A + rango" does not equal "norm that changes the legal text".
- Search results show a short headline "<materia> – <full title>" (e.g. "Estructura orgánica – Decreto 116/2014 ..."). Ley items are headlined just "Ley –".
- Typos exist in titles ("Correción de errores", 2010).
- I.A rows rarely contain "se deroga"; omnibus laws carry names like "Medidas Fiscales..." or "Medidas Urgentes..." with no "modifica" in the title.

## 3. Identifying markers per type (see examples.json for verbatim excerpts, 29 entries, 13 source documents fetched in this audit plus earlier samples; each excerpt was machine-checked against the source text)
- New law: rango LEY, I.A, "Hago saber que la Asamblea de Madrid ha aprobado", PREÁMBULO, Artículo 1. ELI type `l`.
- Amending law/decree/order: title "por el que/la que se modifica el/la <tipo N/AAAA>"; body "Artículo único" or "Artículo primero..."; items "Uno., Dos., ... Cuarenta y siete bis."; verbs: replace "queda(n) redactado(s)", "se modifica ... que queda redactado", "se da nueva redacción"; add "se añade", "se adiciona", "se incorpora", "se crea un artículo N bis"; delete "se suprime(n)", "se deroga el artículo"; renumber "pasa a ser el artículo N"; term substitution "se entiende referido a". New text in « » (laws) or “ ” (decrees/orders/also laws).
- Repeal: "Disposición derogatoria (única)": express ("Queda derogada la Ley 3/1999") plus the generic "cuantas disposiciones de igual o inferior rango se opongan". Generic clause appears in nearly every sampled norm and names no target.
- Entry into force: final disposition "Entrada en vigor". Sample: "el día de su publicación" (2014 decree), "el día siguiente al de su publicación" (all 2022-2026 samples). A general vacatio ("a los tres meses") was NOT found as a whole-law rule in this sample; Ley 11/2022 has next-day force but one amendment applies "a partir de los tres meses" and another "surtirá efectos desde el 1 de enero de 2020" (retroactive). Whether whole-law vacatio exists anywhere in BOCM: UNVERIFIED.
- Transitional: "Disposición transitoria ...", "continuará siendo de aplicación", "no se aplica a los procedimientos ... en trámite", "aplicación inmediata ... No obstante ... conforme a la normativa anterior".
- Correction: rango CORRECCIÓN, title "CORRECCIÓN de errores del ..."; body cites original BOCM number, date and "número de inserción", then "Donde dice: / Debe decir:" on separate lines (2025) or inline "Donde dice “...”, debe decir “...”" with page/clause location (2010). Corrections also exist as an Acuerdo ("por el que se corrigen los errores materiales", 2018; not fetched).
- Texto refundido: rango DECRETO LEGISLATIVO, title "por el que se aprueba el Texto Refundido de ...", body "Artículo único. Aprobación" followed by the text and a derogatory list. Later laws amend the texto refundido directly (Ley 6/2018, Ley 11/2022 art. dos), so the target of an amendment can be a texto refundido, not the original law. A correction can also target it (BOCM-20101122-1).
- Municipal ordinance: section III, ORGANIZACIÓN Y FUNCIONAMIENTO (also URBANISMO, RÉGIMEN ECONÓMICO for fiscal ordinances), generic title "<Municipio>. Organización y funcionamiento. Ordenanza", no rango, no ELI. Initial approval notice = "Aprobado inicialmente ... información pública ... treinta días" (no text). Final = "queda automáticamente elevado a definitivo" and sometimes "cuyo texto íntegro se hace público" followed by the text (Ambite: ~22,000 chars) or "cuyo contenido es el siguiente" with the XML body blank (Navalcarnero). Title is identical for initial and final, so only the body distinguishes them.
- Order: "ORDEN de D de mes de AAAA, de la Consejería ...", rango ORDEN, signed by a Consejero, no promulgation formula.
- Omnibus: article-per-target pattern ("Artículo uno. Modificación de la Ley 9/1990 ...", "Artículo dos. Modificación del Texto Refundido ..."). Ley 11/2022 XML is ~525,000 characters with ~170 "queda redactado" and ~50 "se añade".
- Amendment of an amendment: nested title "por el que se modifica el Decreto 116/2014 ... por el que se modifica la estructura ..." (Decreto 120/2014); also repeated amendments to one base decree (Decreto 66/2022). A later law may also amend a law that was itself an omnibus amender (Ley 7/2024 refers to Ley 11/2022).

## 4. Edge cases and caveats
- Tables, scales and some annexes are images: in Ley 6/2018 the "escala autonómica" table is blank in XML; in Navalcarnero the ordinance text is blank; earlier note: GIF "dice/debe decir" for Ley 9/2024 correction. Must fall back to PDF or flag.
- Item order within a day: K is per bulletin; one municipal item had K=92/93 ("Mancomunidad del Sur") in the same bulletin as others: K spans all sections, I.A items are K=1..few.
- Label noise: "Ordenanza" applied to a planning amendment (Griñón, NNSS).
- Ambite's stated entry into force (20 Nov 2024) precedes its BOCM publication (19 Dec 2024).
- Preamble text mentions amendment verbs ("se incorporan el artículo 18 bis ...", "suprimiendo la obligación"): regexes must not run on preambles.
- Same deletion can be stated twice in one law (body "Se deroga el artículo 167 duodecies" and the disposición derogatoria).
- Correction notices can contain their own slips (BOCM-20250526-1 says "Convenio" for a Decreto).
- Search quirks (observed, cause UNVERIFIED): the `field_orden_tipo_disposicin_1` filter did not filter (LEY for 2024 returned Resolución items; DECRETO LEGISLATIVO returned 0 rows), and the full-text param returned identical results for "aprobación inicial" and "aprobación definitiva". Section/apartado/year filters worked and are consistent (sums match). Pretty paging path works: `/advanced-search/p/field_bulletin_field_date_y_hidden/year__2024/seccion/8384/apartado/8390/page/N` (0-based). 2010/2014 result pages expose `/boletin/CM_Orden_BOCM/...` links rather than `/bocm-...` anchors; ids derive the same.
- Term ids: seccion I 8384, II 8417, III 8387, IV 8388, V 8404; apartado A 8390, B 8392, C 8397, D 8385; local ORGANIZACIÓN Y FUNCIONAMIENTO 8734.

## 5. Publication cadence
- Expected bulletins per year if published every day except Sundays, 1 Jan, 25 Dec and Good Friday (computed): 2010 310, 2014 310, 2018 310, 2022 311, 2024 311, to 12 Dec 2026 295.
- Observed last bulletin number: 311, 310, 311, 312, 311, 298 respectively. So 2014 and 2024 match exactly; 2010, 2018, 2022 are +1 and 2026 is +3. The rule "daily except Sunday" holds approximately (+/-3), likely extra/special issues or holiday openings (cause UNVERIFIED). Bulletin 2026 no. 298 = Sat 12 Dec is consistent with earlier notes. I did not check individual dates for every gap.
- Large amending laws cluster at year end (Dec): 2024 Leyes 6-9 were published 26-30 Dec; 2022 Leyes 11-13 on 22 Dec; 2018 Leyes 6-9 on 28 Dec. Useful for the newcomer: budget/"medidas fiscales" laws arrive together each December.

## 6. Not done / UNVERIFIED
- No ELI path or RSS feed was re-fetched (earlier notes cover them). No whole-year tally of title patterns (only the 70-title sample). No pagination beyond the pages named. I.C content mix not read. Consolidated external text not checked.
