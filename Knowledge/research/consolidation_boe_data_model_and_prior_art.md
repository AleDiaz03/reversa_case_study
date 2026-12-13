# BOE "Legislación consolidada" data model, and prior art

Legend: [V] verified live this session (I called the API on 2026-12-12 or read the page); [K] background knowledge; [I] inference.

## 1. BOE consolidated legislation: what it is

- Integrates, in a single text *without official value*, the **express** modifications and corrections of a norm. Does **not** reflect tacit repeals. [V, https://www.boe.es/datosabiertos/faq/consolidada.php]
- Scope: mostly rank-of-law norms, State and **autonomic** (includes Comunidad de Madrid laws), plus selected State regulations. [V]
- "Meramente informativo"; legal effect only from the official publication; reusers must state that. [V]
- Typical lag: new version produced 1-3 days after the amending publication. [V]
- Each version carries the publication date of the amending norm; the initial version uses the original publication date even if it already includes corrections of errors. [V]
- Metadata `estado_consolidacion`: "finalizado" (up to date) vs "desactualizado" (a later modification not yet incorporated). [V]
- Per-block "notas" explain a modification and link the amending provision; a note appears only in the version where it was added. [V]

## 2. API (https://www.boe.es/datosabiertos/api/api.php) [V]

Base: `https://www.boe.es/datosabiertos/api/legislacion-consolidada`

| Endpoint | Formats | Purpose |
|---|---|---|
| `/` (params `from`,`to` aaaammdd by last update; `query`; `offset`; `limit` default 50, -1 = all) | XML/JSON | search norms (the `query` syntax is a JSON/Elastic-style string; my attempts with ad-hoc queries returned 500 - see PDF https://www.boe.es/datosabiertos/documentos/APIconsolidada.pdf) |
| `/id/{id}` | XML | whole norm |
| `/id/{id}/metadatos` | XML/JSON | metadata |
| `/id/{id}/metadata-eli` | XML | ELI RDF |
| `/id/{id}/analisis` | XML/JSON | subjects, relations to other norms |
| `/id/{id}/texto` | XML | full text, **all versions** per block |
| `/id/{id}/texto/indice` | XML/JSON | list of blocks (id, titulo, fecha_actualizacion, url) |
| `/id/{id}/texto/bloque/{id_bloque}` | XML | all versions of one block |

Set `Accept: application/xml|json` header. Errors: 400/404/500.

### Metadata (real response, Constitución BOE-A-1978-31229 and Ley 1/1983 Madrid BOE-A-1984-2926) [V]
`identificador`, `ambito {codigo, texto}` (1 Estatal, 2 Autonómico), `departamento` (e.g. 8131 Comunidad de Madrid), `rango` (1070 Constitución, 1300 Ley), `fecha_disposicion`, `numero_oficial`, `titulo`, `diario`, `fecha_publicacion`, `diario_numero`, `fecha_vigencia`, `estatus_derogacion` (S/N), `estatus_anulacion` (S/N), `vigencia_agotada` (S/N), `estado_consolidacion`, `url_eli`, `url_html_consolidada`, `fecha_actualizacion` (timestamp; metadata-only changes do not create a version).

Example worth noting: Madrid's Ley 1/1983 has fecha_disposicion 19831213, fecha_publicacion 19840203 (BOE), fecha_vigencia 19831220 -> three different dates for the same norm.

### Text structure (real) [V]
```
<bloque id="a135" tipo="precepto" titulo="Artículo 135">
  <version id_norma="BOE-A-1978-31229" fecha_publicacion="19781229" fecha_vigencia="19781229">
     <p class="articulo">Artículo 135</p> <p class="parrafo">…</p> <p class="parrafo_2">a) …</p>
  </version>
  <version id_norma="BOE-A-2011-15210" fecha_publicacion="20110927" fecha_vigencia="20110927"> …full new text of the block… </version>
</bloque>
```
- Block `tipo` values seen: `precepto` (articles and DAs/DTs etc.), `encabezado` (title/chapter headings), `preambulo`, `firma`.
- Block ids are label-derived (`a1`, `tpreliminar`, `ci`, `art2` in the Código Civil; ids differ per norm so don't assume `aN`).
- CSS-ish paragraph classes: `articulo`, `parrafo`, `parrafo_2` (sub-level lists such as a), b)), `capitulo_num/tit`, `titulo_num/tit`, `seccion`, `nota_pie`, `nota_pie_2`, `firma_*`, `centro_negrita`.
- **Versions hold the entire block text** (snapshot, not diff). `id_norma` on a version = the *amending* norm that produced it, giving provenance at block-level for free. `fecha_vigencia` = date from which that version is in force; `fecha_publicacion` = publication date of the amending norm. They can differ (deferred entry into force) [V that both attributes exist; I on semantics from FAQ + examples; check with a case where they differ].
- Notes are embedded as `nota_pie` paragraphs, e.g. Código Civil art. 2: "Se modifica por el Decreto 1836/1974, de 31 de mayo. Ref. BOE-A-1974-1083." [V]
- Analysis `referencias/anteriores|posteriores` with `relacion codigo` (e.g. 210 DEROGA) and `id_norma` give norm-level graph of modifies/derogates/etc. [V for `anteriores`/code 210; `posteriores` assumed symmetric, K].
- Not in the API: per-unit (apartado/letra) versioning - the **block (article) is the atomic version unit**. A change to one apartado creates a whole new version of the article block. [V by structure]
- No explicit "delta/operation" data: the diff must be recomputed from consecutive snapshots. [V]

## 3. ELI (European Legislation Identifier) [V partially]
- BOE: `https://www.boe.es/eli/es/c/1978/12/27/(1)` (State), Madrid: `https://www.boe.es/eli/es-md/l/1983/12/13/1` [V]. Pattern: `/eli/{jurisdiction}/{type}/{year}/{month}/{day}/{number}`; versions: suffix `/dof` (diario oficial, original), `/con` (consolidated), and presumably date-stamped consolidated points in time (e.g. `/con/20200101`) [K; `/dof` and `/con` seen in search results, point-in-time form unverified].
- ELI metadata RDF: `eli:LegalResource`, `eli:id_local`, `eli:date_document`, `eli:has_member` (dof/consolidated), `eli:is_about` [V].
- Reuse for us: mint stable ELI-like URIs for the BOCM norm and for each *work/expression* (FRBR: work = norm, expression = version at date). [I]

## 4. Ideas to reuse from BOE (I)
1. Block = stable id + ordered list of versions each with {amending norm id, publication date, effective date, text, note}.
2. Initial version = original publication; later versions chained to amending norm.
3. Notes (human-readable "Se modifica por ...") on each change; I would mirror with machine-readable operation records.
4. `estado_consolidacion` = explicit "is this up-to-date?" flag; map to confidence/staleness.
5. Always-visible "informational only" disclaimer.
6. Separation of metadata changes from text versions.
What to improve: sub-article granularity (apartado/letra), explicit operations, effective-vs-publication distinction, uncertainty flags, and a point-in-time query API.

## 5. Prior art

### legislation.gov.uk (CLML) [V partly, https://legislation.github.io/data-documentation/model/effects.html]
- Point-in-time URLs (`/ukpga/1998/47/part/IX/2020-12-31`). Editors record **effects** (amending provision -> affected provision, type, dates), and apply them. Effects **not yet applied** are carried as `ukm:UnappliedEffects` metadata; visible only on latest/prospective view, not at arbitrary past points. Secondary legislation is generally not revised. Insight: **separate "effect register" from "applied text"**, and expose backlog of unapplied effects as uncertainty.

### Légifrance / LEGI (DILA) [V partially, data.gouv.fr discussions]
- Articles have versions with `debut`, `fin`, `etat` (VIGUEUR, ABROGE, MODIFIE, VIGUEUR_DIFF, ABROGE_DIFF, PERIME, ANNULE...; not an official enum in what I read); open-ended = 2999-01-01. LEGIARTI ids per article-version. Open data at https://echanges.dila.gouv.fr/OPENDATA/. Insight: **valid-time interval [debut, fin) per version with status**, and DIFF statuses for deferred-effect states.

### EUR-Lex consolidation [V, https://eur-lex.europa.eu/content/legis/avis_consolidation.html]
- Publications Office consolidates secondary legislation; header date = date when latest amendment in that version takes effect; lists every affecting act; tags show origin (basic act / amending act / corrigendum / accession treaty); markers for insertions, deletions, replacements; **no legal effect**. Insight: **per-passage provenance markers**.

### Akoma Ntoso / LegalDocML (OASIS) [V partly, https://docs.oasis-open.org/legaldocml/akn-core/v1.0/]
- FRBR Work/Expression/Manifestation; `temporalData/temporalGroup/timeInterval` (start/end referencing `eventRef`s in `lifecycle`; event types generation/amendment/repeal); `textualMod` in analysis with `source` and `destination`, `akn:mod` + `quotedStructure/quotedText` in body markup. Good conceptual schema for "amendment as operation" and expressions-by-date. Reuse as *export format*, not necessarily internal model. [I]

### LegalRuleML [K]
OASIS standard for normative rules (deontic, temporal validity, authorship); relevant to rule semantics, **not** needed for consolidation. Low relevance.

### Academic work on amendment detection/application
- Palmirani & co.: Mazzei, Radicioni, Brighi (2009) deep parsing + shallow semantic rules for *modificatory provisions* with a taxonomy; Gianfelice, Lesmo, Palmirani, Perlo, Radicioni, "Modificatory Provisions Detection: a Hybrid NLP Approach" (ICAIL 2013); TULSI (AI & Law, 2012). [V as existing, from search snippets; details unverified]. Vagnoni & Palmirani 2025: spaCy patterns vs LLM vs RDF for transitional/final clauses in EU law -> Akoma Ntoso [V snippet].
- Etcheverry et al., "Algorithm for Automatic Legislative Text Consolidation" (NLLP 2024; https://arxiv.org/html/2501.16794v1) [V]: French data (Légifrance triplets: old article, modification section, new article); fine-tuned LLaMA vs GPT-4; metric: word error rate. GPT-4 avg word error 9.41 on simple modifications; on a real finance bill, ~61-63% correctness on handled cases; tables are the main failure; two human verification steps.
- Prior, Hof, Wais, Grabmair, "Risks and Limits of Automatic Consolidation of Statutes" (NLLP 2025; https://aclanthology.org/2025.nllp-1.29) [V]: German Bundesgesetzblatt, 908 amendment-law pairs; similarity 93-99% but exact match 50.3% single-step and 20.5% multi-step; experts found legally significant errors; recommends outputs be treated as drafts with human verification. **Key lesson: use exact-match / structural metrics, not text-similarity.**
- Related: Hariri & Ho 2025 (statutory simplification benchmarks, arXiv 2508.19365) [snippet only].

### Open-source for Spanish legislation
- **legalize-es** (https://github.com/legalize-dev/legalize-es) [V]: Markdown + git, one file per norm, one commit per reform, commit dated at publication date, `Source-Date`/`Effective-Date` trailers, `point_in_time` vs `as_enacted`, regional dirs (`es-XX`), built from BOE API. MIT code, BOE-reuse data. Good prior art for "version as commit".
- **mcp-boe** (ComputingVictor) Python MCP server over the BOE API [snippet]. Apify BOE scrapers (daily summaries only) [snippet].
- I found **no** open-source project that consolidates BOCM (or any Spanish gazette) from amending acts themselves; BOE consolidation is manual editorial work. [I; absence of evidence from limited search]

### Madrid-specific [V/I]
- BOE publishes consolidated Madrid laws (ambito=2 Autonómico, departamento 8131), so a **ground-truth comparison source exists for laws** (not for Madrid regulations below law rank). But the case says use only BOCM as source: BOE is for *evaluation only*. [I]
- I found no official Madrid-run consolidated-legislation service in these searches (not exhaustive; check "Legislación de la Comunidad de Madrid" portals manually). [unverified]
