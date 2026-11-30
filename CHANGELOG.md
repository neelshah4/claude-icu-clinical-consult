# Changelog

All notable changes to this plugin are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.4] - 2026-11-30

### Changed
- The bundled `fabrication-audit` skill is synced from the standalone repo: dispatching the `fabrication-auditor` subagent is required when the `Agent`/`Task` tool is available, and an inline audit says in its output that it ran inline. The consult skill and its agents are unchanged.

## [1.3.3] - 2026-11-27

### Changed
- A literature-review request now hands off to `deep-research` (if installed). The `literature-review` skill it named before is no longer maintained.

## [1.3.2] - 2026-11-27

### Changed
- The skill description is reflowed to shorter lines; the meaning is unchanged.
- `icu-consult-synthesizer` agent description shortened to one sentence.
- The bundled `fabrication-audit` skill carries a reordered description (trigger phrases first, same scope), synced from the standalone repo.
- The skill's own version stays `v1.3.1`; this is a patch release of the plugin.

## [1.3.1] - 2026-11-16

### Added
- Population line (Writing Rule 9): every consult opens with one line naming the population the answer is written for and the population the cited evidence comes from, and what does not transfer when they differ.
- Scope and length override: an explicit scope or length instruction from the clinician replaces the mode template and word budget; excluded sections are omitted, the consult names what it left out, and safety-critical caveats and `[UNVERIFIED]` / `[CITATION NEEDED]` markers stay. In a patient scenario a narrow question ("just check the dose") is answered first and does not remove the short whole-patient check.
- Integration handoffs for manuscript and grant requests, to a manuscript-review skill and a grant-review skill if installed.

## [1.3.0] - 2026-11-16

### Changed
- Intake follows one rule: 0 to 3 questions in any mode, only for values that change the recommendation. Mode B and C no longer set a minimum of one question.
- The disclaimer and no-orders rule is stated once, as the Decision-support rule in SKILL.md; the synthesizer agent and the workflow point to it. The emergent-decision line and the triage decline are unchanged.
- The skill description is shorter and leads with triggers and exclusions, and states that the Workflow path runs the panel and both gates only.
- SKILL.md states what `extras/icu-consult.js` runs and what the caller does itself (intake, the Mode C surveillance pull, the convergence round).
- Synthesizer agent: it states that the orchestrator runs the fabrication and citation gates, labels its convergence indicator self-assessed when no adversary round output is supplied, and keeps "You do NOT issue autonomous treatment directives".
- `extras/icu-consult.js` returns the gated consult in `consult.output`: the gate's cleaned text when it keeps at least 85% of the original length, otherwise the original with flagged doses, thresholds and percentages marked `[UNVERIFIED]` and flagged identifiers replaced by `[CITATION NEEDED]`. The citation gate runs on the fabrication-gated text.
- `extras/icu-consult.js` adds `preGateConsult`, `gateStatus` (`GATED`, `PARTIAL`, `UNGATED`) and `GATE_NOT_RUN` to its result, and halts with `SYNTHESIS_FAILED` when the synthesizer returns no text.
- README intake, convergence, workflow-result and version passages updated to match.

## [1.2.4] - 2026-11-01

### Changed
- Mode A intake is now acuity-aware. If weight, trajectory, support and the decision are all given and no deciding value is missing, the consult asks no questions and answers. If the case is time-critical and the recommendation holds across the plausible values of a missing item, it proceeds and writes one `Assumed:` line naming the item and the value taken. Otherwise it asks only the one to three values that decide the recommendation.
- The consult never states that a deciding value is unknown, and never assumes it silently, in place of asking.
- README intake counts updated to match.

## [1.2.3] - 2026-09-24

### Added
- Optional web fallback: when WebFetch or WebSearch is blocked (4xx/5xx, paywall, bot wall, unfollowable redirect, or content missing the target), retry once with the Parallel Search MCP if it is installed. Parallel excerpts are partial, so a value missing from one is unverified. No PHI, unpublished text, or credentials in a query; never used to pass a login or CAPTCHA gate.
- All seven bundled agents granted the two Parallel tools, with the same fallback section. Bundled fabrication-audit synced to v2026.9.24.

## [1.2.0] - 2026-08-31

### Changed
- Version realigned to match the skill's own declared version (v1.2). The initial
  publication used a placeholder 1.0.0.
- README expanded substantially: worked examples with sample output, configuration,
  troubleshooting, limitations, and design rationale.
- Added all three mode examples with sample output, the evidence hierarchy, and an expanded scope and limitations statement.


## [1.0.0] - 2026-08-31

### Added
- Initial public release as a Claude Code plugin.
- MIT license, plugin manifest, and installable marketplace entry.
- Bundled `fabrication-audit` v1.0.0 and the `citation-verifier` agent so both
  verification gates work on install.
- Explicit clinical-decision-support scope statement in the README.

### Changed
- `extras/icu-consult.js` ships as a manual-install workflow; Claude Code does not
  load `workflows/` from a plugin.
## [1.2.2] - 2026-09-08

### Changed
- SKILL.md body trimmed from 4,107 to 2,504 words: version notes, dated case history (including the cefoxitin/Bacteroides surveillance incident), and narrative detail moved to a new `skills/icu-clinical-consult/references/history.md`, with a one-line pointer left in SKILL.md. The four-agent panel, the three consult modes, the Mode C antimicrobial-surveillance pre-flight gate, and every fire/skip rule are unchanged.
- Bundled `fabrication-audit` updated to its own 2026.9.8 release (see that plugin's changelog): SKILL.md trimmed from 3,257 to 1,744 words, with a new `skills/fabrication-audit/references/history.md`.
- The feedback-loop section in both bundled skills has its body rewritten as a generic issue-driven prompt with no internal script or path names.
- Every internal user-machine path reference removed from SKILL.md, references, and README; the README's local-install command now points at a generic workflows directory rather than a literal path.

## [1.2.1] - 2026-09-03

### Changed
- Sync from canonical: Versions entry for the 2026-08-29 feedback-loop block reworded; bundled fabrication-audit updated to match its 2026.9.3 release.
