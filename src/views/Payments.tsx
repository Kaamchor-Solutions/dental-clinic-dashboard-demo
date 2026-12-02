import { useMemo, useState } from 'react'
import { Printer, Send } from 'lucide-react'
import './Payments.css'
import { PageHeader } from '../components/PageHeader'
import { PatientLink } from '../components/PatientLink'
import { Modal } from '../components/Modal'
import { StatusPill, type Tone } from '../components/StatusPill'
import { WhatsAppPreview } from '../components/WhatsAppPreview'
import { WhyThisWorks } from '../components/WhyThisWorks'
import { CLINIC, PAYMENT_PROVIDERS, procedureById } from '../domain/catalog'
import { balanceFor, collectedToday, nextAppointment, outstanding, patientById } from '../domain/selectors'
import { addDays, fmtDate, fmtDateTime, fmtTime, inr } from '../domain/time'
import type { Invoice, PaymentLink, PaymentStatus, State, TreatmentPlan } from '../domain/types'
import { useStore } from '../store'

type Tab = 'links' | 'outstanding' | 'estimates' | 'bills'
interface LinkDraft { patientId?: string; amount?: number; purpose?: string }

const STATUS_TONE: Record<PaymentStatus, Tone> = { sent: 'blue', viewed: 'amber', paid: 'green', expired: 'neutral' }
const statusLabel = (l: PaymentLink) =>
  l.status === 'paid' ? `Paid${l.method ? ` by ${l.method}` : ''}` : l.status === 'viewed' ? 'Opened' : l.status === 'sent' ? 'Sent' : 'Expired'

const planSummary = (plan: TreatmentPlan) =>
  plan.items.map(i => `${procedureById(i.procedureId).name.toLowerCase()}${i.tooth ? ` ${i.tooth}` : ''}`).join(', ')
const planTotal = (plan: TreatmentPlan) => plan.items.reduce((s, i) => s + i.fee, 0)

/** Bill figures: taxable value, CGST/SGST at 9% each on 18% lines, and the grand total. */
const billTotals = (inv: Invoice) => {
  const subtotal = inv.lines.reduce((s, l) => s + l.amount, 0)
  const taxable = inv.lines.filter(l => l.gstRate === 18).reduce((s, l) => s + l.amount, 0)
  const half = Math.round(taxable * 0.09)
  return { subtotal, taxable, half, total: subtotal + half * 2, hasGst: taxable > 0 }
}

const shortCode = (patientId: string, amount: number) => (patientId.replace(/\D/g, '') + amount).slice(-4).padStart(4, '0')

export default function Payments() {
  const { state, dispatch, toast } = useStore()
  const [tab, setTab] = useState<Tab>('links')
  const [linkDraft, setLinkDraft] = useState<LinkDraft | null>(null)
  const [cashFor, setCashFor] = useState<string | null>(null)
  const [billId, setBillId] = useState<string | null>(null)
  const [estimateId, setEstimateId] = useState<string | null>(null)

  const month = state.today.slice(0, 7)
  const out = useMemo(() => outstanding(state), [state])
  const outTotal = out.reduce((s, x) => s + x.balance, 0)
  const awaiting = state.payments.filter(l => l.status === 'sent' || l.status === 'viewed')
  const monthTotal =
    state.invoices.filter(i => i.date.startsWith(month)).reduce((s, i) => s + i.paid, 0) +
    state.payments.filter(l => l.status === 'paid' && !l.invoiceId && l.paidAt?.startsWith(month)).reduce((s, l) => s + l.amount, 0)
  const links = [...state.payments].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const invoices = [...state.invoices].sort((a, b) => (a.date < b.date ? 1 : a.number < b.number ? 1 : -1))
  const plans = [...state.plans].sort((a, b) => (a.createdOn < b.createdOn ? 1 : -1))

  const remind = (l: PaymentLink) => {
    dispatch({ type: 'SEND_PAYMENT_REMINDER', id: l.id })
    toast(`Reminder sent to ${patientById(state, l.patientId)?.name ?? 'patient'} by ${l.channel === 'sms' ? 'SMS' : 'WhatsApp'}`)
  }

  const depositLinkFor = (plan: TreatmentPlan) =>
    state.payments.find(l => l.patientId === plan.patientId && l.purpose.startsWith('Deposit:') && l.status !== 'expired')

  const sendDeposit = (plan: TreatmentPlan) => {
    dispatch({ type: 'CREATE_PAYMENT_LINK', patientId: plan.patientId, amount: plan.depositRequired, purpose: `Deposit: ${planSummary(plan)}`, provider: 'Razorpay', channel: 'whatsapp' })
    toast(`Deposit link for ${inr(plan.depositRequired)} sent to ${patientById(state, plan.patientId)?.name ?? 'patient'}`)
  }

  const bill = state.invoices.find(i => i.id === billId)
  const estimate = state.plans.find(p => p.id === estimateId)

  return (
    <>
      <PageHeader
        title="Payments"
        intro="Send a payment link to the patient's phone. The patient pays by UPI, card or netbanking."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setLinkDraft({})}>
            <Send size={15} aria-hidden="true" /> New payment link
          </button>
        }
      />
      <div className="row" style={{ marginBottom: 12 }}>
        <span className="small text-2">How payment links work</span>
        <WhyThisWorks id="paymentLinks" />
      </div>

      <div className="pay-stats">
        <div className="card stat"><div className="label">Collected today</div><div className="value">{inr(collectedToday(state))}</div><div className="sub">{fmtDate(state.today)}</div></div>
        <div className="card stat"><div className="label">Collected this month</div><div className="value">{inr(monthTotal)}</div><div className="sub">Links and cash bills</div></div>
        <div className="card stat"><div className="label">Outstanding</div><div className="value">{inr(outTotal)}</div><div className="sub">{out.length} {out.length === 1 ? 'patient' : 'patients'} owe money</div></div>
        <div className="card stat"><div className="label">Links awaiting payment</div><div className="value">{awaiting.length}</div><div className="sub">Sent or opened, not paid</div></div>
      </div>

      <div className="tabs" role="tablist" aria-label="Payments sections">
        {([['links', 'Payment links'], ['outstanding', 'Outstanding'], ['estimates', 'Estimates'], ['bills', 'Bills']] as [Tab, string][]).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        {tab === 'links' && (
          <div className="table-wrap" role="tabpanel" aria-label="Payment links">
            {links.length === 0 ? <div className="empty">No payment links yet. Use New payment link to send one.</div> : (
              <table className="table">
                <thead><tr><th>Created</th><th>Patient</th><th>Purpose</th><th>Amount</th><th>Provider</th><th>Channel</th><th>Status</th><th>Reminders</th><th>Expiry</th><th>Actions</th></tr></thead>
                <tbody>
                  {links.map(l => {
                    const open = l.status === 'sent' || l.status === 'viewed'
                    const limit = l.remindersSent >= 3
                    return (
                      <tr key={l.id}>
                        <td className="nowrap">{fmtDateTime(l.createdAt)}</td>
                        <td><PatientLink id={l.patientId} /></td>
                        <td>{l.purpose}</td>
                        <td className="mono nowrap">{inr(l.amount)}</td>
                        <td>{l.provider}</td>
                        <td>{l.channel === 'sms' ? 'SMS' : 'WhatsApp'}</td>
                        <td>
                          <StatusPill tone={STATUS_TONE[l.status]}>{statusLabel(l)}</StatusPill>
                          {l.paidAt && <div className="pay-sub">{fmtDateTime(l.paidAt)}</div>}
                        </td>
                        <td className="mono">{l.remindersSent}</td>
                        <td className="nowrap">{fmtDate(l.expiresAt.slice(0, 10), false)}</td>
                        <td>
                          <div className="pay-actions">
                            {open && (
                              <>
                                <button type="button" className="btn btn-sm" disabled={limit} title={limit ? 'Limit reached, call the patient' : 'Send a reminder'} onClick={() => remind(l)}>Send reminder</button>
                                <button type="button" className="btn btn-sm btn-ghost muted" title="Prototype only: acts as the patient" onClick={() => dispatch({ type: 'ADVANCE_PAYMENT', id: l.id })}>
                                  {l.status === 'sent' ? 'Patient opens link' : 'Patient pays by UPI'}
                                </button>
                              </>
                            )}
                            {l.status === 'paid' && l.invoiceId && <button type="button" className="btn btn-sm" onClick={() => setBillId(l.invoiceId!)}>View bill</button>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'outstanding' && (
          <div className="table-wrap" role="tabpanel" aria-label="Outstanding balances">
            {out.length === 0 ? <div className="empty">No balances outstanding.</div> : (
              <table className="table">
                <thead><tr><th>Patient</th><th>Balance</th><th>Last payment link</th><th>Next appointment</th><th>Actions</th></tr></thead>
                <tbody>
                  {out.map(({ patient, balance }) => {
                    const last = links.find(l => l.patientId === patient.id)
                    const next = nextAppointment(state, patient.id)
                    return (
                      <tr key={patient.id}>
                        <td><PatientLink id={patient.id} /><div className="pay-sub">{patient.phone}</div></td>
                        <td className="mono nowrap"><strong>{inr(balance)}</strong></td>
                        <td>{last ? <><StatusPill tone={STATUS_TONE[last.status]}>{statusLabel(last)}</StatusPill><div className="pay-sub">{inr(last.amount)}, {fmtDate(last.createdAt.slice(0, 10), false)}</div></> : <span className="muted">No link sent</span>}</td>
                        <td>{next ? <>{fmtDate(next.date)}, {fmtTime(next.start)}<div className="pay-sub">{procedureById(next.procedureId).name}{next.tooth ? `, tooth ${next.tooth}` : ''}</div></> : <span className="muted">None booked</span>}</td>
                        <td>
                          <div className="pay-actions">
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => setLinkDraft({ patientId: patient.id, amount: balance, purpose: 'Balance due' })}>Send link</button>
                            <button type="button" className="btn btn-sm" onClick={() => setCashFor(patient.id)}>Record cash</button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'estimates' && (
          <div className="card-body" role="tabpanel" aria-label="Estimates">
            {plans.length === 0 ? <div className="empty">No treatment estimates yet.</div> : (
              <div className="pay-plans">
                {plans.map(plan => {
                  const dep = depositLinkFor(plan)
                  const tone: Tone = plan.status === 'proposed' ? 'amber' : plan.status === 'accepted' ? 'blue' : 'green'
                  return (
                    <article key={plan.id} className="card" aria-label={`Estimate for ${patientById(state, plan.patientId)?.name ?? 'patient'}`}>
                      <div className="card-head">
                        <div>
                          <h3 className="pay-title"><PatientLink id={plan.patientId} /></h3>
                          <div className="pay-sub">Created {fmtDate(plan.createdOn)}{plan.acceptedOn ? `, accepted ${fmtDate(plan.acceptedOn, false)}` : ''}</div>
                        </div>
                        <StatusPill tone={tone}>{plan.status[0].toUpperCase() + plan.status.slice(1)}</StatusPill>
                      </div>
                      <div className="card-body">
                        <ul className="pay-items">
                          {plan.items.map((it, i) => (
                            <li key={i}>
                              <span className={it.done ? 'done' : ''}>{procedureById(it.procedureId).name}{it.tooth ? `, tooth ${it.tooth}` : ''}{it.done ? ' (done)' : ''}</span>
                              <span className="mono nowrap">{inr(it.fee)}</span>
                            </li>
                          ))}
                          <li><strong>Total</strong><strong className="mono">{inr(planTotal(plan))}</strong></li>
                        </ul>
                        <p className="small text-2" style={{ marginTop: 8 }}>Deposit required: {plan.depositRequired > 0 ? inr(plan.depositRequired) : 'none'}</p>
                      </div>
                      <div className="card-foot pay-actions">
                        {plan.status === 'proposed' && <button type="button" className="btn btn-sm btn-primary" onClick={() => { dispatch({ type: 'ACCEPT_PLAN', planId: plan.id }); toast('Estimate marked as accepted') }}>Patient accepts</button>}
                        {plan.status === 'accepted' && plan.depositRequired > 0 && (
                          dep ? <StatusPill tone={dep.status === 'paid' ? 'green' : 'blue'}>{dep.status === 'paid' ? 'Deposit paid' : 'Deposit link sent'}</StatusPill>
                            : <button type="button" className="btn btn-sm btn-primary" onClick={() => sendDeposit(plan)}>Send deposit link</button>
                        )}
                        <button type="button" className="btn btn-sm" onClick={() => setEstimateId(plan.id)}><Printer size={13} aria-hidden="true" /> Print estimate</button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'bills' && (
          <div className="table-wrap" role="tabpanel" aria-label="Bills">
            <div className="row" style={{ padding: '10px 16px 0' }}><span className="small text-2">Bill of Supply or Tax Invoice</span><WhyThisWorks id="gst" /></div>
            {invoices.length === 0 ? <div className="empty">No bills issued yet.</div> : (
              <table className="table">
                <thead><tr><th>Bill number</th><th>Date</th><th>Patient</th><th>Type</th><th>Total</th><th>Paid</th></tr></thead>
                <tbody>
                  {invoices.map(inv => {
                    const t = billTotals(inv)
                    return (
                      <tr key={inv.id} className="clickable">
                        <td><button type="button" className="btn btn-sm btn-ghost" onClick={() => setBillId(inv.id)}>{inv.number}</button></td>
                        <td className="nowrap">{fmtDate(inv.date)}</td>
                        <td><PatientLink id={inv.patientId} /></td>
                        <td><StatusPill tone={t.hasGst ? 'violet' : 'neutral'}>{t.hasGst ? 'Tax Invoice' : 'Bill of Supply'}</StatusPill></td>
                        <td className="mono nowrap">{inr(t.total)}</td>
                        <td className="mono nowrap">{inr(inv.paid)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {linkDraft && <LinkModal state={state} draft={linkDraft} onClose={() => setLinkDraft(null)} />}
      {cashFor && <CashModal patientId={cashFor} onClose={() => setCashFor(null)} />}
      {bill && <BillModal state={state} inv={bill} onClose={() => setBillId(null)} />}
      {estimate && <EstimateModal state={state} plan={estimate} onClose={() => setEstimateId(null)} />}
    </>
  )
}

function LinkModal({ state, draft, onClose }: { state: State; draft: LinkDraft; onClose: () => void }) {
  const { dispatch, toast } = useStore()
  const [search, setSearch] = useState('')
  const [patientId, setPatientId] = useState(draft.patientId ?? '')
  const [amount, setAmount] = useState(draft.amount ? String(draft.amount) : '')
  const [purpose, setPurpose] = useState(draft.purpose ?? '')
  const [provider, setProvider] = useState<PaymentLink['provider']>('Razorpay')
  const [channel, setChannel] = useState<PaymentLink['channel']>('whatsapp')

  const q = search.trim().toLowerCase()
  const options = state.patients.filter(p => p.id === patientId || !q || p.name.toLowerCase().includes(q) || p.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')))
  const patient = patientById(state, patientId)
  const amt = Math.round(Number(amount))
  const valid = !!patient && amt > 0 && purpose.trim().length > 0

  const chips = useMemo(() => {
    if (!patient) return []
    const out: { label: string; amount: number; purpose: string }[] = []
    const plan = state.plans.find(p => p.patientId === patient.id && p.status !== 'completed')
    if (plan) {
      if (plan.depositRequired > 0) out.push({ label: `Deposit ${inr(plan.depositRequired)}`, amount: plan.depositRequired, purpose: `Deposit: ${planSummary(plan)}` })
      for (const it of plan.items.filter(i => !i.done)) {
        const name = procedureById(it.procedureId).name
        out.push({ label: `${name}${it.tooth ? ` ${it.tooth}` : ''} ${inr(it.fee)}`, amount: it.fee, purpose: `${name}${it.tooth ? ` ${it.tooth}` : ''}` })
      }
      const rest = plan.items.filter(i => !i.done).reduce((s, i) => s + i.fee, 0)
      if (rest > 0) out.push({ label: `Remaining plan ${inr(rest)}`, amount: rest, purpose: `Remaining treatment: ${planSummary(plan)}` })
    }
    const bal = balanceFor(state, patient.id)
    if (bal > 0) out.push({ label: `Balance due ${inr(bal)}`, amount: bal, purpose: 'Balance due' })
    return out
  }, [state, patient])

  const send = () => {
    if (!valid || !patient) return
    dispatch({ type: 'CREATE_PAYMENT_LINK', patientId: patient.id, amount: amt, purpose: purpose.trim(), provider, channel })
    toast(`Payment link for ${inr(amt)} sent to ${patient.name} by ${channel === 'sms' ? 'SMS' : 'WhatsApp'}`)
    onClose()
  }

  return (
    <Modal wide title="New payment link" onClose={onClose} footer={
      <>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={!valid} onClick={send}>Send payment link</button>
      </>
    }>
      <div className="pay-modal-grid">
        <div className="stack">
          <div className="field">
            <label htmlFor="pl-search">Search patient</label>
            <input id="pl-search" className="input" placeholder="Name or phone" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="pl-patient">Patient</label>
            <select id="pl-patient" className="select" value={patientId} onChange={e => setPatientId(e.target.value)}>
              <option value="">Select a patient</option>
              {options.map(p => <option key={p.id} value={p.id}>{p.name}, {p.phone}</option>)}
            </select>
            {options.length === 0 && <span className="small muted">No patient matches this search.</span>}
          </div>
          {patient && chips.length > 0 && (
            <div className="field">
              <span className="label">Quick fill</span>
              <div className="pay-chips">
                {chips.map((c, i) => <button key={`${c.label}-${i}`} type="button" className="pay-chip" onClick={() => { setAmount(String(c.amount)); setPurpose(c.purpose) }}>{c.label}</button>)}
              </div>
            </div>
          )}
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="pl-amount">Amount (₹)</label>
              <input id="pl-amount" className="input" type="number" inputMode="numeric" min={1} step={1} value={amount} onChange={e => setAmount(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="pl-provider">Provider</label>
              <select id="pl-provider" className="select" value={provider} onChange={e => setProvider(e.target.value as PaymentLink['provider'])}>
                {PAYMENT_PROVIDERS.map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="pl-purpose">Purpose</label>
            <input id="pl-purpose" className="input" placeholder="Example: Crown 26" value={purpose} onChange={e => setPurpose(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="pl-channel">Send by</label>
            <select id="pl-channel" className="select" value={channel} onChange={e => setChannel(e.target.value as PaymentLink['channel'])}>
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
            </select>
          </div>
          <div className="callout callout-blue">UPI links accept only full payment. Use a card or netbanking link for part payment.</div>
        </div>
        <div>
          <WhatsAppPreview
            kind="paymentLink"
            lang={patient?.lang}
            showToggle={false}
            vars={{
              name: patient?.name.split(' ')[0] ?? 'Patient',
              amount: inr(amt > 0 ? amt : 0),
              purpose: purpose.trim() || 'treatment',
              link: `pay.example/l/bm${shortCode(patientId, amt > 0 ? amt : 0)}`,
            }}
            buttonLabel={`Pay ${inr(amt > 0 ? amt : 0)}`}
          />
          {patient && <p className="small muted" style={{ marginTop: 6 }}>Sent in the patient's language ({patient.lang === 'en' ? 'English' : patient.lang === 'hi' ? 'Hindi' : 'Marathi'}).</p>}
        </div>
      </div>
    </Modal>
  )
}

function CashModal({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const { state, dispatch, toast } = useStore()
  const patient = patientById(state, patientId)
  const bal = balanceFor(state, patientId)
  const [amount, setAmount] = useState(bal > 0 ? String(bal) : '')
  const [purpose, setPurpose] = useState('Balance due')
  const amt = Math.round(Number(amount))
  const valid = amt > 0 && purpose.trim().length > 0
  const save = () => {
    if (!valid) return
    dispatch({ type: 'RECORD_CASH_PAYMENT', patientId, amount: amt, purpose: purpose.trim() })
    toast(`Cash ${inr(amt)} recorded for ${patient?.name}. Bill issued.`)
    onClose()
  }
  return (
    <Modal title={`Record cash: ${patient?.name ?? ''}`} onClose={onClose} footer={
      <>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={!valid} onClick={save}>Record cash and issue bill</button>
      </>
    }>
      <div className="stack">
        <p className="small text-2">Balance due: {inr(bal)}. A Bill of Supply is issued for the amount received.</p>
        <div className="field">
          <label htmlFor="cash-amount">Amount received (₹)</label>
          <input id="cash-amount" className="input" type="number" inputMode="numeric" min={1} value={amount} onChange={e => setAmount(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cash-purpose">Purpose</label>
          <input id="cash-purpose" className="input" value={purpose} onChange={e => setPurpose(e.target.value)} />
        </div>
      </div>
    </Modal>
  )
}

function DocHead({ right }: { right: React.ReactNode }) {
  return (
    <div className="pay-doc-head">
      <div>
        <h3>{CLINIC.name}</h3>
        <div>{CLINIC.area}</div>
        <div>{CLINIC.phone}</div>
        <div>GSTIN {CLINIC.gstin}</div>
      </div>
      <div style={{ textAlign: 'right' }}>{right}</div>
    </div>
  )
}

function BillModal({ state, inv, onClose }: { state: State; inv: Invoice; onClose: () => void }) {
  const patient = patientById(state, inv.patientId)
  const t = billTotals(inv)
  const link = state.payments.find(l => l.invoiceId === inv.id)
  const method = link?.method ?? 'Cash'
  const due = Math.max(0, t.total - inv.paid)
  return (
    <Modal title={<span className="pay-title">{t.hasGst ? 'Tax Invoice' : 'Bill of Supply'} <WhyThisWorks id="gst" /></span>} onClose={onClose} footer={
      <>
        <button type="button" className="btn" disabled title="Not in prototype">Download PDF</button>
        <button type="button" className="btn" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> Print</button>
        <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>
      </>
    }>
      <div className="pay-doc">
        <DocHead right={<><h3>{t.hasGst ? 'Tax Invoice' : 'Bill of Supply'}</h3><div>No. {inv.number}</div><div>Date {fmtDate(inv.date)}</div></>} />
        <div><strong>{patient?.name}</strong></div>
        <div>{patient?.phone}</div>
        <table>
          <thead><tr><th>Description</th>{t.hasGst && <th className="num">GST</th>}<th className="num">Amount</th></tr></thead>
          <tbody>
            {inv.lines.map((l, i) => <tr key={i}><td>{l.description}</td>{t.hasGst && <td className="num">{l.gstRate}%</td>}<td className="num">{inr(l.amount)}</td></tr>)}
          </tbody>
        </table>
        <div className="totals">
          {t.hasGst && (
            <>
              <div><span>Taxable value</span><span>{inr(t.taxable)}</span></div>
              <div><span>CGST 9%</span><span>{inr(t.half)}</span></div>
              <div><span>SGST 9%</span><span>{inr(t.half)}</span></div>
            </>
          )}
          <div className="grand"><span>Total</span><span>{inr(t.total)}</span></div>
          <div><span>Amount paid ({method})</span><span>{inr(inv.paid)}</span></div>
          {due > 0 && <div><span>Balance</span><span>{inr(due)}</span></div>}
        </div>
        <p className="pay-note">
          {t.hasGst ? 'GST charged at 18% on cosmetic procedures.' : 'Health care services by a clinical establishment are exempt from GST.'}
        </p>
      </div>
    </Modal>
  )
}

function EstimateModal({ state, plan, onClose }: { state: State; plan: TreatmentPlan; onClose: () => void }) {
  const patient = patientById(state, plan.patientId)
  return (
    <Modal title="Treatment estimate" onClose={onClose} footer={
      <>
        <button type="button" className="btn" onClick={onClose}>Close</button>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> Print</button>
      </>
    }>
      <div className="pay-doc">
        <DocHead right={<><h3>Estimate</h3><div>Date {fmtDate(plan.createdOn)}</div><div>Valid until {fmtDate(addDays(plan.createdOn, 30))}</div></>} />
        <div><strong>{patient?.name}</strong>, {patient?.age} {patient?.sex}</div>
        <div>{patient?.phone}</div>
        <table>
          <thead><tr><th>Procedure</th><th>Tooth (FDI)</th><th className="num">Fee</th></tr></thead>
          <tbody>
            {plan.items.map((it, i) => <tr key={i}><td>{procedureById(it.procedureId).name}</td><td>{it.tooth ?? '-'}</td><td className="num">{inr(it.fee)}</td></tr>)}
          </tbody>
        </table>
        <div className="totals">
          <div className="grand"><span>Total</span><span>{inr(planTotal(plan))}</span></div>
          <div><span>Deposit required</span><span>{plan.depositRequired > 0 ? inr(plan.depositRequired) : 'None'}</span></div>
        </div>
        <p className="pay-note">Fees are an estimate. The dentist may revise the plan after examination. Valid for 30 days from the date above.</p>
        <div className="pay-sign"><div>Patient signature</div><div>Dentist signature</div></div>
      </div>
    </Modal>
  )
}
