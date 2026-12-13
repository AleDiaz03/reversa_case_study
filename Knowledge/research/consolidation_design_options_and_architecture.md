# Design options and recommended architecture for BOCM-only consolidation

Everything here is **[I] inference** unless tagged otherwise; evidence tags refer to the sibling notes.

## 1. Problem decomposition
Input: stream of BOCM publications (original norms, amending norms, correcciones de errores, court-ruling notices). Output: for each article (and ideally apartado), the text in force on date D, plus the list of publications it derives from.
Sub-problems: (a) segment documents into hierarchical units; (b) detect amending instructions; (c) resolve target + operation + new text + effect date; (d) apply to the tree in the correct order; (e) answer point-in-time queries; (f) show provenance and uncertainty.

## 2. Extraction approach options

| Option | Pros | Cons | Fit |
|---|---|---|---|
| Rule-based (regex/grammar over texto marco + quoted block) | Deterministic, auditable, cheap; Directrices (dir. 55-58, 61) make the happy path very regular [V] | Brittle on free-form phrasing, word-level edits, multi-target sentences, old-style drafting | Great for the ~70-80% regular cases (**guess, measure it**) |
| LLM end-to-end ("apply this amendment to this article, return new article") | Handles variety; Etcheverry: GPT-4 avg word error 9.4 on simple cases [V] | Silent errors; Prior et al.: exact match 50%/20% (single/multi-step) despite 93-99% similarity [V]; tables fail; no structured provenance | Poor as sole method |
| LLM extraction to **structured operation** (target path, op, anchor text, new text) + **deterministic applier** | Verifiable: new text is copied from the quoted block, not generated; operations can be validated against the tree | Needs schema, validation, retry | Best LLM use |
| Hybrid (recommended) | Rules first; LLM for residual/ambiguous; deterministic applier; verifier; human review queue | More components | Recommended |

Key principle [I]: **the LLM should never be the author of legal text.** Copy the quoted «…» text verbatim from the source; LLM only classifies/locates. Verify that the output text is a substring of the source (for replace/add) or that deletions match existing text.

## 3. Data model

### 3.1 Document / structure
```
Norm(work_id, bocm_ref, type, number, title, disposition_date, publication_date, bocm_issue, eli_like)
Unit(unit_id [stable, internal], norm_id, kind{article,apartado,letra,DA,DT,DD,DF,anexo,rubric}, parent_id, ordinal_key, label_current_at_t)
UnitVersion(unit_id, text, label, valid_from, valid_to, source_pub_id, op_id, status)
```
- Stable internal id vs. displayed label: needed for renumbering cascades; labels are versioned attributes (BOE ids are label-based, a known weakness for this [V ids; I]).
- Granularity: version at *article* level for output (BOE-compatible) but keep sub-units internally to apply partial edits; recompute article snapshot after each op.

### 3.2 Operations (amendment as patch on the tree)
```
Operation(op_id, source_pub_id, source_span, instruction_text,
          op_type{REPLACE,ADD,DELETE,REPEAL,RENUMBER,MOVE,SUBSTITUTE_TEXT,SUSPEND,EXTEND,REPLACE_ANNEX,NONE},
          target_norm, target_path[art,ap,letra,...], anchor{before/after/at_end}, 
          old_text?, new_text?, effective_from, effective_to?, effect_basis{explicit,default_rule,unknown},
          confidence, extraction_method{rule,llm,human}, review_status)
```
Rules: SUBSTITUTE_TEXT carries old/new string and occurrence selector; REPEAL of a unit yields version with status=derogated (keep the text for history, show "sin contenido" for current); RENUMBER emits label changes only, text untouched.

### 3.3 Bitemporal semantics
- **Valid time**: [valid_from, valid_to) = when the text is legally in force (entry into force/effect, incl. retroactive and deferred).
- **Publication time**: the BOCM date; versions ordered by valid_from, then publication date, then document order within the same act (dir. 60: ordered by internal order) [V dir. 60].
- **Transaction/system time**: when we ingested/derived it; a corrección de errores creates a *new transaction* revising an existing valid-time version (not a new valid-time version) [BOE folds corrections into the initial version: V].
- Query `text_at(unit, D, as_of=T)`: valid at D, using knowledge at T. Default T=now. Useful for reproducible evaluation and for honest answers ("as of the publications we processed").
- **Effect date resolution**: explicit date in instruction > unit/disposition "entrada en vigor" clause of the amending act (per-unit if phased) > default "día siguiente al de su publicación"/20 days if stated by law > unknown (flag). Never silently default; record `effect_basis`.

### 3.4 Provenance
Every UnitVersion -> Operation -> (BOCM publication id, page/offset span, quoted source text hash). Output per article: ordered list `[(pub_id, pub_date, effective_date, op_type, link)]` (BOE analog: version.id_norma + note [V]). Include `extraction_method` and `confidence`.

## 4. Pipeline (recommended architecture)

```
BOCM fetch -> parse to structured doc (PDF/HTML -> headings, articles, quoted blocks)
   -> classify publication (original norm | amending | corrección | sentencia | other)
   -> [original norm] create base tree, valid_from = effective date
   -> [amending] segment instructions (artículo/Uno/Dos + texto marco + «quoted»)
        -> rule parser -> Operation (confidence high)  \
        -> LLM structured extractor for residual        > candidate ops
   -> validators (target exists in tree@date? text anchor found? quoted text verbatim? numbering consistent?)
   -> effect-date resolver (reads the disposition on entrada en vigor/transitorias)
   -> deterministic applier (ordered by effective date then pub order; rebuilds article snapshots)
   -> store (versions, ops, provenance) -> query API / UI (point-in-time + diff + sources)
   -> review queue (low confidence/failed validation) -> corrections feed back as gold data
```
Ordering subtlety [I]: apply in *valid-time* order but ops may be published out of order (A published first but effective later; B published later but effective earlier). Recompute from scratch for each norm (event-sourcing/replay) rather than in-place mutation -> deterministic and fixes late-arriving corrections.

## 5. Handling hard cases (summary)
| Case | Strategy |
|---|---|
| Amending an amendment / bis-ter targets | Resolve against tree *as of the op's effect date*; if absent -> unresolved op, review |
| Renumbering | Stable ids; RENUMBER op; cross-reference rewriting only when the act states it; else flag stale refs |
| Multi-target sentence | One Operation per target, sharing the quoted block split by apartado number |
| Word-level substitution | Require unique match of old_text in the unit; multiple/zero match -> review |
| Tables/annexes | Replace whole annex; show as block with "no diff available"; do not LLM-edit cells (tables failed in Etcheverry [V]) |
| Corrección de errores | Separate op class REVISE; patches the version(s) it targets; keep both |
| Court annulment | Op type ANNUL with effect per ruling text; text kept but status=annulled; usually manual |
| Transitional rules | Attach as note to affected units, don't alter text |
| Tacit repeal / indirect modification | Out of scope; surface as "possible tacit effects not reflected" disclaimer (BOE has the same limit [V]) |
| Texto refundido | New work; mark predecessor norms as derogated-by |
| OCR/format noise | Normalise whitespace/quotes before substring checks |

## 6. Evaluation
Ground truth options: (1) BOE consolidated versions of Madrid *laws* (ambito=2, dept 8131) [V exist]; compare per block, per date. BOE is evaluation-only, not a source. (2) Hand-annotated gold set: ~50-100 amending acts with operations labelled (target, op, effect date). (3) Consistency checks without gold: every ADD must make unit appear; every quoted text must appear verbatim in the final text.
Metrics [I]:
- **Operation-level**: precision/recall/F1 by op_type; target-path exact match; effect-date accuracy.
- **Text-level**: *exact-match* of article text vs BOE (primary), normalized exact-match (whitespace/quotes), word error rate (secondary). Do **not** rely on similarity scores (Prior et al.: 93-99% similarity but 20-50% exact match [V]).
- **Version-level**: version boundaries (dates) match; number of versions.
- **Coverage**: % operations auto-resolved vs sent to review; % articles with any unresolved op.
- **Calibration**: confidence vs actual correctness (reliability diagram); error rate at the auto-accept threshold.
- Stratify by op type, drafting style, norm rank, year.
Caveats: BOE only consolidates express changes, and its own lag (1-3 days) and informational status mean mismatches may be BOE errors -> manual adjudication [V FAQ].

## 7. Failure modes
Wrong target after renumbering; duplicate anchor text; missing earlier amendment (chain break); wrong effect date (vacatio, phased entry, retroactivity); amendments published in a different gazette (BOE/Europa) affecting Madrid norms (out of scope with BOCM-only -> flag as "may be affected by publications outside BOCM"); corrections applied twice; LLM paraphrase instead of copying; table/annex mangling; PDF extraction errors dropping words in the quoted text; implicit modifications ("referencias a X se entenderán hechas a Y"); norms repealed in whole; amendments to Madrid norms by *State* law or by Asamblea ley appearing only in BOE; sentencias.

## 8. Presenting uncertainty
- Per-version status chip: **Verified** (rule-parsed + validators pass), **Machine-extracted** (LLM, passed validation), **Needs review** (shown with banner, text withheld or marked), **Human-confirmed**.
- Show the *evidence*: highlighted source instruction and quoted block next to the version; diff between consecutive versions.
- For a date query where unresolved ops exist for the unit, return the best text *plus* "possible pending changes: [pub links]" (analogy: legislation.gov.uk unapplied effects [V]; BOE `estado_consolidacion=desactualizado` [V]).
- Explicit scope disclaimer: only BOCM, only express modifications, informational (as BOE/EUR-Lex [V]).
- Return `as_of` coverage date (last BOCM issue processed).

## 9. Human-in-the-loop
Triage by (confidence, op type, validator failure). Reviewer UI: source PDF snippet, parsed op, tree-before/after diff, accept/edit/reject; reviewed ops become regression tests and few-shot/fine-tune data. Sample a % of auto-accepted ops for audit.

## 10. Trade-offs and recommendation
- Start rule-first; it's enough for a take-home and gives defensible accuracy numbers. Add LLM only for residual instructions, with deterministic applier.
- Event-sourced replay > mutable state.
- Article-level output (BOE-compatible) with sub-article ops internally.
- Choose the **scope honestly**: a small, well-chosen set of Madrid norms with their amendment chains beats broad shallow coverage; show failure analysis.
- Export optional: Akoma Ntoso `textualMod`/`temporalGroup` or ELI-like URIs for interoperability (nice-to-have).
- Time-box decisions: (1) fix data model + provenance, (2) rule parser for replace/add/delete/derogate, (3) point-in-time query, (4) evaluate vs BOE on 3-5 Madrid laws, (5) LLM fallback if time.
