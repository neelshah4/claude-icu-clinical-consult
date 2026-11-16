export const meta = {
  name: 'icu-consult',
  description: 'Deterministic ICU clinical consult: runs the four independent consult agents in parallel (bedside clinical reasoner, guideline synthesizer, human/translational pathophysiology, basic-science pathophysiology), each reasoning independently from the clinical data, then synthesizes one physiology-forward colleague-to-colleague consult and gates every dose/threshold/% through the fabrication-auditor and every citation through the citation-verifier. The returned consult is the GATED text (cleaned text, or each flagged item patched in place with [UNVERIFIED] / [CITATION NEEDED]); the pre-gate text is kept under preGateConsult, and a gate that did not run is named in GATE_NOT_RUN. It does not run the skill intake questions, the Mode C Phase 0.5 surveillance pull or a convergence adversary round; the caller does those.',
  whenToUse: 'An ICU consult — patient scenario (Mode A), mechanism/physiology question (Mode B), or antimicrobial-selection question (Mode C) — run deterministically with fixed independent reasoners + the dose/citation gates. Pass args {caseText, mode}. For Mode C the caller puts a sourced surveillance table in caseText; the workflow pulls none. Decision support for a licensed clinician; the Decision-support rule in the icu-clinical-consult skill governs.',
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
  '[CITATION NEEDED]. State what you checked vs inferred. Follow the Decision-support rule in ' +
  'the icu-clinical-consult skill\'s SKILL.md (Read that section first): it is the one statement of the ' +
  'disclaimer and no-orders rule.'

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
  `${NO_FAB}\n\nYou are the consult synthesizer. Mode: ${MODE}. ${CASE}\n\n` +
  (lostLayers.length
    ? `INCOMPLETE PANEL — the following layer(s) returned nothing this run: ${lostLayers.join(', ')}. ` +
      `State this limitation explicitly in the consult and lower your convergence accordingly. Do NOT infer what ` +
      `the missing layer would have said.\n\n`
    : '') +
  `Merge the ${notes.length} independent internal notes (JSON) into one physiology-forward, guideline-aware, ` +
  `colleague-to-colleague consult for a licensed intensivist:\n${JSON.stringify(notes)}\n\n` +
  `Run an adversarial cross-check across the layers first (name the disagreements), then write the Mode-appropriate ` +
  `output. GATES: the fabrication gate and the citation gate run AFTER you, dispatched by the orchestrator on your ` +
  `output; you cannot dispatch them. Write gate status as PENDING ORCHESTRATOR DISPATCH, never as cleared. Do not ` +
  `present any dose, threshold, percentage or identifier as verified: use only values a note sourced, state the ` +
  `rest qualitatively, or tag them [UNVERIFIED]. The orchestrator appends the real gate status line. ` +
  `CONVERGENCE: no adversary-round agent exists in this run, so your convergence value is a self-assessment; ` +
  `label it so and do not claim a re-invocation happened. ` +
  `MODE C: this workflow ran no Phase 0.5 surveillance pull; unless the case text above contains a sourced ` +
  `surveillance table, state spectrum claims qualitatively.\n` +
  `Return {output, convergence, openQuestions:[...]}.`,
  { label: 'synthesizer', phase: 'Synthesize', agentType: 'icu-consult-synthesizer', model: 'opus', effort: 'xhigh',
    schema: { type: 'object', required: ['output', 'convergence'], properties: { output: { type: 'string' }, convergence: { type: 'string' }, openQuestions: { type: 'array', items: { type: 'string' } } } } }
)

// A consult that never came back must not be sent to the gates as the string "undefined".
if (!consult || typeof consult.output !== 'string' || !consult.output.trim()) {
  log('SYNTHESIS FAILED — no consult text returned; gates not dispatched on nothing.')
  return {
    gate: 'SYNTHESIS_FAILED',
    notes,
    layers: { dispatched: LAYERS.length, returned: notes.length, lost: lostLayers },
    SYNTHESIS_FAILED: 'The synthesizer returned no consult text, so there is nothing to gate and nothing here is advice. Re-run.',
  }
}

// ---- Gate helpers: the returned consult is the GATED text ----
const DOSE_RE = /\d+(\.\d+)?\s*(mg|mcg|µg|ug|g\b|units?|iu\b|mL|L\b|mmol|mEq|%|cmH2O|mmHg|kPa|mcg\/kg|\/kg)/i
const CITE_RE = /\bPMID\b|\bPMC\d+|\bNCT\d{8}|\bdoi:|\b10\.\d{4,9}\/|arXiv:|https?:\/\//i
const ID_TOKEN_RE = /(10\.\d{4,9}\/\S+|PMC\d+|NCT\d{8}|arXiv:\S+|\b\d{7,8}\b)/

// A gate item is "<verbatim span> :: <reason>"; an object {span|text|item, reason} is also accepted.
function parseItem(item) {
  let span = '', reason = ''
  if (item && typeof item === 'object') { span = String(item.span || item.text || item.item || item.value || ''); reason = String(item.reason || item.note || '') }
  else {
    const s = String(item == null ? '' : item), i = s.indexOf(' :: ')
    span = i > 0 ? s.slice(0, i) : s; reason = i > 0 ? s.slice(i + 4) : ''
  }
  span = span.trim().replace(/^["'`“”]+|["'`“”]+$/g, '').trim()
  return { span, reason: reason.trim(), raw: typeof item === 'string' ? item : JSON.stringify(item) }
}

// Patch each flagged span in place with a visible marker. An item whose span is not in the text is returned as
// unresolved, never dropped. Idempotent: a span already followed by the tag is not tagged twice.
function patchFindings(text, items, kind) {
  const unresolved = []
  const seen = new Set()
  for (const it of (items || [])) {
    const { span, reason, raw } = parseItem(it)
    if (!span || seen.has(span)) { if (!span) unresolved.push(raw); continue }
    seen.add(span)
    let target = span
    if (!text.includes(target) && kind === 'citation') {
      const m = span.match(ID_TOKEN_RE)
      if (m && text.includes(m[1])) target = m[1]
    }
    if (!text.includes(target)) { unresolved.push(raw); continue }
    if (kind === 'citation') {
      text = text.split(target).join('[CITATION NEEDED]')
    } else {
      const tag = ` [UNVERIFIED${reason ? ' — ' + reason : ''}]`
      const parts = text.split(target)
      let out = parts[0]
      for (let k = 1; k < parts.length; k++) out += (/^\s*\[UNVERIFIED/.test(parts[k]) ? target : target + tag) + parts[k]
      text = out
    }
  }
  return { text, unresolved }
}

// Use the gate's cleaned text only when it kept at least 85% of the consult's length (a gate that returns less has
// dropped clinical content, so the original is patched in place instead); then patch every finding still present
// (a gate can return "cleaned" text that still carries the flagged value). Findings-only gates are patched directly.
function applyGate(text, gate, kind) {
  const items = kind === 'citation' ? gate.unverifiable : gate.flagged
  let base = text, usedCleaned = false
  if (typeof gate.cleanedText === 'string' && gate.cleanedText.trim().length >= 0.85 * text.length) { base = gate.cleanedText; usedCleaned = true }
  const p = patchFindings(base, items, kind)
  return { text: p.text, unresolved: p.unresolved, usedCleaned }
}

const gateOk = (g, listKey) => !!g && typeof g === 'object' && Number.isFinite(g.checked) && Array.isArray(g[listKey])

const notRun = []
const unresolvedAll = []
let gated = consult.output

// ---- Phase 3: fabrication gate — every dose/threshold/% verified ----
phase('Fabrication gate')
let fabGate = null
try {
  fabGate = await agent(
    `${NO_FAB}\n\nFabrication gate. Scan the synthesized consult text between the markers for EVERY ` +
    `non-citation verifiable specific — drug dose, weight-based dosing, lab/vent threshold, %, mortality/prevalence ` +
    `figure, guideline name+year. Verify each; flag fabrications or geography/source mismatches. ` +
    `Return {checked, verified, flagged:[...], note, cleanedText}. Each flagged item is the EXACT verbatim span copied ` +
    `from the consult, then " :: " and the reason (e.g. "150 mg/kg/day :: dose not found in source"). cleanedText is ` +
    `the full consult text with each unverifiable value tagged [UNVERIFIED] beside it and nothing else changed.\n` +
    `---CONSULT---\n${gated}\n---END CONSULT---`,
    { label: 'fabrication-gate', phase: 'Fabrication gate', agentType: 'fabrication-auditor', model: 'sonnet', effort: 'high',
      schema: { type: 'object', required: ['checked', 'verified', 'flagged', 'note'], properties: { checked: { type: 'number' }, verified: { type: 'number' }, flagged: { type: 'array', items: { type: 'string' } }, note: { type: 'string' }, cleanedText: { type: 'string' } } } }
  )
} catch (e) { log(`GATE ERROR — fabrication-gate threw: ${e && e.message ? e.message : e}`) }
if (!gateOk(fabGate, 'flagged') || (fabGate.checked === 0 && DOSE_RE.test(gated))) {
  notRun.push('fabrication-gate')
  log('GATE_NOT_RUN — fabrication-gate returned nothing usable (or checked 0 on text containing doses/thresholds/percentages).')
} else {
  const a = applyGate(gated, fabGate, 'fabrication')
  gated = a.text; unresolvedAll.push(...a.unresolved.map((x) => `fabrication: ${x}`))
}

// ---- Phase 4: citation gate — every identifier verified (runs on the fabrication-gated text) ----
phase('Citation gate')
let citationGate = null
try {
  citationGate = await agent(
    `${NO_FAB}\n\nFinal citation gate. Extract EVERY academic identifier / named study in the consult text between the ` +
    `markers, verify each against PubMed/Crossref/web, and replace anything unverifiable with [CITATION NEEDED]. ` +
    `Return {checked, verified, unverifiable:[...], note, cleanedText}. Each unverifiable item is the EXACT verbatim ` +
    `identifier or citation span copied from the consult, then " :: " and the reason. cleanedText is the full consult ` +
    `text with each unverifiable identifier replaced by [CITATION NEEDED] and nothing else changed.\n` +
    `---CONSULT---\n${gated}\n---END CONSULT---`,
    { label: 'citation-gate', phase: 'Citation gate', agentType: 'citation-verifier', model: 'sonnet', effort: 'medium',
      schema: { type: 'object', required: ['checked', 'verified', 'unverifiable', 'note'], properties: { checked: { type: 'number' }, verified: { type: 'number' }, unverifiable: { type: 'array', items: { type: 'string' } }, note: { type: 'string' }, cleanedText: { type: 'string' } } } }
  )
} catch (e) { log(`GATE ERROR — citation-gate threw: ${e && e.message ? e.message : e}`) }
if (!gateOk(citationGate, 'unverifiable') || (citationGate.checked === 0 && CITE_RE.test(gated))) {
  notRun.push('citation-gate')
  log('GATE_NOT_RUN — citation-gate returned nothing usable (or checked 0 on text containing identifiers).')
} else {
  const a = applyGate(gated, citationGate, 'citation')
  gated = a.text; unresolvedAll.push(...a.unresolved.map((x) => `citation: ${x}`))
}

// ---- Compose the returned consult: banner, gated body, unresolved flags, orchestrator-set gate status ----
const gateLine = (name, g, listKey, ran) =>
  ran ? `${name} ${g.verified}/${g.checked} verified, ${(g[listKey] || []).length} flagged` : `${name} NOT RUN`
const finalText =
  (notRun.length
    ? `[GATE NOT RUN: ${notRun.join(', ')}. Every ${[notRun.includes('fabrication-gate') && 'dose, threshold and percentage', notRun.includes('citation-gate') && 'citation and identifier'].filter(Boolean).join(' and every ')} below is UNVERIFIED. Do not act on any such specific.]\n\n`
    : '') +
  gated +
  (unresolvedAll.length
    ? `\n\n[UNRESOLVED GATE FLAGS — a gate flagged these but the span could not be located in the text above; treat each as unverified]\n- ${unresolvedAll.join('\n- ')}`
    : '') +
  `\n\nGate status (set by the orchestrator, not the synthesizer): ${gateLine('fabrication gate', fabGate, 'flagged', !notRun.includes('fabrication-gate'))}; ` +
  `${gateLine('citation gate', citationGate, 'unverifiable', !notRun.includes('citation-gate'))}. ` +
  `Convergence is self-assessed; no adversary round ran.`

const gateStatus = notRun.length === 0 ? 'GATED' : notRun.length === 2 ? 'UNGATED' : 'PARTIAL'

log(`Layers: ${notes.length}/${LAYERS.length}${lostLayers.length ? ' (LOST: ' + lostLayers.join(', ') + ')' : ''} | convergence: ${consult.convergence || 'n/a'} (self-assessed) | gates: ${gateStatus}${notRun.length ? ' (NOT RUN: ' + notRun.join(', ') + ')' : ''} | specifics: ${(fabGate && fabGate.verified) || 0}/${(fabGate && fabGate.checked) || 0} verified | citations: ${(citationGate && citationGate.verified) || 0}/${(citationGate && citationGate.checked) || 0} verified`)

return {
  notes,
  consult: { ...consult, output: finalText, convergence: `${consult.convergence || 'n/a'} (self-assessed; no adversary round ran in this workflow)`, convergenceBasis: 'self-assessed' },
  preGateConsult: consult,
  fabGate, citationGate, gateStatus,
  layers: { dispatched: LAYERS.length, returned: notes.length, lost: lostLayers },
  ...(notRun.length ? { GATE_NOT_RUN: notRun } : {}),
  ...(unresolvedAll.length ? { GATE_UNRESOLVED: unresolvedAll } : {}),
  ...(lostLayers.length ? { PANEL_WARNING: `Incomplete consult — ${lostLayers.join(', ')} never returned. This is decision support built on a partial panel; treat accordingly.` } : {}),
}
