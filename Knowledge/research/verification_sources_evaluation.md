# Verification sources for consolidated Madrid norms: hands-on evaluation

Evaluation date: 2026-12-12 (all probes run on this date with curl/WebFetch). Legend: **[V]** = verified hands-on in this session; **[U]** = unverified (from memory/search snippet only).

Brief constraint: the system must be built ONLY from BOCM; other consolidated sources are for checking results only. Everything below is therefore "oracle" material, never pipeline input.

## TL;DR

| Source | Per-article text | Historical versions by date | Machine-readable | Covers Madrid laws | Covers decrees/ordinances | Verdict |
|---|---|---|---|---|---|---|
| BOE consolidated legislation (open data API) | Yes | **Yes** (versions with `fecha_vigencia` + modifying norm id + BOCM pub date) | JSON/XML, no key | **Yes, ~136 regional items found (laws + 2 legislative decrees)** | No (laws and DLegs only, as far as probed) | **Primary oracle** for laws |
| WLEG (gestiona.comunidad.madrid/wleg_pub) | Yes (html/Word/pdf) | **No** - current text only; "nota 1" lists modifying norms w/ BOCM links | HTML (JSF/PrimeFaces), no API found | Yes | **Yes** (laws, decrees, orders, resolutions, circulars...) | Oracle for "current state" and for decrees; scrape only if license allows |
| Madrid city (Cibelex / sede.madrid.es / madrid.es) | ? | ? | ? | n/a | Ordinances (Cibelex w/ ELI) | Not verified: sede.madrid.es/cibelex returned 403; cibelex.madrid.es no connection. |
| Noticias Jurídicas, iberley, vLex, Aranzadi, etc. | Some | Mostly no/paid | No | Partial | Partial | Not usable programmatically (iberley = Cloudflare 403); legal terms restrictive/unverified |

**Correction to the brief's premise:** BOE DOES consolidate a large number of Madrid regional laws (ámbito "Autonómico", departamento "Comunidad de Madrid", ELI `es-md`). It does not consolidate everything (e.g. omnibus Ley 11/2022 and Ley 7/2024 are hosted only as non-consolidated "BOCM-m-" / BOE-A- publications; analisis endpoint returns 404 for them).

## (a) BOE consolidated legislation

### Endpoints [V]
Base: `https://www.boe.es/datosabiertos/api/legislacion-consolidada`
- **Header `Accept: application/json` or `application/xml` is mandatory** (any other -> HTTP 400 "No soportado ningún mime type"). No API key. Error bodies come back as XML even when JSON asked.
- List: `GET ?limit=N` (`limit=-1` returned everything for my query). Filter with `query=` JSON (Elasticsearch-style query_string), e.g.
  `{"query":{"query_string":{"query":"titulo:(Madrid) AND ambito@codigo:2"}}}` -> 136 hits. (`ambito` codes: 1 Estatal, 2 Autonómico.) Note a title-text filter "Madrid" is only a heuristic; laws that don't say "Madrid" in the title would be missed.
- `/id/{ID}` (bare) and `/id/{ID}/texto` accept ONLY `Accept: application/xml` (JSON -> 400 mime error); `/metadatos`, `/analisis`, `/texto/indice` answer JSON [V]. Sub-resources: 
  - `/id/{ID}/metadatos` -> id, ambito, departamento, rango, fecha_disposicion, numero_oficial, titulo, diario, fecha_publicacion, diario_numero, fecha_vigencia, estatus_derogacion, fecha_derogacion, vigencia_agotada, `estado_consolidacion` (3 Finalizado / 4 Desactualizado), `url_eli`, `url_html_consolidada`.
  - `/id/{ID}/analisis` -> materias; `notas` (e.g. "Publicada en el BOCM núm. 177, de 27 de julio de 2001"); `referencias.anteriores` / `referencias.posteriores` (list of modifying/correcting/annulling acts with relation text: SE MODIFICA, SE DEROGA, SE AÑADE, SE CORRIGEN errores, CORRECCIÓN de errores, SE DECLARA, Recurso...). **Shape is inconsistent**: `posteriores` can be a list-of-dicts or a single dict, `posterior` can be list or dict, `notas.nota` can be string or list. Parse defensively.
  - `/id/{ID}/texto` -> whole consolidated text, XML `<bloque id= tipo= titulo=><version id_norma= fecha_publicacion= fecha_vigencia=><p class=...>`. Ley 9/2001: 1.4 MB, 388 blocks, 592 `<version>` elements, 23 distinct vigencia dates. Classes seen: articulo, parrafo, parrafo_2, centro_redonda..., tables as `<table>` (DL 1/2010 has 16), `<blockquote>`.
  - `/id/{ID}/texto/indice` (block list with `fecha_actualizacion` and url), `/id/{ID}/texto/bloque/{blockid}` (e.g. `a3`, `preambulo`, `tpreliminar`).
  - `datos-auxiliares/ambitos` -> 404 (not supported under that name); `/metadatos/eli` -> 404.
- **Date-based retrieval is NOT server-side**: `/texto?fecha_vigencia=20100101` -> 400 "Parámetros no soportados". You get all versions in one payload and must pick, per block, the latest `version` with `fecha_vigencia <= target`. Each version carries `id_norma` = the amending norm (BOE-A-... or BOE-A-yyyy-9xxxx / "BOCM-m-" id for BOCM-originated items) and `fecha_publicacion` = **the date that amending norm was published in its own journal; for Madrid laws that is the BOCM date** (e.g. Ley 14/2001 -> 2001-12-28, matches BOCM). So it provides BOCM originating-publication dates for free.
- Human-facing versioned URLs [V HEAD 200]: `https://www.boe.es/eli/es-md/l/2001/07/17/9/con/20100101` (ELI + `/con/YYYYMMDD` = consolidated as of date); `https://www.boe.es/buscar/act.php?id=BOE-A-2001-18984` (redirects to doc.php); PDFs `https://www.boe.es/buscar/pdf/2001/BOE-A-2001-18984-consolidado.pdf` and `.epub` (appeared in search results [V exists in results, not downloaded]).
- Rate: no documented limit; I made ~60 calls with 1 s spacing without issue.

### Quirks relevant to using it as an oracle
1. **Staleness**: Ley 9/2001 is flagged "Desactualizado" (estado 4) yet has versions to 2026-06-16; always read `estado_consolidacion` and `fecha_actualizacion` and exclude "Desactualizado" norms or at least treat diffs as suspect after the last version date.
2. **Identifiers**: Madrid-origin decreto legislativo consolidated items have ids like `BOCM-m-2010-90068` (DL 1/2010) and `BOCM-m-2006-90012` (DL 1/2006), their versions reference `BOE-A-2010-90068`. Corrections of errors are objects like `BOE-A-2023-90009` (appear as a version `id_norma`) and `BOCM-m-2023-90050`.
3. **Correction of errors are folded in** the base version: Ley 12/2022 shows two versions both effective 2023-01-11 (original `BOE-A-2023-13538` + correction `BOE-A-2023-90009`), i.e. BOE merges corrections with the same vigencia as the original - a system built from BOCM should treat a "corrección de errores" as retroactive to original in-force date.
4. **Retroactive / deferred effects**: DL 1/2010 has a version with `fecha_vigencia=20230101` but `fecha_publicacion=20230323` (Ley 3/2023 with effect from 1 Jan 2023). Ley 4/2012 has two versions from the same publication (2012-07-10 and 2013-01-01) = staged entry into force. Several Ley 2024-26 amendments are "con efectos desde" earlier dates.
5. **Court annulment**: Ley 2/2003 has a version `20130122` with `id_norma BOE-A-2013-619` (STC annulling art. 33.3). Annulments are "versions" in BOE; in BOCM terms the source would be a TC ruling published in BOE, not BOCM -> out-of-scope for BOCM-only systems, flag expected diff.
6. **Future-dated repeal**: BOE metadata for Ley 9/2001 shows `fecha_derogacion=20270104` (derogated by Ley 10/2026, de 30 de noviembre, de Impulso y Desarrollo Equilibrado de la Región, BOE ref `BOCM-m-2026-90297`) and Ley 8/2005 art. 2 bis modified "con efectos desde el 4 de enero de 2027". Today is 2026-12-12 so the 2027 provisions must NOT be in force at as-of dates before 2027-01-04. Excellent test of date logic.
7. Per-article granularity in BOE blocks is the "bloque" (article, disposition, title heading); BOE uses sub-numbering (`57 bis`, `167 duodecies`) -> id `a167duodecies`-style.

## (b) Comunidad de Madrid's own legislation portal: WLEG

URL root: `https://gestiona.comunidad.madrid/wleg_pub/` (redirects to `.../secure/busquedaAvanzada/buscador.jsf?id=1`) [V]. Called "Legislación de la Comunidad de Madrid" (WLEG), v3.0.15 (16/03/2026). Menu: Búsqueda avanzada, Normativa relevante (id=102), Normativa reciente (103), ELI (104), Qué ofrecemos (105), Ayuda (106). Contact: normascm@madrid.org. [V]

From "Qué ofrecemos" (verbatim substance, [V]):
- Covers laws, decretos legislativos, decretos, acuerdos del Consejo de Gobierno, órdenes, resoluciones, circulares, instrucciones published in BOCM, plus Estatuto/Constitución and some state norms. Texts are "sistematizada, consolidada y concordada".
- Updated daily with new BOCM dispositions; consolidations "pueden tardar más".
- **"WLEG no ofrece las anteriores redacciones"** - only the current consolidated version. History is only via "nota 1" listing amending norms with links to the BOCM PDF. => cannot verify as-of-date text for past dates; only "today". Still the best oracle for **decrees/orders**.
- Consolidated texts have no legal value; only the BOCM PDF is authentic.
- Formats: HTML, Word, PDF. They warn HTML tables are poorly rendered (relevant for tables).
- Search facets: Ámbito, Rango (LEY, DECRETO LEGISLATIVO, DECRETO, ORDEN, ACUERDO, RESOLUCIÓN, CIRCULAR, INSTRUCCIÓN), "Sólo vigentes", date range.
- **No public API found**; JSF/PrimeFaces stateful forms (ViewState) - scraping is awkward. ELI page describes the Madrid ELI implementation (details not read in full; URL pattern unverified).
- `https://www.comunidad.madrid/gobierno/informacion-juridica/legislacion` -> 404; `https://www.bocm.es/legislacion-consolidada` -> 404. [V] There is no consolidated-legislation section on bocm.es itself.

### BOCM itself (the permitted source) - useful facts [V]
- Per-disposition URLs: HTML `https://www.bocm.es/bocm-20181023-36`, PDF `https://www.bocm.es/boletin/CM_Orden_BOCM/2018/10/23/BOCM-20181023-36.PDF`, XML `.../BOCM-20181023-36.xml` (metadata: identificador, fecha_publicacion, diario_numero, seccion, url_html/xml/json_ld, pagina_inicial...), JSON-LD `.json`. The HTML page also shows CVE = id (`BOCM-20181023-36`).
- robots.txt: `User-agent: *`, **`Crawl-delay: 10`**, Disallow list of individual boletín PDFs/paths (a handful of specific dates/documents).
- Aviso legal of bocm.es [V]: info provided "sin garantía" of being updated; reproduction, distribution, commercialization or transformation of the channel's works unauthorised except personal/private use constitutes infringement. => verify reuse before redistributing BOCM text in a published dataset; the case brief obviously authorises processing.

## (c) Other sources

- **Madrid city (Ayuntamiento)**: Cibelex ("base de datos de normativa municipal", created by Junta de Gobierno Dec 2022, published BOCM 29-12-2022 `BOCM-20221229-59` [search snippet; not opened]; ELI for municipal rules; "Observatorio de Normativa Municipal"). Madrid city press: https://diario.madrid.es/blog/notas-de-prensa/el-ayuntamiento-de-madrid-crea-cibelex-la-nueva-base-de-datos-normativa-municipal/ . Direct access: `https://sede.madrid.es/cibelex` -> HTTP 403 (Akamai); `https://cibelex.madrid.es` -> no connection. **Whether Cibelex offers consolidated text per ordinance: unverified.** City "huella normativa" pages on transparencia.madrid.es hold MAIN docs and sometimes text comparisons (e.g. `InformeCambios_20210819.pdf`), useful for context only. The Ayuntamiento also publishes in its own BOAM (e.g. BOAM n.º 10.103, 10 Apr 2026 for Ordenanza 2/2026) - second-order verification.
- **BOE does not consolidate municipal ordinances** (API query `titulo:(Ordenanza) AND titulo:(Madrid)` -> 0 results) [V].
- **Noticias Jurídicas** (noticias.juridicas.com/base_datos/CCAA/ reachable; content nothing machine-friendly; legal terms not read) [U].
- **iberley**: page for Ley 9/2001 exists in search results (iberley.es/legislacion/ley-9-2001-17-jul-c-madrid-suelo-madrid-367359) but fetching gives Cloudflare 403 "Just a moment" [V]; scraping would violate its protection. **vLex, Aranzadi/Wolters Kluwer, Lefebvre: paywalled, not tested** [U].
- **Comunidad de Madrid static PDFs** e.g. `https://www.comunidad.madrid/sites/default/files/doc/vivienda/ley9_2001.pdf` (appears in search; a dated consolidated PDF of Ley 9/2001 incorporating Ley 14/2001, 2/2005, 4/2006, 4/2015 - i.e. stale) [V in results, not downloaded].
- **BOE "Código electrónico"/PDF/EPUB of consolidated**: same data as API.

## Recommended verification design
1. Primary: BOE API `/texto` for Madrid laws/DLegs; compare per block, for several as-of dates (every `fecha_vigencia` boundary and day before), normalising whitespace, typographic quotes, list markers, `<sup>` footnotes.
2. Expect/whitelist known divergences: BOE "Desactualizado"; corrections merged into original; TC annulment versions (no BOCM source); BOE editorial notes; BOE date for versions where publication != entry into force.
3. Secondary: WLEG current text for decrees/orders and as a cross-check on "today". It cannot validate history.
4. Municipal ordinances: no machine oracle verified; use hand-built gold standard from BOCM PDFs of the base text, amending ordinances and corrections (Ordenanza de Movilidad Sostenible candidate), cross-checked with Cibelex/Madrid city sede manually.
5. Use BOCM's own `/analisis`-like facts only via BOE `referencias.posteriores` to cross-check your detected list of modifying acts.

## Legal reuse terms (see also verification_sources_urls.md)
- **BOE** [V, read https://www.boe.es/informacion/aviso_legal/index.php via fetch summary]: reuse for commercial and non-commercial purposes allowed (provided it is not a "actividad administrativa pública"); free, non-exclusive, worldwide licence; must cite source and link to boe.es: "Fuente de los datos: Agencia Estatal Boletín Oficial del Estado" (copies) or "Basado en datos de la Agencia Estatal Boletín Oficial del Estado" (derived/value-added works); each reused consolidated text must say it is "un texto consolidado de carácter meramente informativo"; don't distort, don't imply official status/endorsement, keep last-update date and metadata, identify modifications; excludes domains, design, trademarks; use of API data "bajo su propia cuenta y riesgo"; GDPR/LOPDGDD for personal data. Biblioteca Jurídica Digital works CC BY-NC-ND 4.0 (not our case).
- **WLEG / Comunidad de Madrid** [partly V]: WLEG-specific reuse terms not found. The bocm.es aviso legal reserves IP of the channel and prohibits unauthorised reproduction/transformation other than personal use; WLEG texts are explicitly "sin valor jurídico". Treat as check-only, do not redistribute; ask normascm@madrid.org if needed. Spain's Ley 37/2007 on reuse of public sector information and Madrid's open-data portal (datos.comunidad.madrid) may provide a general reuse licence [U].
- **Private publishers** (iberley, vLex, Aranzadi, Noticias Jurídicas): proprietary; terms unread -> do not scrape/ship their text [U].
