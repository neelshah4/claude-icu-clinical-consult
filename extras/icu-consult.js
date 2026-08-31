export const meta = {
  name: 'icu-consult',
  description: 'Deterministic ICU clinical consult: runs the four independent consult agents in parallel (bedside clinical reasoner, guideline synthesizer, human/translational pathophysiology, basic-science pathophysiology), each reasoning independently from the clinical data, then synthesizes one physiology-forward colleague-to-colleague consult and gates every dose/threshold/% through the fabrication-auditor and every citation through the citation-verifier before surfacing. Mirrors the icu-clinical-consult skill as a scripted pipeline.',
  whenToUse: 'An ICU consult — patient scenario (Mode A), mechanism/physiology question (Mode B), or antimicrobial-selection question (Mode C) — run deterministically with fixed independent reasoners + the dose/citation gates. Pass args {caseText, mode}. Decision support for a licensed clinician; never autonomous orders.',
  phases: [
    { title: 'Independent reasoning' },
    { title: 'Synthesize' },
    { title: 'Fabrication gate' },
    { title: 'Citation gate' },
  ],
}

const NO_FAB =
  'HARD RULE (verbatim, non-negotiable): Never fabricate a citation identifier (PMID/DOI/PMC/arXiv/NCT/URL) ' +
  'or any verifiable specific (drug dose, lab threshold, %, guideline year) from training memory. Every value ' +
  'you assert as real must come from a tool call this run; unverifiable after 2 attempts -> mark UNVERIFIED / ' +
  '[CITATION NEEDED]. State what you checked vs inferred. This is decision support for a licensed clinician — ' +
  'never issue autonomous orders.'

const IN = typeof args === 'string' ? (() => { try { return JSON.parse(args) } catch (e) { return {} } })() : (args || {})
const CASE = IN.caseText ? `Clinical data / question:\n<<<\n${IN.caseText}\n>>>` : '(No case supplied — report that you cannot consult without the clinical data.)'
const MODE = IN.mode || 'auto-detect (A patient scenario / B mechanism / C antimicrobial)'

const NOTE_SCHEMA = {
  type: 'object',
  required: ['layer', 'keyPoints', 'confidence', 'note'],
  properties: {
    layer: { type: 'string' },
    keyPoints: { type: 'array', items: { type: 'string' } },
    confidence: { type: 'string', description: 'low / moderate / high + why' },
    note: { type: 'string' },
  },
}

// The four independent consult layers (each reasons from the clinical data alone).
// model/effort agree with each agent's frontmatter: the three layers that carry
// bedside/human clinical reasoning stay on opus at high; the basic-science layer,
// which retrieves and appraises bench work rather than deciding management, runs on
// sonnet. No consult layer drops below `high` — this is live decision support.
const LAYERS = [
  { type: 'icu-clinical-reasoner', layer: 'Bedside clinical reasoning', model: 'opus', effort: 'high' },
  { type: 'icu-guideline-synthesizer', layer: 'Clinical-practice-guideline / systematic-review', model: 'opus', effort: 'high' },
  { type: 'icu-pathophysiology-human', layer: 'Human / translational pathophysiology', model: 'opus', effort: 'high' },
  { type: 'icu-pathophysiology-basic', layer: 'Animal-model / basic-science mechanism', model: 'sonnet', effort: 'high' },
]

// ---- Fan-in guard (shared idiom; generalizes grant-review.js's original inline check) ----
// A fan-out node fails two ways, and BOTH are silent without this:
//   (1) the thunk rejects    -> parallel() nulls the slot        -> caught by index
//   (2) agent() returns null -> a .then() stub survives filter() -> caught by isValid
// (2) matters most here: `{...null}` is `{}`, so a `.then` that repopulates the layer
// label yields a TRUTHY SHELL with no key points, and the synthesizer would merge three
// real notes plus one empty one while reporting a four-layer consult.
function reconcileFanOut(raw, names, label, isValid) {
  const ok = (v) => (isValid ? !!isValid(v) : !!v)
  const kept = [], lost = []
  ;(raw || []).forEach((v, i) => { if (ok(v)) kept.push(v); else lost.push(names[i]) })
  if (lost.length) log(`FAN-IN GAP — ${label}: ${lost.length}/${names.length} produced no usable result (${lost.join(', ')})`)
  return { kept, lost, ok: lost.length === 0 }
}

// ---- Phase 1: four independent internal notes (parallel; each blind to the others) ----
phase('Independent reasoning')
const rawNotes = await parallel(LAYERS.map((l) => () =>
  agent(
    `${NO_FAB}\n\nYou are the ${l.layer} layer of an ICU consult. Mode: ${MODE}. ${CASE}\n\n` +
    `Reason INDEPENDENTLY from the clinical data and question alone (do not assume the other layers' findings). ` +
    `Return your structured internal note: key points, confidence, and a short note for the synthesizer.`,
    { label: `consult:${l.layer}`, phase: 'Independent reasoning', agentType: l.type, model: l.model, effort: l.effort, schema: NOTE_SCHEMA }
  ).then((v) => (v ? { ...v, layer: v.layer || l.layer } : null))
))

// fan-in: guarded. This is live decision support for a licensed clinician — a consult
// silently missing its guideline or pathophysiology layer is worse than a consult that
// says so. NOTE_SCHEMA requires keyPoints, so a shell without them is a failed layer.
const notesFanIn = reconcileFanOut(
  rawNotes, LAYERS.map((l) => l.layer), 'consult layers',
  (v) => v && Array.isArray(v.keyPoints) && v.keyPoints.length > 0
)
const notes = notesFanIn.kept
const lostLayers = notesFanIn.lost
if (lostLayers.length) {
  log(`CONSULT INTEGRITY: synthesizing on ${notes.length}/${LAYERS.length} layers. The output must state which layer is missing.`)
}

// ---- Zero-survivor floor (2026-08-01) ----
// Degrading on a partial panel is right — a consult on three of four layers is still a
// consult, provided it says which layer is missing. Degrading on ZERO layers is not: the
// synthesizer would write a confident bedside recommendation with no clinical reasoning,
// guideline, or physiology input behind it. Of the three workflows carrying this floor, this
// is the one whose output could reach a patient, so it halts rather than degrades.
if (!notes.length) {
  log(`ALL ${LAYERS.length} CONSULT LAYERS DEAD — halting before synthesis. A recommendation built on zero layers is not a degraded consult, it is a fabricated one.`)
  return {
    gate: 'PANEL_EMPTY',
    dispatched: LAYERS.length,
    survived: 0,
    lostLayers,
    PANEL_EMPTY: `All ${LAYERS.length} consult layers (${lostLayers.join(', ')}) produced no usable note, so no consult was synthesized. This is a dispatch or input failure, not a clinical finding — nothing here should be read as advice. Re-run.`,
  }
}

// ---- Phase 2: synthesis (adversarial cross-check, then one consult) ----
phase('Synthesize')
const consult = await agent(
  `${NO_FAB}\n\nYou are the consult synthesizer. Merge the ${notes.length} independent internal notes (JSON): ` +
  (lostLayers.length
    ? `\n\nINCOMPLETE PANEL — the following layer(s) returned nothing this run: ${lostLayers.join(', ')}. ` +
      `State this limitation explicitly in the consult and lower your convergence accordingly. Do NOT infer what ` +
      `the missing layer would have said.\n\n`
    : '') +
  `${JSON.stringify(notes)} into one physiology-forward, guideline-aware, colleague-to-colleague consult for a ` +
  `licensed intensivist. Run an adversarial cross-check across the layers first (name the disagreements), then ` +
  `write the Mode-appropriate output with a convergence indicator. Return {output, convergence, openQuestions:[...]}.`,
  { label: 'synthesizer', phase: 'Synthesize', agentType: 'icu-consult-synthesizer', model: 'opus', effort: 'xhigh',
    schema: { type: 'object', required: ['output', 'convergence'], properties: { output: { type: 'string' }, convergence: { type: 'string' }, openQuestions: { type: 'array', items: { type: 'string' } } } } }
)

// ---- Phase 3: fabrication gate — every dose/threshold/% verified ----
phase('Fabrication gate')
const fabGate = await agent(
  `${NO_FAB}\n\nFabrication gate. Scan the synthesized consult (JSON: ${JSON.stringify(consult)}) for EVERY ` +
  `non-citation verifiable specific — drug dose, weight-based dosing, lab/vent threshold, %, mortality/prevalence ` +
  `figure, guideline name+year. Verify each; flag fabrications or geography/source mismatches; replace unverifiable ` +
  `values with UNVERIFIED. Return {checked, verified, flagged:[...], note}.`,
  { label: 'fabrication-gate', phase: 'Fabrication gate', agentType: 'fabrication-auditor', model: 'sonnet', effort: 'high',
    schema: { type: 'object', required: ['checked', 'verified', 'flagged', 'note'], properties: { checked: { type: 'number' }, verified: { type: 'number' }, flagged: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } } } }
)

// ---- Phase 4: citation gate — every identifier verified ----
phase('Citation gate')
const citationGate = await agent(
  `${NO_FAB}\n\nFinal citation gate. Extract EVERY academic identifier / named study in the consult ` +
  `(JSON: ${JSON.stringify(consult)}), verify each against PubMed/Crossref/web, and replace anything unverifiable ` +
  `with [CITATION NEEDED]. Return {checked, verified, unverifiable:[...], note}.`,
  { label: 'citation-gate', phase: 'Citation gate', agentType: 'citation-verifier', model: 'sonnet', effort: 'medium',
    schema: { type: 'object', required: ['checked', 'verified', 'unverifiable', 'note'], properties: { checked: { type: 'number' }, verified: { type: 'number' }, unverifiable: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } } } }
)

log(`Layers: ${notes.length}/${LAYERS.length}${lostLayers.length ? ' (LOST: ' + lostLayers.join(', ') + ')' : ''} | convergence: ${consult?.convergence || 'n/a'} | specifics: ${fabGate?.verified || 0}/${fabGate?.checked || 0} verified | citations: ${citationGate?.verified || 0}/${citationGate?.checked || 0} verified`)

return {
  notes, consult, fabGate, citationGate,
  layers: { dispatched: LAYERS.length, returned: notes.length, lost: lostLayers },
  ...(lostLayers.length ? { PANEL_WARNING: `Incomplete consult — ${lostLayers.join(', ')} never returned. This is decision support built on a partial panel; treat accordingly.` } : {}),
}
