import { Eye, EyeOff, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { procedureById } from '../domain/catalog'
import type { Protocol, ProtocolStep, StepChannel } from '../domain/types'
import { useStore } from '../store'
import '../views/FollowUps.css'
import { WhatsAppPreview } from './WhatsAppPreview'
import { WhyThisWorks } from './WhyThisWorks'

type Unit = 'hours' | 'days' | 'weeks' | 'months'
const UNIT_HOURS: Record<Unit, number> = { hours: 1, days: 24, weeks: 168, months: 720 }
const UNITS: Unit[] = ['hours', 'days', 'weeks', 'months']
const CHANNEL_LABEL: Record<StepChannel, string> = { 'ai-call': 'AI call', whatsapp: 'WhatsApp', visit: 'Clinic visit' }
const CHANNEL_SHORT: Record<StepChannel, string> = { 'ai-call': 'AI call', whatsapp: 'WhatsApp', visit: 'Visit' }

const unitFor = (h: number): Unit => (h >= 720 && h % 720 === 0 ? 'months' : h >= 168 && h % 168 === 0 ? 'weeks' : h >= 24 && h % 24 === 0 ? 'days' : 'hours')
const round2 = (n: number) => Math.round(n * 100) / 100

/** Short label for the timeline: 48 h, 7 d, 3 mo. */
function offsetLabel(h: number): string {
  if (h < 72) return `${round2(h)} h`
  if (h < 24 * 60) return `${round2(h / 24)} d`
  return `${round2(h / 720)} mo`
}

const clone = (p: Protocol): Protocol => structuredClone(p)

/** Editor for one follow-up protocol. Edits stay in a local draft until Save. */
export function ProtocolEditor({ protocolId }: { protocolId: string }) {
  const { state } = useStore()
  const stored = state.protocols.find(p => p.id === protocolId)
  if (!stored) return <div className="empty">Select a protocol to edit.</div>
  return <Editor stored={stored} />
}

function Editor({ stored }: { stored: Protocol }) {
  const { dispatch, toast } = useStore()
  const [draft, setDraft] = useState<Protocol>(() => clone(stored))
  const [source, setSource] = useState<Protocol>(stored)
  const [units, setUnits] = useState<Record<string, Unit>>(() => Object.fromEntries(stored.steps.map(s => [s.id, unitFor(s.offsetHours)])))
  const [preview, setPreview] = useState<string | null>(null)

  // Reload the draft when the stored protocol changes (Save, Reset or a different protocol).
  if (source !== stored) {
    setSource(stored)
    setDraft(clone(stored))
    setUnits(Object.fromEntries(stored.steps.map(s => [s.id, unitFor(s.offsetHours)])))
    setPreview(null)
  }

  const procedure = procedureById(draft.procedureId)
  const dirty = JSON.stringify(draft) !== JSON.stringify(stored)
  const errors = draft.steps.flatMap((s, i) => {
    const out: string[] = []
    if (!(s.offsetHours > 0)) out.push(`Step ${i + 1}: set a time after the procedure.`)
    if (!s.purpose.trim()) out.push(`Step ${i + 1}: add a purpose.`)
    return out
  })

  const patchStep = (id: string, patch: Partial<ProtocolStep>) => setDraft(d => ({ ...d, steps: d.steps.map(s => (s.id === id ? { ...s, ...patch } : s)) }))
  const patchList = (id: string, key: 'questions' | 'redFlags', fn: (list: string[]) => string[]) =>
    setDraft(d => ({ ...d, steps: d.steps.map(s => (s.id === id ? { ...s, [key]: fn(s[key]) } : s)) }))

  const nextStepId = () => {
    const used = draft.steps.map(s => Number(s.id.replace(/\D/g, '')) || 0)
    return `s${Math.max(0, ...used) + 1}`
  }
  const addStep = (hours: number, unit: Unit, purpose: string, channel: StepChannel) => {
    const id = nextStepId()
    setUnits(u => ({ ...u, [id]: unit }))
    setDraft(d => ({
      ...d,
      steps: [
        ...d.steps,
        {
          id,
          offsetHours: hours,
          channel,
          purpose,
          questions: channel === 'visit' ? [] : ['Any pain, swelling or bleeding?', 'Eating comfortably?'],
          redFlags: channel === 'visit' ? [] : ['Pain getting worse', 'Swelling or fever'],
          expected: '',
        },
      ],
    }))
  }
  const removeStep = (id: string) => setDraft(d => ({ ...d, steps: d.steps.filter(s => s.id !== id) }))

  const save = () => {
    if (errors.length) return
    const sorted = { ...draft, steps: [...draft.steps].sort((a, b) => a.offsetHours - b.offsetHours) }
    dispatch({ type: 'UPDATE_PROTOCOL', protocol: sorted })
    toast(`Protocol saved: ${draft.name}`)
  }
  const reset = () => {
    dispatch({ type: 'RESET_PROTOCOL', protocolId: stored.id })
    toast(`Protocol reset to default: ${draft.name}`)
  }

  const sorted = [...draft.steps].sort((a, b) => a.offsetHours - b.offsetHours)
  const maxH = Math.max(24, ...draft.steps.map(s => s.offsetHours))
  const pos = (h: number) => (Math.sqrt(Math.max(0, h)) / Math.sqrt(maxH)) * 100

  return (
    <div className="card pe">
      <div className="card-head">
        <div>
          <h2>{draft.name}</h2>
          <div className="small muted">
            {procedure?.name ?? 'Unknown procedure'} · {draft.steps.length} {draft.steps.length === 1 ? 'step' : 'steps'}
            {stored.editedBy ? ` · Edited by ${stored.editedBy}` : ''}
          </div>
        </div>
        {dirty && <span className="pill pill-amber">Unsaved changes</span>}
      </div>
      <div className="card-body stack-lg">
        <section aria-labelledby="pe-timeline">
          <div className="row">
            <h3 id="pe-timeline">Timeline</h3>
            <WhyThisWorks id="trajectory" />
          </div>
          <div className="pe-scroll">
            <div className="pe-timeline" role="img" aria-label={`Timeline: ${sorted.map(s => `${offsetLabel(s.offsetHours)} ${CHANNEL_SHORT[s.channel]}`).join(', ') || 'no steps'}`}>
              <div className="pe-line" />
              <div className="pe-day0" style={{ left: 0 }}>
                <span className="pe-dot pe-dot-0" />
                <span className="pe-lbl pe-lbl-up">Day 0 (procedure)</span>
              </div>
              {sorted.map((s, i) => (
                <div key={s.id} className="pe-mark" style={{ left: `${pos(s.offsetHours)}%` }}>
                  <span className={`pe-dot pe-dot-${s.channel}`} />
                  <span className={`pe-lbl ${i % 2 === 0 ? 'pe-lbl-down' : 'pe-lbl-down2'}`}>
                    {offsetLabel(s.offsetHours)} · {CHANNEL_SHORT[s.channel]}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className="small muted">Spacing is compressed so early checks stay readable.</p>
        </section>

        <section aria-labelledby="pe-basis">
          <div className="row">
            <h3 id="pe-basis">Basis for the default timings</h3>
            <WhyThisWorks id="protocols" />
          </div>
          <p className="text-2">{stored.basis}</p>
        </section>

        <section aria-labelledby="pe-steps" className="stack">
          <div className="row-between">
            <h3 id="pe-steps">Steps</h3>
            <div className="row" role="group" aria-label="Quick-add a follow-up">
              {[7, 14, 21].map(d => {
                const exists = draft.steps.some(s => s.offsetHours === d * 24)
                return (
                  <button
                    key={d}
                    type="button"
                    className="btn btn-sm"
                    disabled={exists}
                    title={exists ? `A step at ${d} days already exists` : `Add a WhatsApp check at ${d} days`}
                    onClick={() => addStep(d * 24, 'days', `${d}-day check`, 'whatsapp')}
                  >
                    <Plus size={13} aria-hidden="true" />+{d} days
                  </button>
                )
              })}
            </div>
          </div>

          {draft.steps.length === 0 && <div className="empty">No steps. Procedures with this protocol will not get follow-ups. Add a step above.</div>}

          {draft.steps.map((s, i) => {
            const unit = units[s.id] ?? unitFor(s.offsetHours)
            const label = `Step ${i + 1}`
            const isOpen = preview === s.id
            return (
              <div key={s.id} className="pe-step">
                <div className="row-between">
                  <h4>
                    {label} · {offsetLabel(s.offsetHours)} · {CHANNEL_SHORT[s.channel]}
                  </h4>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => removeStep(s.id)} aria-label={`Remove ${label}`}>
                    <Trash2 size={14} aria-hidden="true" />
                    Remove
                  </button>
                </div>

                <div className="pe-grid">
                  <div className="field">
                    <label htmlFor={`${s.id}-off`}>{label}: time after procedure</label>
                    <div className="row" style={{ flexWrap: 'nowrap' }}>
                      <input
                        id={`${s.id}-off`}
                        className="input"
                        type="number"
                        min={0}
                        step="any"
                        value={round2(s.offsetHours / UNIT_HOURS[unit])}
                        onChange={e => patchStep(s.id, { offsetHours: Math.round((Number(e.target.value) || 0) * UNIT_HOURS[unit]) })}
                      />
                      <select
                        className="select"
                        aria-label={`${label}: unit`}
                        value={unit}
                        onChange={e => {
                          const u = e.target.value as Unit
                          const current = s.offsetHours / UNIT_HOURS[unit]
                          setUnits(m => ({ ...m, [s.id]: u }))
                          patchStep(s.id, { offsetHours: Math.round(current * UNIT_HOURS[u]) })
                        }}
                      >
                        {UNITS.map(u => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor={`${s.id}-ch`}>{label}: channel</label>
                    <select id={`${s.id}-ch`} className="select" value={s.channel} onChange={e => patchStep(s.id, { channel: e.target.value as StepChannel })}>
                      {(Object.keys(CHANNEL_LABEL) as StepChannel[]).map(c => (
                        <option key={c} value={c}>
                          {CHANNEL_LABEL[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field pe-wide">
                    <label htmlFor={`${s.id}-pu`}>{label}: purpose</label>
                    <input id={`${s.id}-pu`} className="input" value={s.purpose} onChange={e => patchStep(s.id, { purpose: e.target.value })} />
                  </div>
                </div>

                <div className="field">
                  <div className="row">
                    <label htmlFor={`${s.id}-ex`}>{label}: expected recovery at this point</label>
                    <WhyThisWorks id="trajectory" />
                  </div>
                  <textarea id={`${s.id}-ex`} className="textarea" rows={2} value={s.expected} onChange={e => patchStep(s.id, { expected: e.target.value })} />
                </div>

                {s.channel !== 'visit' && (
                  <div className="pe-grid">
                    <ListEditor
                      title={`${label}: questions`}
                      addLabel="Add question"
                      items={s.questions}
                      onChange={fn => patchList(s.id, 'questions', fn)}
                    />
                    <ListEditor
                      title={`${label}: red flags`}
                      addLabel="Add red flag"
                      red
                      items={s.redFlags}
                      onChange={fn => patchList(s.id, 'redFlags', fn)}
                    />
                  </div>
                )}
                {s.channel === 'visit' && <p className="small muted">Clinic visit: the front desk books this from the queue. Questions are not used.</p>}

                {s.channel === 'whatsapp' && (
                  <div className="stack-sm">
                    <button type="button" className="btn btn-sm" aria-expanded={isOpen} onClick={() => setPreview(isOpen ? null : s.id)}>
                      {isOpen ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      {isOpen ? 'Hide message preview' : 'Preview WhatsApp message'}
                    </button>
                    {isOpen && (
                      <>
                        <WhatsAppPreview kind="followupCheck" vars={{ name: 'Mrs Kulkarni' }} />
                        <p className="small muted">The message carries no clinical detail. The patient replies 1, 2 or 3. A reply of 3 flags the follow-up for staff.</p>
                      </>
                    )}
                  </div>
                )}
                {s.channel === 'ai-call' && (
                  <p className="small muted">
                    Questions are asked in the patient's language. Answers are summarised as a draft for staff to review.
                  </p>
                )}
              </div>
            )
          })}

          <div className="row">
            <button type="button" className="btn" onClick={() => addStep(24 * 7, 'days', 'New check', 'whatsapp')}>
              <Plus size={14} aria-hidden="true" />
              Add step
            </button>
          </div>
        </section>

        {errors.length > 0 && (
          <div className="callout callout-red" role="alert">
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              {errors.map(e => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="card-foot stack-sm">
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty || errors.length > 0}>
            <Save size={14} aria-hidden="true" />
            Save protocol
          </button>
          <button type="button" className="btn" onClick={reset}>
            <RotateCcw size={14} aria-hidden="true" />
            Reset to default
          </button>
          {dirty && (
            <button type="button" className="btn btn-ghost" onClick={() => { setDraft(clone(stored)); setUnits(Object.fromEntries(stored.steps.map(s => [s.id, unitFor(s.offsetHours)]))) }}>
              Discard edits
            </button>
          )}
        </div>
        <p className="small muted">Changes apply to procedures completed from now on.</p>
      </div>
    </div>
  )
}

function ListEditor({ title, addLabel, items, onChange, red }: { title: string; addLabel: string; items: string[]; onChange: (fn: (l: string[]) => string[]) => void; red?: boolean }) {
  return (
    <div className="stack-sm">
      <span className="label" style={red ? { color: 'var(--red)' } : undefined}>
        {title}
      </span>
      {items.length === 0 && <span className="small muted">None.</span>}
      {items.map((q, i) => (
        <div key={i} className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            className={`input${red ? ' pe-red' : ''}`}
            aria-label={`${title}, item ${i + 1}`}
            value={q}
            onChange={e => onChange(l => l.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <button type="button" className="icon-btn" aria-label={`Remove ${title}, item ${i + 1}`} onClick={() => onChange(l => l.filter((_, j) => j !== i))}>
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
      <div>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(l => [...l, ''])}>
          <Plus size={13} aria-hidden="true" />
          {addLabel}
        </button>
      </div>
    </div>
  )
}
