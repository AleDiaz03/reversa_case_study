# BOCM: document structure and real samples

Samples are in `Knowledge/bocm_samples/` (downloaded 2026-12-12 from bocm.es; untrusted data; metadata plus text, small).

## 1. Samples (exact URLs)
| # | Kind | ID / title | XML URL (also .json .PDF .epub, HTML `/bocm-ID`) | Local file |
|---|---|---|---|---|
| 1 | Base law | BOCM-20261118-1, Ley 9/2026, de 11 de noviembre, de la Abogacia General (bulletin 277, 18 Nov 2026; has ELI + `consolidada_por`, 52 KB) | https://www.bocm.es/boletin/CM_Orden_BOCM/2026/11/18/BOCM-20261118-1.xml | BOCM-20261118-1.xml |
| 2 | Law that modifies a law | BOCM-20261110-1, Ley 8/2026, de 4 de noviembre, por la que se modifica la Ley 1/1999 de Ordenacion del Turismo (bulletin 270) | https://www.bocm.es/boletin/CM_Orden_BOCM/2026/11/10/BOCM-20261110-1.xml | BOCM-20261110-1.xml |
| 3 | Decree that modifies a decree (chain) | BOCM-20220721-2, Decreto 66/2022, de 20 de julio, por el que se modifica el Decreto 88/2021 ... (which itself modifies the structure of Consejerias; Decreto 157/2021 = BOCM-20210708-1 already modified 88/2021 = BOCM-20210701-1) | https://www.bocm.es/boletin/CM_Orden_BOCM/2022/07/21/BOCM-20220721-2.xml | BOCM-20220721-2.xml |
| 4 | Correction of errors (law, content in image/PDF) | BOCM-20250207-1, Correccion de errores de la Ley 9/2024 (Presupuestos) | https://www.bocm.es/boletin/CM_Orden_BOCM/2025/02/07/BOCM-20250207-1.xml and `.PDF` | BOCM-20250207-1.xml, BOCM-20250207-1.PDF |
| 5 | Correction of errors (decree, text only) | BOCM-20250526-1, Correccion de errores del Decreto 27/2025 (FP) | .../2025/05/26/BOCM-20250526-1.xml | BOCM-20250526-1.xml |
| 6 | Municipal ordinance (initial approval notice) | BOCM-20251204-78, Loeches, Ordenanza (tráfico), section III | .../2025/12/04/BOCM-20251204-78.xml | BOCM-20251204-78.xml |
| 7 | Order | BOCM-20260805-1, Orden de 28 julio 2026 Consejeria Economia, Hacienda y Empleo, procedimientos de modificaciones presupuestarias (has ELI; 47 KB) | .../2026/08/05/BOCM-20260805-1.xml | BOCM-20260805-1.xml |
Also fetched but not stored: 2010 law BOCM-20100629-353 (Ley 2/2010 Autoridad del Profesor; XML with ELI and `consolidada_por`, no EPUB); bulletin summary XML https://www.bocm.es/boletin/CM_Boletin_BOCM/2026/12/12/BOCM-20261212298.xml.
Other candidate IDs seen in search: BOCM-20251013-42 (Madrid, Ordenanza reguladora del taxi), BOCM-20250312-62 (Santa Maria de la Alameda, ordenanza residuos), BOCM-20250526-1.

## 2. How a norm and its modifications look
- **Title format** (XML `<titulo>`): `"<Materia> – <Tipo N/AAAA, de D de mes, ...>"`, e.g. `Ley\n– Ley 8/2026, de 4 de noviembre, por la que se modifica la Ley 1/1999...`. `<rango>` holds LEY / DECRETO / ORDEN / CORRECCION / empty for local anuncios; `fecha_disposicion` = signature date (differs from `fecha_publicacion`).
- **Modifying norms**: title "por el que se modifica el Decreto X". Body: `Artículo único.  Modificación de la Ley 1/1999...` then numbered ordinals `Uno.`, `Dos.`, ... each saying "Se añaden..." / "queda redactado de la siguiente manera:" followed by the new text in guillemets `« ... »`, often including a whole new `«Artículo 9.  Deberes.` block with a/b/c lists. No machine-readable link (no ELI `amends` triples seen in the RDF; only `consolidates/consolidated_by`). The target norm must be parsed from the title and the opening sentence: NLP/rule-based work.
- **Structure of the body** (flat text, one paragraph per line, no tags): `PREÁMBULO`, `CAPÍTULO I` (sometimes OCR-like typo `CAPÍTULO ll`), `Artículo N.  Title.`, numbered paragraphs `1.  text`, lettered `a)<TAB>text`, `Disposición adicional primera.  Title.`, `Disposición transitoria ...`, `Disposición derogatoria única.`, `Disposición final única.  Entrada en vigor.` In decrees the dispositions can be upper-case two-line (`DISPOSICIÓN FINAL CUARTA` / `Entrada en vigor`). Signature block and the insertion code `(03/15.264/22)` at the end. Law XML begins with the section/apartado/organismo header and the insertion number glued to the title (`1LEY 9/2026, de ...`).
- **Entry into force / derogation**: only in text (`Disposición final ... Entrada en vigor`, `Disposición derogatoria`); no structured field. Standard "el día de su publicación" or "al día siguiente" or a fixed date.
- **Corrections of errors**: separate disposicion with `rango CORRECCION`, section I.A if the corrected norm is a regulation. Pattern: "Advertidos errores ... publicada en el BOCM número 310, de 30 de diciembre de 2024 ... se procede a su corrección: Donde dice ... Debe decir ...". The XML `fecha_disposicion` equals the corrected norm's date (2024/12/26 for sample 4) - useful key. In sample 4 the substantive "dice/debe decir" tables are a **GIF image in the HTML and absent from XML/JSON**; only the PDF has the text. A correction applies retroactively to the original publication: consolidated versions should apply it from the original entry-into-force date (legal reasoning; confirm with domain owner).
- **Municipal ordinances**: section III, no ELI, no `rango`, title is just `"– Loeches. Organización y funcionamiento. Ordenanza"`. Many entries are only an *announcement* of initial approval or of the final approval **without the text** (sample 6 is only a 30-day public exposure notice). Full ordinance text is published separately (often with the "Aprobación definitiva" and a tag like "Ordenanza reguladora ..." in the headline). Large ordinances can be hundreds of pages and include tables as images. Madrid city ordinances (e.g. BOCM-20251013-42 taxi) are in the same section.
- **Orders**: `Orden de 28 de julio de 2026, de la Consejeria ...`; ELI type `o`; ordinary structure with articles.
- **Local-government "modifications"**: titles like "Modificación ordenanza" / "Ordenanza fiscal"; the modifying text often is a table of changed articles.

## 3. Pitfalls specific to structure
- XML text is a flat blob: article boundaries must be recovered with regexes (`^Artículo \d+[.\s]`, `^Disposición (adicional|transitoria|derogatoria|final) ...`). Spacing is irregular (two spaces after the period, TAB after list markers, mixed case).
- Titles in XML contain embedded newlines.
- `texto` includes the section header and the insertion number prefix; strip them.
- HTML vs PDF: HTML says it is not authentic; PDF digitally signed is. Tables/formulas/maps/annexes are often images in HTML/XML (verified in sample 4).
- Textual relations (amends, repeals) between norms exist only in prose; BOE's metadata has structured `referencias` (see access file) for the laws it republishes and could be used for verification only.
