# icu-clinical-consult

A multi-agent critical-care consult for Claude Code. Four specialists reason about your question independently, then a synthesizer reconciles where they disagree.

> ## ⚠️ Scope
>
> **Decision support for licensed clinicians.** This plugin does not issue orders, does not replace bedside judgment, and has no access to your patient.
>
> **Do not paste identifiable patient information into it.** Age band, physiology, and labs are enough for the reasoning to work. Names, MRNs, and dates are not needed and should not be supplied.
>
> Every recommendation needs a clinician who owns the decision. Nothing here is validated as a medical device.

---

## Contents

- [Why four agents](#why-four-agents)
- [The panel](#the-panel)
- [Three modes](#three-modes)
- [Install](#install)
- [Worked example: Mode A](#worked-example-mode-a--patient-scenario)
- [Worked example: Mode B](#worked-example-mode-b--mechanism)
- [Worked example: Mode C](#worked-example-mode-c--antimicrobials)
- [The evidence hierarchy](#the-evidence-hierarchy)
- [Verification gates](#verification-gates)
- [The phases](#the-phases)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [Limitations](#limitations)

---

## Why four agents

A single model answering a clinical question converges early. It finds a plausible frame, then defends it — and every follow-up answer is conditioned on the first, so asking "what else could this be?" returns variations rather than alternatives.

This plugin blocks that structurally. Four reviewers receive the clinical data and the question, and nothing else. None sees another's reasoning. A basic scientist who has not read the guideline synthesizer's answer will not trim a mechanism to fit it.

Only afterward does an adversarial cross-check run, and it looks specifically for where the four disagree. **Those disagreements are the output that matters.** When the guideline says one thing and the physiology says another, that tension is surfaced, not smoothed — because at the bedside that is exactly the decision you are actually making.

---

## The panel

| Agent | Lens | Draws on |
|---|---|---|
| **Clinical reasoner** | Bedside intensivist running the case | Pattern recognition, differential, management sequence, pitfalls |
| **Guideline synthesizer** | Society recommendations with GRADE strength and year | SCCM, PALICC, ELSO, Surviving Sepsis, IDSA, AHA, ATS, ESPNIC, SIS, WSES |
| **Human pathophysiology** | Organ-to-cell mechanism in humans | Human and translational studies, effect sizes, thresholds |
| **Basic science** | Animal models, receptor pharmacology, cascades | Bench data, model validity, what is predicted but unconfirmed |

A **synthesizer** then merges them. The roster is capped at four independent reasoners plus one synthesizer — a hard limit, so the panel cannot quietly grow into a committee. The verification gates and the evidence pull sit outside that cap and are never optional.

Each agent returns a structured internal note. You see the consult, not the notes.

---

## Three modes

Detected from your first message. Ambiguous input defaults to Mode A.

| Mode | Trigger | Intake |
|---|---|---|
| **A — Patient scenario** | A specific patient with data | 0–3 deciding questions |
| **B — Mechanism** | "How does X affect Y", physiology, drug effect | 0–3 deciding questions |
| **C — Antimicrobial** | Spectrum, coverage, de-escalation | 0–3 deciding questions, plus a pre-flight gate |

In every mode the consult asks only for values that would change the recommendation, never to fill a quota.

---

## Install

```
/plugin marketplace add neelshah4/claude-plugins
/plugin install icu-clinical-consult@neel-plugins
```

Or directly:

```
/plugin install neelshah4/claude-icu-clinical-consult
```

---

## Worked example: Mode A — patient scenario

```
14-year-old, 55 kg, day 4 of VA ECMO after myocarditis. Flows 3.2 L/min
adequate by circuit. Lactate rising 2.1 → 4.8 over 6 hours. MAP 58 on
epi 0.05. Pulse pressure 8. Echo shows minimal aortic valve opening,
LV distension. Anticoagulation therapeutic.
```

Phase 0 asks the missing pieces — urine output, cerebral and somatic NIRS, pre- vs post-oxygenator gases, ventilator settings, whether an LV vent is in place. Then the panel runs.

Abbreviated output:

```
CLINICAL FRAME
  Rising lactate with adequate circuit flow and a non-opening aortic
  valve is a distension problem until proven otherwise, not a flow
  problem. The narrow pulse pressure and LV distension on echo point
  the same direction.

CONVERGENCE: 4/4 agents independently prioritized LV distension.

WHERE THEY DIVERGED
  Guideline synthesizer: ELSO supports LV venting for distension, but
  the strength of recommendation for timing is low and pediatric data
  are sparse.
  Human pathophysiology: the mechanism does not wait for a threshold —
  subendocardial ischemia from wall stress is continuous, and lactate
  is already a late marker here.
  → The tension is about timing, not about whether. Surfaced, not
    resolved by fiat: the physiology argues for earlier intervention
    than the evidence can formally support.

CONSIDER
  - LV decompression: atrial septostomy vs surgical vent vs Impella,
    with the trade-offs for a 55 kg patient
  - Reduce afterload before adding inotrope
  - Distinguish oxygenator failure as a competing cause: check
    pre- and post-oxygenator gases first, it is one measurement

MONITORING TRIGGERS — what changes the plan
  - Lactate not falling within 4h of decompression → reassess
    the mechanism entirely
  - Pulmonary edema on CXR → distension progressing
  - Widening pulse pressure → LV ejecting, distension improving

PITFALLS
  Raising flow for a rising lactate here worsens LV afterload and
  the distension. This is the intuitive move and the wrong one.
```

---

## Worked example: Mode B — mechanism

```
How does prone positioning change regional ventilation in ARDS, and
does the pediatric evidence support it the way the adult evidence does?
```

Mode B skips the patient checklist. Output leads with mechanism — the dorsal-ventral pleural pressure gradient, the shape mismatch between lung and chest wall, why the gradient flattens prone — then the human data, then the guideline position, then an explicit statement of where the pediatric evidence is extrapolated from adults rather than established.

That last part is the reason to use it. PROSEVA is an adult trial. The plugin will not let that quietly become a pediatric recommendation.

---

## Worked example: Mode C — antimicrobials

```
7-year-old, post-op spinal fusion, POD 6, febrile with a deep wound
infection. Blood cultures growing GNR. Empiric coverage?
```

Mode C runs a **pre-flight gate before the panel**. Antimicrobial spectrum claims are the highest-fabrication-risk output in critical care — a confidently stated wrong susceptibility is directly harmful — so required tool calls happen first and the panel reasons from retrieved data, not recall.

Output separates what is known (GNR, source, host, timing) from what is not yet known (speciation, susceptibility), names the local-antibiogram dependency explicitly, and gives the de-escalation plan alongside the empiric choice — because the de-escalation is the part that gets forgotten.

---

## The evidence hierarchy

Strictly ordered, and stated in the output:

1. **Pediatric human data** — direct evidence
2. **Adult human data** — labeled as extrapolation, always
3. **Translational and mechanistic human studies**
4. **Animal models** — the floor, and named as the floor

Basic-science evidence never outranks a human study, and the basic-science agent is instructed to say what its data predicts that humans have *not* confirmed. That is its most useful contribution and the one most likely to be misread if unlabeled.

---

## Verification gates

Two gates run before anything reaches you, and both ship in this plugin.

**`fabrication-audit`** — every dose, threshold, percentage, and resistance rate. A confidently stated wrong dose is the failure mode that makes clinical LLM output dangerous. Values that cannot be verified are flagged, not quietly dropped.

**`citation-verifier`** — every PMID, DOI, trial registry number, and guideline citation. Unverifiable identifiers become `[CITATION NEEDED]`. A correct-looking PMID attached to the wrong paper is worse than no PMID, because it survives a casual check.

Neither gate is optional and neither counts against the roster cap.

---

## The phases

| Phase | What happens |
|---|---|
| **0** | Mode detection, then 0–3 deciding questions in any mode |
| **0.5** | Antimicrobial pre-flight gate — Mode C only, required tool calls |
| **1** | Four agents reason independently, in parallel when subagents are available |
| **2** | Adversarial cross-check — find and route the disagreements |
| **3A/3B** | Validation, then the fabrication and citation gates |
| **4** | Synthesis into a colleague-to-colleague consult with a convergence indicator |

The convergence indicator tells you how much the four actually agreed. Four-of-four agreement on a hard question means something. Two-of-four means the question is genuinely open, and you should read the divergence section rather than the summary. When the synthesizer cannot re-invoke a reasoner as an adversary (the scripted workflow, or any run without an Agent tool), the indicator is labelled self-assessed.

Every consult opens with one population line: who the answer is written for and where the cited evidence comes from, with what does not transfer when the two differ. A scope or length instruction from you ("physiology and main points only") overrides the mode template; the consult omits the excluded sections, names what it left out, and keeps safety-critical caveats and `[UNVERIFIED]` markers.

---

## Configuration

**Pediatric by default, adult supported.** Say so if the patient is an adult; the evidence hierarchy inverts accordingly.

**PubMed MCP.** If you have a PubMed MCP server connected, the guideline and pathophysiology agents use it before falling back to web search. Not required, but it improves retrieval noticeably.

**Intake length.** "Just give me the differential" caps the questions at zero and proceeds with assumptions stated explicitly.

**The deterministic workflow.** `extras/icu-consult.js` runs the same panel as a scripted workflow. Claude Code does not load `workflows/` from a plugin, so copy it manually:

```bash
cp extras/icu-consult.js <your Claude Code workflows directory>/
```

The workflow returns the gated consult in `consult.output`: the gate's cleaned text when it keeps at least 85% of the original length, otherwise the original with each flagged dose, threshold or percentage marked `[UNVERIFIED]` and each flagged identifier replaced by `[CITATION NEEDED]`. The pre-gate text is in `preGateConsult`, `gateStatus` is `GATED`, `PARTIAL` or `UNGATED`, and `GATE_NOT_RUN` names any gate that errored, returned nothing or checked nothing. The workflow does not run the intake questions, the Mode C surveillance pull or a convergence adversary round; the caller supplies the case answers and any surveillance table in `caseText`.

---

## Troubleshooting

**It asked questions before answering.** Intake asks at most three, and only for values that change the recommendation. Answer them, or say "just do it".

**Only one agent ran.** The Agent tool was unavailable and it degraded to an inline pipeline. It says so. Check subagents are enabled.

**It hedged instead of recommending.** Read the divergence section. Genuine hedging here usually means the four agents did not converge, which is information rather than evasion.

**It refused to give a dose.** The fabrication gate could not verify it. This is working correctly. Look it up.

**It keeps saying "adult data".** Because it is adult data. That labeling is deliberate and is the main reason to use this over a general-purpose answer.

---

## Limitations

- **No patient access.** It reasons from what you type. It cannot see the patient, the trend, the chart, or the thing you noticed at the bedside and did not mention.
- **No local antibiogram.** Mode C output is empiric reasoning; your institution's susceptibility data outranks it.
- **Guideline currency is not guaranteed.** It retrieves and dates what it finds, but a society recommendation may have moved.
- **It is not a medical device.** Not validated, not regulated, not a substitute for consultation.
- **Convergence is not correctness.** Four agents built on similar training data can agree and be wrong together. The cross-check reduces this; it does not eliminate it.

---

## Bundled dependency

`skills/fabrication-audit` ships inside this plugin so the safety gate works on install. Canonical copy: [claude-fabrication-audit](https://github.com/neelshah4/claude-fabrication-audit).

## Requirements

- Claude Code with the Agent tool for the parallel panel.
- Web access for guideline and literature retrieval.

## Version

`1.3.2`, a patch release on the skill's internal `v1.3.1`. See [CHANGELOG.md](CHANGELOG.md).

## Contributing

Issues and pull requests welcome. If you extend the guideline coverage to another society, `skills/icu-clinical-consult/references/agent-panel.md` holds the agent definitions.

## License

MIT. Author: Neel Shah, MD, MSc.
