# BOCM: access rules, licensing, BOE cross-check, history and pitfalls

## 1. robots.txt (https://www.bocm.es/robots.txt, fetched 2026-12-12)
- `User-agent: *` with **`Crawl-delay: 10`** -> at most 1 request / 10 s. A full crawl of ~300 bulletins x 100+ disposiciones/year x 16 years = hundreds of thousands of requests = weeks at that rate. Plan incremental/targeted ingestion (priority: section I.A/I.B/I.C items with `rango` LEY/DECRETO/ORDEN/CORRECCION, plus ELI-registered norms) and pull from the bulletin summary XML (1 request per day) to choose what to fetch.
- Disallowed: `/search/` (but `/advanced-search` is not listed), Drupal system paths, `*.epub`/`*.EPUB`, **`/boletin/CM_Boletin_BOCM/` (all whole-bulletin and summary files, including the `...N.xml` summary and `NNN00.PDF`)**, PDFs matching `*,0.PDF`..`*,5.PDF` patterns, and a long list of specific old PDFs (2007-2016) under `CM_Boletin_BOCM`, `CM_Seccion_BOCM`, `CM_Orden_BOCM` (e.g. 2011-2015 orders). Allowed by robots: `/boletin/CM_Orden_BOCM/...{xml,json,PDF}` (general), `/bocm-YYYYMMDD-K`, `/eli/...`, RSS feeds.
- Consequence: the bulletin-summary XML under `/boletin/CM_Boletin_BOCM/` is **robots-disallowed** (I fetched it once for investigation). The RSS `/sumarios.rss` (last 20) and the day-level HTML `/boletin/bocm-...` (not disallowed in the listed paths; the `/boletin-completo/...` path is only disallowed for one date) are alternatives. For production follow robots.txt strictly or ask BOCM for permission.

## 2. Terms of reuse / licensing
- https://www.bocm.es/aviso-legal: information is "meramente orientativa", not binding; IP of the *site* (design, code) belongs to the Comunidad de Madrid; "reproducción, distribución, comercialización o transformación no autorizadas ... salvo uso personal y privado" is an infringement. No explicit open licence (CC-BY etc.) on bocm.es. Disclaimer in every HTML page: only the signed PDF is authentic.
- Legal background (UNVERIFIED, from general knowledge, verify with counsel): official legal norms are excluded from copyright (art. 13 TRLPI), and public-sector information reuse falls under Ley 37/2007 / RD 1495/2011; Decreto 126/2022 grants free universal access to the electronic edition. The case brief should state the assumption: reuse of norm texts for a consolidation prototype, attributing BOCM as source and linking to the original publication.
- No API keys, no login, no rate-limit headers seen. Contact form `/contacto`. Use a descriptive User-Agent.
- "Bases de datos publicas" and "Comprobar autenticidad" pages exist (`/enlaces-y-servicios/...`, `/autentificacion-verificacion`), not inspected in detail.

## 3. Historical range online
- Search UI offers years **2010-2026**. Per-disposicion XML verified for 2010, 2022, 2025, 2026. ELI laws listed from **2009**. robots.txt names PDFs from 2007-2009 (`/boletin/CM_Boletin_BOCM/20070131_B/02600.pdf`, `2008/12/01/..._Supl_BOCM.pdf`) so older bulletins are PDF-only whole-bulletin/section files (UNVERIFIED which years exactly; text of 1983-2009 norms probably only as PDF, may be scanned for earliest years - UNVERIFIED).
- Guessed IDs like `BOCM-20050301-1`, `BOCM-20010727-1`, `BOCM-20090601-1`, `BOCM-20100104-1` returned 404 (ID scheme/availability not as the modern one; in 2010 ids are running numbers like -353). Do not assume a `-1` exists.
- Consequence for the case: **base norms predating ~2009/2010 (e.g. Ley 1/1999 Turismo, Ley 9/2001 del Suelo) have no structured text on bocm.es**; their consolidation needs a "baseline" built from PDF/OCR, or must be seeded from the earliest available text.

## 4. Pitfalls for automation (summary)
1. Consolidated text is not offered by bocm.es; `/con` ELI links redirect to gestiona.comunidad.madrid wleg_pub (outside BOCM). Production must build its own consolidation.
2. XML body is flat text; structure by regex. Tables/annexes are images in HTML/XML (verified); only PDF has the text -> need PDF extraction (pdftotext worked on a sample, hyphenation "Presupues-/tos" must be repaired).
3. Corrections of errors ("Donde dice / Debe decir") are not machine-linked to the target and may only exist in PDF; sometimes correct a correction ("Corrección de errores de la Corrección de errores", seen 2025-07-10).
4. Modifications are prose ("Uno. Se modifica el artículo 8..."); targets must be extracted from text and title. Chains: modifying a modifying decree (Decreto 66/2022 -> 88/2021 -> ...). Some titles even contain typos (Corrección of Decreto 27/2025 refers to "Decreto 21/2025" in the original summary and "Convenio" in the body).
5. Entry into force and derogations only in prose; publication date != signature date != entry-into-force date. Some ELI dates use the signature date (`/eli/es-md/l/2026/11/11/9` published 18 Nov).
6. Organism names change per government; `[obsolete]` consejerias; use ELI/rango rather than organism.
7. Local ordinances: initial-approval notices without text vs final publication; no ELI; no `rango`; titles are free text. Ordinances are not ELI-registered, so identifying "same norm over time" needs heuristics (municipality + subject).
8. Insertion numbering `K` is per-bulletin; old ids are sequential numbers; PDF-only older material; `EPUB` and `Boletin completo` paths are robots-restricted.
9. 10 s crawl delay; Drupal cache 5 min; search results capped by pagination.
10. The page declares "HTML not authentic": store the PDF (signed) and its hash alongside extracted text for provenance. CVE `BOCM-YYYYMMDD-K` verifiable at https://www.bocm.es/autentificacion-verificacion (not tested).

## 5. BOE cross-check (verification only, not production)
- BOE republishes Madrid *laws* (not decrees/orders in general), with delay: Ley 2/2025 (25 June 2025) -> BOE-A-2025-19345 on 30 Sep 2025; Ley 5/2025 de Hacienda (23 Dec 2025) -> BOE-A-2026-3217 on 12 Feb 2026. BOE metadata XML (`https://www.boe.es/diario_boe/xml.php?id=BOE-A-...`) has `departamento Comunidad de Madrid`, `rango Ley`, `url_eli https://www.boe.es/eli/es-md/l/2025/06/25/2` (same ELI path as bocm.es), `fecha_vigencia`, and structured `<referencias><anteriores>` with `MODIFICA`/`DEROGA` (e.g. `BOCM-m-2010-90068`), useful to validate our detected amendments. BOE page of regional laws: `https://www.boe.es/ccaa/bocm/{year}/{issue}/m...pdf` (search result seen, UNVERIFIED structure). BOE consolidated PDFs exist: `https://www.boe.es/buscar/pdf/2026/BOE-A-2026-3217-consolidado.pdf` (seen in search results). Note: BOE consolidated version may lag and does not cover decrees/orders/ordinances.
- The Comunidad's own consolidated DB (`https://gestiona.comunidad.madrid/wleg_pub/...nmnorma=NNNN`) is another verification source (not BOCM; not fetched content-wise).

## 6. Open items / not verified
- Pagination depth and total result counts of `/advanced-search`; whether results can be sorted by date.
- Earliest year with `CM_Orden_BOCM` XML; scanned-PDF era boundary.
- Whether BOCM has any dataset in comunidad.madrid datos abiertos.
- JSON-LD content completeness vs XML (same text, seen once).
- Text of the Ley 8/2026 consolidated version (not yet consolidated at time of check).
