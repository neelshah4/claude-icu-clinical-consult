# icu-clinical-consult — history

Version notes, dated rationale, and the case-derived failure-mode table, moved out of SKILL.md
during the 2026-09-08 word-count audit. Open this file to see why a rule exists or how the
skill evolved; SKILL.md itself states only the current rule.

## Cefoxitin/B. fragilis case (2026-05) — why Phase 0.5 exists

Phase 0.5 (Antimicrobial Spectrum Pre-Flight Gate) exists because of this failure: a
cefoxitin/Bacteroides spectrum question was answered with confident teaching-cadence
resistance percentages (15–30% in the US) that were never verified. Actual US data is
~3.5% for BFSS; Japanese SSI data (65%) had been conflated with the US figure. The
clinical recommendation was still defensible on Pseudomonas/Enterococcus/AmpC grounds,
but the anaerobic argument was wrong. Lesson: antimicrobial spectrum questions need a
hard verification gate BEFORE the argument is constructed, not after — surveillance
percentages are time-varying, geography-specific, source-specific, never general medical
knowledge. This is the case that added Mode C, Phase 0.5, the Phase 3 rename to
"Citation & Numeric-Claim Validation," and the explicit geography cross-check rule.

## Known Failure Modes

| Failure mode | Why it happens | Guard |
|---|---|---|
| **Confident teaching-cadence number that's wrong** | Fluent attending-voice prose makes an unverified resistance %, mortality rate, or NNT sound authoritative (the 2026-05 cefoxitin case above). | Phase 3B fabrication-audit on every numeric clinical claim; Mode C adds the Phase 0.5 hard gate before any spectrum argument is constructed. |
| **Geography conflation** | A single "resistance is ~X%" number silently merges US + international surveillance. | Every percentage carries paper + year + geography; explicit geography cross-check in Phase 3B; qualitative fallback if only off-geography data exists. |
| **Mode misdetection** | An antimicrobial-selection question gets routed to Mode A/B, bypassing the Phase 0.5 surveillance gate. | Detect mode from the first message; when in doubt about a drug-bug question, treat as Mode C and run Phase 0.5. |
| **Adult/animal evidence passed off as pediatric** | Reaching for the strongest-sounding study without tier-flagging. | Strictly enforce the peds → adult → animal → basic-science hierarchy; flag every extrapolation inline. |
| **Convergence theater** | Phase 4.5 adversarial rounds rubber-stamp the synthesis instead of genuinely attacking it. | Round 1 must seek a NOVEL objection; if found, integrate and run Round 2; only then claim "Robust." |
| **Skipping audit on "trusted" inputs** | User says the numbers/PMIDs are fine. | User trust is not verification. Phase 3A/3B run regardless. |

## Versions

- **v1.3.1** (2026-11-16) — Population-and-evidence-source line (Writing Rule 9), clinician-set scope/length override beside the mode templates, manuscript-review and grant-review handoffs in Integration.
- **v1.3.0** (2026-11-16) — Truthful-workflow pass. Workflow `icu-consult.js` now returns the GATED consult (cleaned
  text or in-place `[UNVERIFIED]` / `[CITATION NEEDED]` patches), keeps the pre-gate text in `preGateConsult`, names a gate
  that did not run in `GATE_NOT_RUN`, and halts on `SYNTHESIS_FAILED`; the citation gate runs on the fabrication-gated
  text. One Decision-support rule in SKILL.md, referenced by the synthesizer agent and the workflow (the three had
  three different disclaimer rules). One Phase 0 count rule (0 to 3 questions, any mode).
  SKILL.md now says what the workflow runs and what the main loop must do (Phase 0 intake, Mode C Phase 0.5 pull,
  Phase 4.5 convergence round); `references/agent-panel.md` is read only on the inline pipeline. Description rewritten
  with triggers and exclusions inside its first 300 characters. Synthesizer agent: gates and convergence are no longer
  claimed as its own steps.
- 2026-08-29 — Added the lint-enforced `## Feedback loop` contract block (capture via an internal tracking script); no behavioral change.
- **v1.2** (2026-07-24) — Opus 5 migration pass. Executed the progressive-disclosure split
  flagged in v1.1: the four agents' personas, tasks, search strategies, and internal output
  formats moved verbatim to `references/agent-panel.md`, with a mandatory-read pointer and a
  one-line remit table left in SKILL.md (568 → ~450 lines). Added a hard **roster cap** (four
  independent reasoners + one synthesizer) plus the Opus 5 delegation clause, with an explicit
  carve-out stating the Phase 3 gate agents and Phase 0.5 evidence pull are outside the cap
  and never optional. Added the "do not pad" length clause to Writing Rule 5 with a
  rigor-floor caveat. Mode logic, Phase 0.5 gate, Phase 3A/3B validation, output contracts,
  Red Flags, case log, and Known Failure Modes unchanged.
- **v1.1** (2026-06-04) — Best-practices pass: added `lastReviewed`; converted the previously implicit Red Flags into a 2-col `Thought | Reality` table (house-style consistency with clinical-evidence-debate / clinical-teaching-deck); added a generalized **Known Failure Modes** table distilled from the 2026-05 cefoxitin/B. fragilis case log; added this Versions section. No mode logic, agent set, phase structure, or output contract changed. Progressive-disclosure opportunity (externalize the four agent search-strategy blocks to references/) flagged, not executed.
- **v1** — Initial release: 4-agent adversarial consult (clinical reasoner, guideline synthesizer, human/translational physiology, animal/basic science) + synthesis; Modes A/B/C; Phase 0.5 antimicrobial pre-flight gate; Phase 3 citation + numeric-claim validation; Phase 4.5 convergence testing.

## Superseded Red Flags table (2026-09-08)

The pre-2026-09-08 SKILL.md carried a 9-row "Thought | Reality" Red Flags table. Eight rows
restated a rule already stated once elsewhere in SKILL.md (Phase 0.5, Writing Rules 1/3/6/8,
Phase 3B); one row (fabrication-audit vs citation-verification scope) restated the 3A/3B
section split. Removed as duplicative during the word-count audit; the underlying rules are
unchanged and still live at their original sections.
