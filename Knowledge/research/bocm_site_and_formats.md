# BOCM: site structure, URL patterns, formats (hands-on findings, 2026-12-12)

Verified = fetched with curl/WebFetch during this investigation (about 40 polite requests, 5-10 s apart). "UNVERIFIED" = inferred or not tested.

## 1. Platform
- Drupal 7 site (Sede Oficial del BOCM), `https://www.bocm.es`. Run by the Organismo Autonomo BOCM (Ley 28/1997), regulated by Decreto 126/2022 (edicion electronica y sede electronica).
- Published every day except Sundays, Viernes Santo, 25 Dec and 1 Jan (source: https://www.bocm.es/que-es-bocm). Checked: bulletins 292 (Sat 5 Dec 2026), 293 (Mon 7 Dec), ..., 298 (Sat 12 Dec). Roughly 300 issues/year. Numbering = issue number within the year ("Boletin Num. 298").
- Plain `curl` works (no JS, no captcha). Server sends `Cache-Control: max-age=300`, `X-Drupal-Cache`.

## 2. URL patterns (all verified unless stated)
| Thing | Pattern | Example |
|---|---|---|
| Latest bulletin | `/ultimo-bocm` | |
| Bulletin page (HTML summary) | `/boletin/bocm-YYYYMMDD-N` (N = issue no.) | https://www.bocm.es/boletin/bocm-20261212-298 |
| Full bulletin index | `/boletin-completo/BOCM-YYYYMMDD/N` | https://www.bocm.es/boletin-completo/BOCM-20261212/298 |
| Bulletin summary XML | `/boletin/CM_Boletin_BOCM/YYYY/MM/DD/BOCM-YYYYMMDD{N}.xml` (N not zero padded, appended directly) | https://www.bocm.es/boletin/CM_Boletin_BOCM/2026/12/12/BOCM-20261212298.xml |
| Bulletin summary PDF | same with `.PDF` | .../BOCM-20261212298.PDF |
| Whole-bulletin PDF | `/boletin/CM_Boletin_BOCM/YYYY/MM/DD/{N*100 zero-padded 5}.PDF` e.g. `29800.PDF` | .../2026/12/12/29800.PDF |
| Disposicion HTML | `/bocm-YYYYMMDD-K` (K = insertion number within that day's bulletin) | https://www.bocm.es/bocm-20261118-1 |
| Disposicion XML / JSON-LD / PDF / EPUB | `/boletin/CM_Orden_BOCM/YYYY/MM/DD/BOCM-YYYYMMDD-K.{xml,json,PDF,epub}` | https://www.bocm.es/boletin/CM_Orden_BOCM/2026/11/18/BOCM-20261118-1.xml |
| ELI | `/eli/es-md/{type}/{YYYY}/{MM}/{DD}/{number}` (+ `/dof`, `/con`, `/dof/spa/pdf` etc.) | https://www.bocm.es/eli/es-md/l/2026/11/11/9 |
| ELI browse | `/eli/es-md` -> types `a, d, dlg, l, o, res` -> year -> month | https://www.bocm.es/eli/es-md/l (laws listed from 2009 on) |
| Search | `/advanced-search?...` (GET) | see section 4 |

The disposicion ID `BOCM-YYYYMMDD-K` is also the CVE (Codigo de Verificacion Electronica) printed at page foot, and the ELI `id_local`. K is the insertion number *within that bulletin* (not per section). Pre-2011-ish K appears to be a running number (e.g. `BOCM-20100629-353`; the HTML header shows "353353"). Law ID examples: Ley 2/2010 = BOCM-20100629-353; Ley 9/2026 = BOCM-20261118-1.

## 3. Formats available
- **Per-disposicion XML** (best entry point). `<documento><metadatos>` (identificador, origen_legislativo, departamento, rango, fecha_publicacion, fecha_disposicion, titulo, diario_numero, pagina_inicial/final, seccion, url_html/xml/json_ld/pdf/epub, optional `consolidada_por`), `<metadatos_eli>` (RDF/XML, only when ELI registered), `<analisis>` (seccion, apartado, organismo, tipo_disposicion), `<texto>` (flat plain text, NO inner tags: headings are just lines such as `Artículo 1.  Title.`).
- **JSON-LD** (`.json`): schema.org `Legislation` with `legislationIdentifier`, `legislationDate`, `datePublished`, `text` (flat string).
- **HTML**: text in `<parrafo alineacion="...">` custom elements inside `<p style=...>`; header blocks `#cabeceras`, `#numIns`, `#entradilla`, `#cuerpo`; ELI as RDFa `<meta>`; tables/formulas may be GIF images (`/boletin/images/YYYYMMDD_NNN_DISPOSICIONES/NNNNNNNN.GIF`). Page carries a disclaimer: HTML text "no es necesariamente exacto y completo"; only the signed PDF is authentic.
- **PDF** per disposicion (digitally signed, authentic; text-extractable with pdftotext, 2-column-free single column, hyphenated line breaks "Presupues-/tos"). Also whole-bulletin PDF and summary PDF.
- **EPUB** per disposicion (2025-2026 items; absent in the 2010 sample: no `url_epub` key).
- **Bulletin summary XML** (`<sumario>`): `secciones/seccion/apartado/organismo/disposicion` with identificador, titulo and per-format URLs. 105 disposiciones in bulletin 297; sections I, III, IV, V present that day.
- **RSS**: `/rss` page lists 3 feeds: `/boletines.rss` (last 20 bulletins), `/sumarios.rss` (last 20 summaries, contents embedded in description), `/ultimo-boletin.xml` (ordenes of the latest bulletin). All verified, RSS 2.0.
- **Sitemap**: `/sitemap.xml` -> 404. A human `/mapa-web` exists (not inspected).
- **Open data / API**: no documented API found on bocm.es. The footer links to https://www.comunidad.madrid/gobierno/datos-abiertos (not inspected for a BOCM dataset: UNVERIFIED). The per-document `.xml/.json` and the search are the de facto API.
- **ELI**: yes, ELI jurisdiction `es-md`, ELI ontology RDF in XML and RDFa in HTML. Types: `l` ley, `d` decreto, `dlg` decreto legislativo, `o` orden, `a` acuerdo, `res` resolucion. Each registered norm has two members: `/dof` (diario oficial, the published text, with pdf/html/epub expressions) and `/con` (consolidated, `eli:consolidates`/`consolidated_by`). Search page has checkboxes "Con registro ELI" (`eli=1`) and "Con recurso consolidado" (`eli_consolidated=1`).
- **Consolidated text is NOT hosted on bocm.es**: `/eli/.../con` 301-redirects to `https://gestiona.comunidad.madrid/wleg_pub/servlet/Servidor?opcion=VerHtml&nmnorma=NNNNN` (Comunidad de Madrid legislation DB). XML field `<consolidada_por>` holds that URL. Ley 9/2026 (published 18 Nov 2026) already had it; Ley 8/2026 (10 Nov 2026) had ELI but no `consolidada_por` yet (lag). That external DB is a different source: for the case ("only BOCM") it can at most be used for verification (flag to the user).

## 4. Search (`/advanced-search`, GET, Drupal Search API view)
Parameters (verified from form): `search_api_views_fulltext_1` (full text), `field_issuing_authority`, `field_bulletin_field_bocm_number` (issue no.), `field_bulletin_field_date_y_hidden[year]` (options 2010..2026 only), `field_internal_reference`, `field_bulletin_field_date[date]` and `field_bulletin_field_date_1[date]` (dd-mm-yyyy range), `field_orden_seccion` (term ids: I Comunidad de Madrid, II Estado, III Administracion Local, IV Justicia, V Otros anuncios), `field_orden_apartado_1` (A Disposiciones Generales, B Autoridades y Personal, C Otras Disposiciones, D Anuncios), `field_orden_tipo_disposicin_1` (ACUERDO ... CORRECCION, DECRETO, DECRETO LEGISLATIVO, LEY, MODIFICACION, ORDEN, REGLAMENTO, RESOLUCION ...), `eli`, `eli_consolidated`, plus organism selects per section. Results: ~10 rows/page (pagination via `page=N`, not tested beyond first page), each row with links to PDF/HTML/EPUB/XML/JSON. Search coverage in the UI starts in **2010** (year selector); 2010 results confirmed (Ley 2/2010 etc.).
robots.txt disallows `/search/` but NOT `/advanced-search`; see licensing file.

## 5. Bulletin section hierarchy (as in XML `seccion`/`apartado`)
- I. COMUNIDAD DE MADRID: A) Disposiciones Generales; B) Autoridades y Personal; C) Otras Disposiciones; D) Anuncios.
- II. DISPOSICIONES Y ANUNCIOS DEL ESTADO
- III. ADMINISTRACION LOCAL (AYUNTAMIENTOS): subapartados OTROS ANUNCIOS, CONTRATACION, LICENCIAS, OFERTAS DE EMPLEO, ORGANIZACION Y FUNCIONAMIENTO, PERSONAL, REGIMEN ECONOMICO, URBANISMO.
- IV. ADMINISTRACION DE JUSTICIA
- V. OTROS ANUNCIOS (private advertisers, cooperatives, etc.)
Note the BOCM sections differ from the generic "II Autoridades y Personal / III Justicia / IV Local" scheme: in BOCM, "Autoridades y Personal" is an *apartado* (B) inside section I. Organism names change with each government reshuffle (many `[obsolete]` Consejeria names in the filter list): do not use organism as a stable key.
