# Case brief: analysis

Source: `reversa_case_brief.pdf` (1 page, "Take-home: consolidated law from one gazette").

## Verbatim summary of the brief

**The problem.** The BOCM (Boletín Oficial de la Comunidad de Madrid, bocm.es) publishes laws, decrees, orders and municipal ordinances as they are approved. When a later act changes one of them, the BOCM publishes the change. It does not maintain the resulting consolidated text.

**Expected outcome.** A system that, using the BOCM as its only source, produces the consolidated text of the norms it publishes. For any article of any norm, we should be able to see the text in force on a given date and the publications it comes from. Other consolidated sources may be used to check results, not to produce them.

**What to hand in.**
1. A Git repository they can run.
2. The results the system produced.
3. A short document with: decisions made and why, limitations and problems found, and what I would do next.

## Hard constraints (explicit)
- **Only source = BOCM.** No BOE consolidated text, no commercial databases as inputs. They can be used purely as a verification oracle.
- **Scope = "the norms it publishes"**: laws, decrees, orders, municipal ordinances (multiple norm types, multiple issuers, incl. local administration).
- **Granularity = article level**, queryable **by date** ("text in force on a given date").
- **Provenance**: for each article text, list the publications (BOCM disposiciones) it comes from.
- **Runnable**: a Git repo they can run (clear README, reproducible setup, ideally one command, deterministic, sample data/cached inputs).
- **Results are a deliverable**: commit or ship the produced consolidated outputs.
- **Short** decision document: decisions + why, limitations/problems, next steps.

## Implicit expectations (inferred, to verify against company research)
- They care about *honesty about limits* (the brief explicitly asks for "limitations and problems you found").
- No fixed scope given: I must choose which norms / how many / which date range. Choosing and justifying scope is part of the test.
- No fixed tech, language or format specified: freedom (and risk).
- "Text in force on a given date" implies a **temporal model** (entry into force, vacatio legis, derogations, effect date ≠ publication date).
- "The publications it comes from" implies **provenance / lineage** per article version.
- "Any article of any norm" implies generality, but realistically a subset will be handled; state coverage and confidence.
- Interview is Monday (final round); document + live defence likely. Prepare to explain trade-offs, demo, and failure cases.

## Key ambiguities to resolve by decision (and document)
1. Scope of norms/time range (whole BOCM history vs. curated set).
2. How to treat what can't be parsed automatically: flag as "needs review" vs. best effort.
3. LLM use vs. deterministic rules (reproducibility, cost, hallucination risk).
4. Representation of "in force": publication date vs. entry-into-force date vs. explicit effective dates.
5. Corrections of errors (corrección de errores): retroactive to original publication?
6. Court annulments, suspensions, and references to other jurisdictions' laws (BOE acts that modify Madrid law are *not* in the BOCM — a limitation of "BOCM only").
7. Evaluation: how to measure correctness against external consolidated sources.

## Core challenge, stated plainly
Turn a stream of *amending instructions written in natural language* ("Se modifica el artículo 5, que queda redactado como sigue: …") into *structured operations on an article tree*, apply them in date order, keep version history with provenance, and expose point-in-time queries.

## Suggested deliverable skeleton (draft)
- `README` (run instructions, 1 command), `docs/decisions.md` (the short document, ~2-3 pages)
- Pipeline: fetch → parse into article tree → detect amendment operations → apply → version store → query CLI/API → report/validation vs. external consolidated source
- Output: per-norm consolidated JSON/Markdown with per-article version intervals `[valid_from, valid_to)` + source publication IDs
- Tests on a curated set of norms with known tricky cases
- A "limitations & problems" section populated with concrete evidence (examples that failed)

*(See the other files in this folder for company research, BOCM technical findings, domain/legal-drafting research, and verification sources.)*
