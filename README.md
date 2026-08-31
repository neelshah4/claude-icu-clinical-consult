# icu-clinical-consult

A multi-agent critical-care consult for Claude Code. Four specialists reason about your question independently, then a synthesizer reconciles where they disagree.

> **Decision support for licensed clinicians.** This plugin does not issue orders, does not replace bedside judgment, and has no access to your patient. Do not paste identifiable patient information into it. Every recommendation needs a clinician who owns the decision.

## Why four agents

A single model answering a clinical question tends to converge early — it finds a plausible frame and defends it. This plugin blocks that by giving four reviewers the clinical data and the question, and nothing else. None of them sees another's reasoning.

| Agent | Lens |
|---|---|
| Clinical reasoner | Bedside intensivist running the case |
| Guideline synthesizer | SCCM, PALICC, ELSO, Surviving Sepsis, IDSA, AHA — with GRADE strength and year |
| Human pathophysiology | Organ-to-cell mechanism, human studies, pediatric-first evidence hierarchy |
| Basic science | Animal models, receptor pharmacology, translational validity |

The synthesizer then runs an adversarial cross-check: where the guideline says one thing and the physiology says another, that tension is surfaced rather than smoothed over. Basic-science evidence sits at the floor of the hierarchy and is labeled as such.

## Three modes

- **A — patient scenario.** "14-year-old on VA ECMO, rising lactate, adequate flows."
- **B — mechanism.** "How does prone positioning change regional ventilation in ARDS?"
- **C — antimicrobials.** Spectrum, coverage, and de-escalation questions.

## Install

```
/plugin marketplace add neelshah4/claude-plugins
/plugin install icu-clinical-consult@neel-plugins
```

Or directly:

```
/plugin install neelshah4/claude-icu-clinical-consult
```

## Use

It fires on clinical questions without being asked — "I have a patient", "management of", "mechanism of", any ventilator, hemodynamic, or antimicrobial question. It errs toward firing.

```
Patient on VV ECMO with worsening hypoxemia despite full flows. Differential?
```

## Verification gates

Every dose, threshold, and percentage routes through `fabrication-audit` before it reaches you. Every citation routes through `citation-verifier`. Both agents ship in this plugin. A number that cannot be verified is flagged, not quietly dropped.

This matters more than it sounds: a confidently stated wrong dose is the failure mode that makes clinical LLM output dangerous, and it is the specific thing these gates exist to catch.

## Requirements

- Claude Code with the Agent tool. Without it, the skill runs single-pass and tells you so.
- Web access for guideline and literature retrieval. A PubMed MCP server improves the guideline layer but is not required.
- `extras/icu-consult.js` is a deterministic workflow version. Copy it to `~/.claude/workflows/` by hand if you want the scripted path — Claude Code does not load `workflows/` from a plugin.

## Scope

Fires for critical care, adult and pediatric, with a pediatric-first evidence hierarchy. It does not handle grant writing, manuscript editing, or literature reviews.

## Bundled dependency

`skills/fabrication-audit` ships inside this plugin at v1.0.0 so the safety gate works on install. Canonical copy: [claude-fabrication-audit](https://github.com/neelshah4/claude-fabrication-audit).

## Version

1.0.0. See [CHANGELOG.md](CHANGELOG.md).

## License

MIT. Author: Neel Shah, MD, MSc.
