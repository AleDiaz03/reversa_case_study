# URLs, endpoints, terms (V = fetched OK 2026-12-12; U = unverified)

## BOE open-data API (V)
- List/search (JSON or XML): `https://www.boe.es/datosabiertos/api/legislacion-consolidada?limit=-1&query={"query":{"query_string":{"query":"titulo:(Madrid) AND ambito@codigo:2"}}}` (header `Accept: application/json`; URL-encode query) -> 136 hits
- Metadata (JSON ok): `.../legislacion-consolidada/id/BOE-A-2001-18984/metadatos`
- Analysis, modifiers, BOCM note (JSON ok): `.../id/BOE-A-2001-18984/analisis`
- Index of blocks (JSON ok): `.../id/BOE-A-2001-18984/texto/indice`
- Full text with all versions (XML only): `.../id/BOE-A-2001-18984/texto`
- One block (XML): `.../id/BOE-A-2001-18984/texto/bloque/a3`
- Docs of API: https://www.boe.es/datosabiertos/ (U not opened)
- HTML consolidated: `https://www.boe.es/buscar/act.php?id=BOE-A-2001-18984` ; by date `https://www.boe.es/eli/es-md/l/2001/07/17/9/con/20100101` (HEAD 200)
- PDF/EPUB: `https://www.boe.es/buscar/pdf/2001/BOE-A-2001-18984-consolidado.pdf`, `https://boe.es/buscar/epub/2026/BOE-A-2026-18283-consolidado.epub` (seen in search results)
- Non-consolidated doc page for BOCM-hosted items: `https://www.boe.es/buscar/doc.php?id=BOCM-m-2026-90297` (Ley 10/2026) (V)
- Legal notice: https://www.boe.es/informacion/aviso_legal/index.php (V). Terms: commercial/non-commercial reuse OK; cite "Fuente de los datos: Agencia Estatal Boletín Oficial del Estado" / "Basado en datos de la Agencia Estatal Boletín Oficial del Estado"; state text is consolidated for information only; keep date and metadata; no implied endorsement/official status; API use at own risk.

## Madrid WLEG (V)
- Root: https://gestiona.comunidad.madrid/wleg_pub/
- Search: https://gestiona.comunidad.madrid/wleg_pub/secure/busquedaAvanzada/buscador.jsf?id=101
- Qué ofrecemos (scope, no old versions, no legal value): https://gestiona.comunidad.madrid/wleg_pub/secure/queOfrecemos/queOfrecemos.jsf?id=105
- ELI: https://gestiona.comunidad.madrid/wleg_pub/secure/quienesSomos/eli.jsf?id=104
- Normativa relevante: https://gestiona.comunidad.madrid/wleg_pub/secure/normativaRelevante/normativaRelevante.jsf?id=102 ; reciente: `.../normativaReciente/normativaReciente.jsf?id=103`; ayuda `.../ayuda/ayuda.jsf?id=106`
- Contact: normascm@madrid.org
- Reuse terms: none found specific to WLEG [U]. bocm.es aviso legal (V) https://www.bocm.es/aviso-legal : IP reserved, unauthorised reproduction/transformation (except personal/private) prohibited; no guarantee of currency.

## BOCM (V)
- Home https://www.bocm.es/ ; robots https://www.bocm.es/robots.txt (Crawl-delay: 10)
- Disposition: HTML `https://www.bocm.es/bocm-YYYYMMDD-N`; PDF `https://www.bocm.es/boletin/CM_<Seccion>_BOCM/YYYY/MM/DD/BOCM-YYYYMMDD-N.PDF` (section folder varies: CM_Orden_BOCM seen); XML `.../BOCM-YYYYMMDD-N.xml`; JSON-LD `.../BOCM-YYYYMMDD-N.json`
- Examples: https://www.bocm.es/bocm-20181023-36 ; https://www.bocm.es/boletin/CM_Orden_BOCM/2021/11/19/BOCM-20211119-41.PDF ; https://www.bocm.es/boletin/CM_Orden_BOCM/2026/05/07/BOCM-20260507-49.PDF ; https://www.bocm.es/boletin/CM_Orden_BOCM/2021/09/16/BOCM-20210916-74.PDF
- No consolidated-legislation page on bocm.es (`/legislacion-consolidada` 404).

## Madrid city
- Cibelex press note: https://diario.madrid.es/blog/notas-de-prensa/el-ayuntamiento-de-madrid-crea-cibelex-la-nueva-base-de-datos-normativa-municipal/ (search result, U not opened)
- Creation agreement in BOCM: https://www.bocm.es/boletin/CM_Orden_BOCM/2022/12/29/BOCM-20221229-59.PDF (search result, U)
- sede.madrid.es/cibelex -> 403 (V); cibelex.madrid.es -> unreachable (V)
- Transparency/huella normativa Movilidad Sostenible 2021: https://www.madrid.es/FWProjects/transparencia/InformacionJuridica/HuellaNormativa/Ordenanzas/OrdMovilidadSostenible2021/Ficheros/InformeCambios_20210819.pdf (search result, U)
- Reuse terms of madrid.es/Cibelex: unverified.

## Others
- Noticias Jurídicas CCAA: https://noticias.juridicas.com/base_datos/CCAA/ (reachable; terms not read, U)
- iberley Ley 9/2001: https://www.iberley.es/legislacion/ley-9-2001-17-jul-c-madrid-suelo-madrid-367359 (Cloudflare challenge; do not scrape)
- comunidad.madrid Ley 9/2001 PDF (stale): https://www.comunidad.madrid/sites/default/files/doc/vivienda/ley9_2001.pdf
- vLex, Aranzadi, Lefebvre, Wolters Kluwer: not tested, paywalled, proprietary terms.

## Scratch files (not deliverables)
/private/tmp/claude-501/s/996379902143/scratchpad/w/ (mad.json = list of 136 Madrid autonomic items; s9.xml = Ley 9/2001 full text/versions) and helper scripts an.py, vers.py, nt.py in /private/tmp/claude-501/s/996379902143/scratchpad/
