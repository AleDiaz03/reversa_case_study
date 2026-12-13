# Reversa - company overview

Research date: 2026-12-12. Confidence tags: [H] official/multiple sources, [M] single or secondary source, [L] weak/unverified. Inference is labelled INFERENCE.

## Disambiguation
The right Reversa is **reversa.ai**, Madrid, "regulatory superintelligence" / AI agents for regulatory work (legal/compliance). Operated by Disruptive Labs, S.L. [H: https://reversa.ai]. Unrelated: Reverso, Reversa (various), etc. Substack "Arturo Pérez-Reversa" result is unrelated/unclear [L].

## What they do
- Self-description: "regulatory superintelligence"; understand regulation, connect it to how an organisation works, turn compliance into action [H: https://reversa.ai/careers , https://reversa.ai]. Founder quote: "Reversa is a regulatory system of action." [M: https://tech.eu/2026/11/24/reversa-raises-eur750k-to-automate-regulatory-processes-with-ai-agents/]. Job ad: "the operating system for regulation" [M, via aggregator; see sources].
- Core technical thesis: structure laws, institutions and procedures from **official sources** into a "digital replica of each jurisdiction", then run agents on top to complete tasks end to end [H: tech.eu].
- Claims: access to 15,000+ regulatory sources; 90% less monitoring time, 80% less analysis time; 78% less research time at Rud Pedersen; 99.97% relevant-regulation detection (last 3 months) [self-reported; reversa.ai, tech.eu].
- Security: ISO 27001, GDPR, EU AI Act stated on site [M, self-reported].
- Principles (careers page): every answer traces back to its source; law and engineering work together on each problem; decisions made to last [H].

## Facts
- Founded 2025, Madrid, 1-10 employees (directory) [M: https://fundediq.co/reversa-reversa-ai-funding/].
- Funding: EUR 750k pre-seed, announced ~24 Nov 2026, led by Itnig (fund of Factorial founders); Jobandtalent co-founders and angels (execs from HappyRobot, Fuse Energy, banks/energy groups); supported by Enisa and CDTI Neotec [H: tech.eu; also ffnews, beinsure, inforcapital].
- Programmes: A&O Shearman Fuse, NVIDIA Inception-type AI startup programme, Google for Startups [M: careers page].
- Plans: expand international regulatory coverage; sector solutions (financial services, energy, real estate); agents for urban-planning/land-use permitting; hire engineering, product, commercial [H: tech.eu].
- Hiring signals: "Founding Forward Deployed Engineer (FDE)" (commercial + regulatory depth + technical skill, AI-native); another ad seeking "AI-native engineer" owning pieces of "the operating system for regulation"; Madrid, mostly in office; ad claims ~100% MoM growth, Fortune 500 customers (marketing claims) [M-L: jobtoday / jobijoba listings, original pages returned 410 or not retrievable; details only via search snippets]. No stack (languages, DBs) found publicly.

## Vocabulary Reversa uses
regulatory superintelligence; Radar; agents; regulatory sources; digital replica (of a jurisdiction); system of action / operating system for regulation; end to end; traceable to source / citations; regulatory monitoring; public affairs; legislative tracking; MCP integrations; evidence files; forward deployed engineer; AI-native.

## Implications for the BOCM take-home (INFERENCE throughout)
- "Digital replica of a jurisdiction" built from official sources maps directly onto a Madrid-region consolidated-text layer from BOCM only. Expect them to value a structured, versioned norm model (norm > article > version with validity dates) rather than a flat text dump.
- "Every answer traces back to its source" implies **provenance per article version** (which BOCM publication/ID/date/URL/page introduced each text) is likely the headline requirement, not an extra.
- Point-in-time correctness ("text in force on date X") with explicit handling of entry-into-force vs publication date, vacatio legis, derogations, corrections of errors (correcciones de errores), annulments, temporary/transitional rules.
- Honesty about uncertainty: flag amendments the system could not apply confidently (human review queue) over silently wrong text. Given "99.97%" style claims they care about measurable accuracy: include a small evaluation set / checks.
- Product fit: Reversa already ingests Comunidad de Madrid bulletins for ICAM's "Normativa al día" (analytical summaries identifying changes per provision) [H: https://web.icam.es/el-icam-incorpora-nuevas-mejoras-en-la-plataforma-normativa-al-dia/]. So amendment-detection and per-provision change summaries are directly relevant; consolidation is a plausible infra component for Radar/Q&A/compliance agents.
- FDE/AI-native culture: pragmatic end-to-end pipeline, LLM use where appropriate but deterministic/auditable where legally critical, clear README and tradeoffs.
- Note: no public source says how Reversa itself does consolidation, nor mentions BOE/BOCM consolidation explicitly. Fully inference.
