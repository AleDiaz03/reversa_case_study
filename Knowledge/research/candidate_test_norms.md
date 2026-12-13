# Candidate test norms (Madrid, BOCM-sourced)

Verified = confirmed through BOE open-data API (metadatos/analisis/texto) or BOCM files on 2026-12-12. Anything else is marked **[U]**. "BOCM date" for amending laws is the `fecha_publicacion` of the BOE consolidated version (= BOCM publication date), cross-checked with BOE `notas` where available (marked "nota"). I did NOT confirm the BOCM CVE ids (`BOCM-YYYYMMDD-N`) for pre-2010 or for laws; get them from the BOCM site/search when building the corpus.

BOE ids: all hosted at `https://www.boe.es/buscar/act.php?id=<ID>`; ELI `https://www.boe.es/eli/es-md/l/YYYY/MM/DD/N` (+`/con/YYYYMMDD`). API oracle: `https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/<ID>/texto` (Accept: application/xml).

Quick selection matrix

| # | Norm | Kind of test | Oracle |
|---|---|---|---|
| 1 | Ley 9/2001 Suelo | many amendments, renumbering, bis/ter..., future repeal | BOE (stale flag) |
| 2 | DL 1/2010 tributos cedidos | 30 versions, 16 tables, retroactive effects, correction of modifier | BOE |
| 3 | Ley 2/2003 Admin. Local | amendments + TC annulment + corrections of modifier | BOE |
| 4 | Ley 12/2022 Servicios Sociales | correction + correction of correction | BOE |
| 5 | Ley 1/2022 Maestra Libertad Educativa | zero amendments, one correction | BOE |
| 6 | Ley 2/2012 Dinamización Comercial | single modification | BOE |
| 7 | Ley 8/2005 Arbolado urbano | small, 3 amendments, future-dated change (2027) | BOE (stale flag) |
| 8 | Ley 4/2012 (modif. Ley Presupuestos 2012) | deferred/staged effects, article repealed | BOE |
| 9 | Ley 10/2019 Transparencia | title suppressed, annexed disposition added, court challenge | BOE |
| 10 | Ley 11/2022 (omnibus) | amending-only norm touching many laws; corrections | none (not consolidated) - use as *source* |
| 11 | Ordenanza de Movilidad Sostenible (Madrid) | municipal, modifications, corrections, annulment by court | none verified |
| 12 | Decreto 245/2000 (potestad sancionadora) [U for amendments] | decree with amendments | WLEG current only |

---
## 1. Ley 9/2001, de 17 de julio, del Suelo, de la Comunidad de Madrid  [VERIFIED]
- BOE-A-2001-18984; ELI https://www.boe.es/eli/es-md/l/2001/07/17/9 ; BOCM núm. 177, 27 July 2001 (BOE nota). BOCM CVE: [U]. Vigencia base 2001-08-27.
- BOE state: "Desactualizado"; `fecha_derogacion=20270104`. 23 distinct vigencia dates, 592 version elements, 388 blocks, 1.4 MB.
- Amendments (version vigencia date / BOCM date / act):
  - 2002-01-01 / 2001-12-28 / Ley 14/2001, de 26 de diciembre (BOE-A-2002-4377)
  - 2003-05-03 / 2003-04-03 (BOCM 79) / Ley 9/2003, de 26 de marzo (art. 184) (BOE-A-2003-10729)
  - 2004-06-02 / 2004-06-01 / Ley 2/2004, de 31 de mayo (art. 240.4) (BOE-A-2004-12575)
  - 2005-04-14 / 2005-04-13 / Ley 2/2005, de 12 de abril (DT 6) (BOE-A-2005-10384)
  - 2007-01-01 / 2006-12-29 / Ley 4/2006, de 22 de diciembre (art. 245.4) (BOE-A-2007-9769)
  - 2007-07-31 / 2007-07-30 (BOCM 179) / Ley 3/2007, de 26 de julio (derogates arts 104.c, 109-113; modifies; adds 56 bis) (BOE-A-2007-17584)
  - 2008-01-01 / 2007-12-28 / Ley 7/2007, de 21 de diciembre (BOE-A-2008-4062)
  - 2009-01-01 / 2008-12-30 / Ley 3/2008, de 29 de diciembre (BOE-A-2009-4514)
  - 2010-01-01 / 2009-12-29 / BOE-A-2010-4183 (law number not captured: [U])
  - 2011-01-01 / 2010-12-29 (BOCM 310) / Ley 9/2010, de 23 de diciembre (suppresses sección 3 cap. III tít. IV...) (BOE-A-2011-8629)
  - 2012-01-01 / 2011-12-29 / Ley 6/2011, de 28 de diciembre (BOE-A-2012-2980)
  - 2012-07-15 / 2012-06-15 (BOCM 142) / Ley 2/2012, de 12 de junio (adds DA 2, **renumbers DA única as 1**) (BOE-A-2012-12814)
  - 2014-01-01 / 2013-12-30 / Ley 6/2013, de 23 de diciembre (BOE-A-2014-3254)
  - 2015-12-28 / 2015-12-28 / Ley 4/2015, de 18 de diciembre (art. 39) (BOE-A-2016-2665)
  - 2018-05-19 / 2018-05-18 / Ley 2/2018, de 4 de mayo (arts 99, 135.7) (BOE-A-2018-11068)
  - 2020-11-04 / 2020-10-15 / Ley 1/2020, de 8 de octubre (adds DA 3) (BOE-A-2021-3494)
  - 2022-12-23 / 2022-12-22 / Ley 11/2022, de 21 de diciembre (BOE-A-2023-7343)
  - 2023-04-16 / 2023-03-27 (BOCM 73) / Ley 4/2023, de 22 de marzo (art. 30.2) (BOE-A-2023-14347)
  - 2023-12-30 / 2023-12-29 / Ley 16/2023, de 27 de diciembre (arts 167 septies-nonies, undecies) (BOE-A-2024-10766)
  - 2024-07-04 / 2024-07-03 (BOCM 157) / Ley 3/2024, de 28 de junio (arts 36, 50, 67) (BOE-A-2024-15001)
  - 2024-12-28 / 2024-12-27 (BOCM 308) / Ley 7/2024, de 26 de diciembre (derogates 167 duodecies, DA 6; adds arts 20...) (BOE-A-2025-5522)
  - 2026-06-16 / 2026-06-15 (BOCM 140) / Ley 2/2026, de 11 de junio (arts 36.6, 45.4, 48.2) (BOE-A-2026-16360; text includes correction BOCM 148, 24-06-2026)
  - Corrección de errores de Ley 11/2022: BOCM 47, 24-02-2023 (BOCM-m-2023-90050 in BOE)
  - Future: repealed with effect 2027-01-04 by Ley 10/2026, de 30 de noviembre, de Impulso y Desarrollo Equilibrado de la Región (BOE ref BOCM-m-2026-90297). Tests "as-of" after/before 2027-01-04.
  - Also TC: Recurso 231/2021 against Ley 1/2020 provisions (extinction BOE-A-2024-6671); not a BOCM act.
- Tricky: bis/ter/…/duodecies numbering (167 septies...), suppressed sections, renumbered DA, long text.
- Reference: BOE API (stale flag), plus static comunidad.madrid PDF (old).

## 2. Decreto Legislativo 1/2010, de 21 de octubre, texto refundido tributos cedidos  [VERIFIED]
- BOE id `BOCM-m-2010-90068` (versions cite BOE-A-2010-90068); BOCM núm. 255, 25-10-2010; in force 2010-10-26. No ELI in metadata. Estado: Finalizado. 126 blocks, **16 tables** (tarifas), 570 KB, 30 distinct vigencia dates.
- Amendments (vigencia / BOCM date / act): 2011-01-01 Ley 9/2010; 2012-01-01 Ley 6/2011; 2013-01-01 Ley 8/2012 (BOE-A-2013-2685); 2014-01-01 Ley 6/2013; 2015-01-01 BOE-A-2015-1956; 2016-01-01 Ley 9/2015; 2017-06-01 Ley 6/2017 (BOCM 2017-05-19); 2018-01-01 Ley 12/2017; 2018-12-31/2019-01-01 Ley 6/2018 (19-dic) & Ley 9/2018 (BOCM 2018-12-28); 2022-01-01 Ley 2/2021 (BOCM 2021-12-21); 2022-10-28 Ley 7/2022; 2022-11-22 Ley 8/2022; 2022-12-23 Ley 11/2022; **2023-01-01 Ley 3/2023 (BOCM 2023-03-23: retroactive)**; 2023-04-18 Ley 10/2023; 2023-12-22 Leyes 12/2023 y 13/2023 (retroactive effects 1-1-2023); 2023-12-30 Ley 15/2023; 2024-11-29 Leyes 4/2024 y 5/2024; 2024-12-27 Ley 6/2024; 2025-01-01 Ley 9/2024; 2025-07-01 Ley 2/2025 (corrección BOCM 161, 08-07-2025 = BOCM-m-2025-90169); 2026-01-01 Ley 6/2025; 2026-07-01 Ley 3/2026; 2026-07-11 Ley 5/2026 (DA 3).
- Tricky: tables, retroactive vigencia vs publication, correction of an amending law, índice amendments, several same-day laws.

## 3. Ley 2/2003, de 11 de marzo, de Administración Local de la Comunidad de Madrid  [VERIFIED]
- BOE-A-2003-10722; ELI .../eli/es-md/l/2003/03/11/2; BOCM núm. 65, 18-03-2003; vigencia base 2003-03-19; 217 blocks.
- Versions: 2006-01-01 Ley 7/2005 (BOCM 2005-12-30); 2007-07-31 Ley 3/2007; 2009-01-01 Ley 3/2008; **2013-01-22 STC (BOE-A-2013-619) annulling art. 33.3 (not BOCM)**; 2014-07-30 Ley 1/2014; 2016-01-01 Ley 9/2015; 2022-12-23 Ley 11/2022 (+ corrections BOCM 47 24-02-2023 and BOCM 69 22-03-2023); 2024-12-28 Leyes 7/2024 and 8/2024.
- Tricky: a version not originated in BOCM; two corrections of the same modifying law.

## 4. Ley 12/2022, de 21 de diciembre, de Servicios Sociales de la Comunidad de Madrid  [VERIFIED]
- BOE-A-2023-13538; BOCM núm. 304, 22-12-2022; 167 blocks.
- Corrección de errores BOCM núm. 9, 11-01-2023 (BOCM-m-2023-90007) and **corrección de la corrección** BOCM núm. 10, 12-01-2023 (BOCM-m-2023-90009). BOE shows 2 versions both from 2023-01-11 (original + BOE-A-2023-90009).
- Tests: corrections-of-errors logic, stacked corrections.

## 5. Ley 1/2022, de 10 de febrero, Maestra de Libertad de Elección Educativa  [VERIFIED]
- BOE-A-2022-6768; BOCM núm. 38, 15-02-2022; only post-ref: corrección de errores BOCM núm. 54, 4-03-2022 (BOCM-m-2022-90053). Baseline "no amendments" + one correction.

## 6. Ley 2/2012, de 12 de junio, de Dinamización de la Actividad Comercial  [VERIFIED]
- BOE-A-2012-12814; BOCM núm. 142, 15-06-2012; vigencia 2012-07-15. Single modification: adds art. 2 bis by Ley 8/2012, de 28 de diciembre (BOE-A-2013-2685), BOCM 2012-12-29, vigencia 2013-01-01. 30 blocks, 53 KB. Smoke test / simplest case.

## 7. Ley 8/2005, de 26 de diciembre, de protección y fomento del arbolado urbano  [VERIFIED]
- BOE-A-2006-3669; BOCM núm. 312, 31-12-2005; vigencia 2006-01-01; 38 blocks. Amendments: Ley 9/2015 (art. 2.2, adds DA 3; BOCM 2015-12-31, vigencia 2016-01-01); Ley 7/2024 (arts 1, 2, 9, adds 2 bis, 2 ter, 6 bis; BOCM 2024-12-27, vigencia 2024-12-28); Ley 10/2026 (art. 2 bis modified and 2 quater added **with effect 2027-01-04**, not yet in force on 2026-12-12). Estado BOE: Desactualizado.

## 8. Ley 4/2012, de 4 de julio, modificación de la Ley de Presupuestos 2012 y medidas urgentes  [VERIFIED]
- BOE-A-2012-12816; BOCM núm. 162, 09-07-2012; versions 2012-07-10, 2013-01-01 (deferred provisions, same publication), 2016-01-01 (Ley 9/2015, art. 13.Dos), 2022-12-23 (art. 22 repealed by Ley 11/2022). 46 blocks. Tests deferred effective dates and repeal.

## 9. Ley 10/2019, de 10 de abril, de Transparencia y de Participación  [VERIFIED]
- BOE-A-2019-10102; BOCM núm. 94, 22-04-2019. Amendments: Ley 11/2022 (arts 12, 15, 67, 84; suppresses DF 1), Ley 4/2023 (art. 53), Ley 16/2023 (arts 12.3, 15.1, 80, **Título V replaced; suppresses arts 71 and 81-88**; adds DA 13), Ley 8/2024 (art. 77; BOCM 2024-12-27 [date inferred from BOE-A-2025-5523: U]). Recurso 2113/2024 (TC) against Título V. Tests structural suppression (blocks removed/renumbered).

## 10. Ley 11/2022, de 21 de diciembre, de Medidas Urgentes para el Impulso de la Actividad Económica y la Modernización de la Administración  [VERIFIED as amending source]
- BOE-A-2023-7343; BOCM date 2022-12-22 (BOE version pub date); BOCM núm. [U]; corrections BOCM 47 (24-02-2023) and BOCM 69 (22-03-2023). Not consolidated itself (API analisis 404). Modifies Ley 9/2001, 2/2003, DL 1/2010, 10/2019, 4/2012... Use it to test "one act, many targets, with arts 'se modifica...' in disposiciones finales" and how the pipeline parses the amending instructions.

## 11. Ordenanza de Movilidad Sostenible (Ayuntamiento de Madrid)  [PARTLY VERIFIED]
- Base: Acuerdo del Pleno de 5-10-2018, BOCM núm. 253, 23-10-2018, CVE `BOCM-20181023-36` [V]; url https://www.bocm.es/bocm-20181023-36 ; PDF https://www.bocm.es/boletin/CM_Orden_BOCM/2018/10/23/BOCM-20181023-36.PDF .
- Modifications/events:
  - TSJM judgment (PO 902/2018, sentencia 27-07-2020) annulling art. 23 and a transitional disposition - edicto in BOCM núm. 221, 16-09-2021, `BOCM-20210916-74` [V header]. (Annulment from judgment, not an amending text.)
  - Ordenanza 10/2021, de 13 de septiembre, modifica la OMS (BOCM núm. 225, 21-09-2021 per search result [U: CVE not opened]); correction of errors BOCM núm. 276, 19-11-2021, `BOCM-20211119-41` [V]. Also another correction dated 2021-11-04 on madrid.es [U].
  - Ordenanza 2/2026, de 24 de marzo (ZBE de especial protección y SER; BOAM 10.103, 10-04-2026 [from BOCM text]); BOCM publication date/CVE [U]; correction of errors BOCM núm. 107, 7-05-2026, `BOCM-20260507-49` [V].
  - Court notices in BOCM 3-06-2026 (`BOCM-20260603-107`) and 4-06-2026 (`BOCM-20260604-81`) mention the ordinance, possibly annulling articles [U - content not read].
- Reference: no machine-readable oracle verified; Cibelex/sede.madrid.es blocked (403). Build a hand gold standard.
- Tricky: judicial annulment, corrections, annexes, municipal numbering (Ordenanza n/yyyy).

## 12. Decreto 245/2000, de 16 de noviembre, Reglamento potestad sancionadora  [EXISTENCE VERIFIED via WLEG "Normativa relevante"; amendments [U]]
- Also: Decreto 21/2002 (atención al ciudadano; cited in bocm.es aviso legal [V]), Decreto 52/2021, 126/2022, 127/2022 (WLEG relevant list [V]). None had their amending acts checked. Pick one and read "nota 1" in WLEG to list amendments; BOE API does not cover decrees (not found in probes).
- Alternative decree-like candidate WITH verified BOE consolidation: DL 1/2006 (BOCM-m-2006-90012; BOCM núm. 256, 27-10-2006; Finalizado) - a legislative decree, amendments not examined [U].

### Other verified Madrid consolidated laws for volume tests
Ley 4/2023 de Infancia (BOE-A-2023-14347, BOCM 73 27-03-2023, no modifications); Ley 5/2025 Hacienda (BOE-A-2026-3217, BOCM 309 29-12-2025, none); Ley 5/2026 (BOE-A-2026-18283, adds DA 3 to DL 1/2010); Ley 1/2024 Economía Circular (BOE-A-2024-14999). Note the numbers 6/2018 = tax-measures law modifying DL 1/2010 (19-dic-2018); Ley 1/2022 is the "Maestra educativa" not the one I speculated.

### Suggested split
Dev set: 6, 7, 5, 4. Test set: 1, 2, 3, 8. Stress: 9, 10 (amending parser), 11 (municipal, no oracle), 12 (decree).
