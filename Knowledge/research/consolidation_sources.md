# Sources (accessed 2026-12-12)

Verified = page/API actually fetched and read; Snippet = only search-result summary seen.

## Spanish norms and drafting
- Directrices de técnica normativa (BOE-A-2005-13020), HTML consolidated: https://www.boe.es/buscar/doc.php?id=BOE-A-2005-13020 (Verified; dir. 35-67). PDF: https://boe.gob.es/buscar/pdf/2005/BOE-A-2005-13020-consolidado.pdf (fetch only returned redirect page).
- Código Civil art. 2 via BOE API: https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/BOE-A-1889-4763/texto/bloque/art2 (Verified).
- Santaolalla, "Las directrices de técnica normativa", RAP 170 (2006): https://recyt.fecyt.es/index.php/RAP/article/view/47981 (Snippet).
- BOCM 27-feb-2026 item possibly Madrid's own Directrices: https://www.bocm.es/boletin/CM_Orden_BOCM/2026/02/27/BOCM-20260227-17.PDF (Unreadable; unverified).
- Ley 50/1997 (BOE-A-1997-25336): block index inspected via API only; article content not read. "Real Decreto 1090/2017": not found (see note).

## BOE consolidated legislation
- API docs: https://www.boe.es/datosabiertos/api/api.php (Verified)
- API technical PDF: https://www.boe.es/datosabiertos/documentos/APIconsolidada.pdf (not read)
- FAQ consolidada: https://www.boe.es/datosabiertos/faq/consolidada.php (Verified)
- Live calls: .../id/BOE-A-1978-31229/{metadatos,analisis,metadata-eli,texto,texto/indice,texto/bloque/a135}; .../id/BOE-A-1984-2926/metadatos (Madrid Ley 1/1983) (Verified)
- ELI Madrid example: https://www.boe.es/eli/es-md/l/1983/12/13/1 (from metadata)

## Standards / prior art
- legislation.gov.uk effects: https://legislation.github.io/data-documentation/model/effects.html ; limitations: https://www.legislation.gov.uk/developer/limitations ; CLML reference: https://legislation.github.io/clml-schema/reference.indexUserGuide.html (Snippets)
- Akoma Ntoso v1.0 spec: https://docs.oasis-open.org/legaldocml/akn-core/v1.0/akn-core-v1.0-part2-specs.html ; temporalGroup: https://docs.oasis-open.org/legaldocml/akn-core/v1.0/os/part2-specs/os-part2-specs_xsd_Element_temporalGroup.html ; textualMod discussion: https://lists.oasis-open.org/archives/legaldocml/201902/msg00001.html (Snippets)
- EUR-Lex consolidation notice: https://eur-lex.europa.eu/content/legis/avis_consolidation.html (Snippet)
- LEGI open data: https://www.data.gouv.fr/datasets/legi-codes-lois-et-reglements-consolides ; DILA: https://echanges.dila.gouv.fr/OPENDATA/ (Snippets)
- Etcheverry et al. 2024/25: https://arxiv.org/html/2501.16794v1 (Verified)
- Prior et al. 2025: https://aclanthology.org/2025.nllp-1.29 (Verified abstract-level)
- Palmirani/Gianfelice et al. ICAIL 2013 (https://iris.unito.it/handle/2318/135534); Vagnoni & Palmirani 2025 (https://cris.unibo.it/bitstream/11585/1024381/1/Detecting%20Transitional%20Provisions%20in%20EU%20Legislation.pdf) (Snippets)
- Hariri & Ho 2025: https://arxiv.org/html/2508.19365v1 (Snippet)
- legalize-es: https://github.com/legalize-dev/legalize-es (Verified); mcp-boe: https://mcpservers.org/vi/servers/computingvictor/mcp-boe (Snippet)

## Gaps
Not verified: Ley 50/1997 text; Madrid default vacatio rule; whether BOCM has an official consolidated service; BOE ELI point-in-time URL pattern; Cellar's role in EUR-Lex consolidation; LegalRuleML relevance (background only); BOE `query` syntax for search.
