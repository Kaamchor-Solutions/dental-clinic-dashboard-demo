import { Search } from 'lucide-react'
import { useState } from 'react'
import { NewPatientWizard } from '../components/NewPatientWizard'
import { PageHeader } from '../components/PageHeader'
import { PatientLink } from '../components/PatientLink'
import { StatusPill } from '../components/StatusPill'
import { LANG_LABEL } from '../domain/i18n'
import { awaitingReview, balanceFor, lastVisit, nextAppointment } from '../domain/selectors'
import { fmtDate, fmtTime, inr } from '../domain/time'
import type { Patient } from '../domain/types'
import { useStore } from '../store'
import './Patients.css'

type Filter = 'all' | 'prereg' | 'submitted' | 'alerts'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'prereg', label: 'Waiting for form' },
  { id: 'submitted', label: 'Form to review' },
  { id: 'alerts', label: 'Medical alerts' },
]
const RANK: Record<Patient['status'], number> = { submitted: 0, prereg: 1, active: 2 }

export default function Patients() {
  const { state, openPatient } = useStore()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [wizard, setWizard] = useState<{ patientId?: string } | null>(null)

  const q = query.trim().toLowerCase()
  const qDigits = q.replace(/\D/g, '')
  const rows = state.patients
    .filter(p => {
      if (filter === 'prereg' && p.status !== 'prereg') return false
      if (filter === 'submitted' && p.status !== 'submitted') return false
      if (filter === 'alerts' && p.alerts.length === 0) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || (qDigits.length > 0 && p.phone.replace(/\D/g, '').includes(qDigits))
    })
    .sort((a, b) => RANK[a.status] - RANK[b.status] || a.name.localeCompare(b.name))

  const toReview = awaitingReview(state)

  return (
    <>
      <PageHeader
        title="Patients"
        intro="Find a patient by name or phone number. New patients start with a short call."
        actions={<button type="button" className="btn btn-primary" onClick={() => setWizard({})}>New patient</button>}
      />

      {toReview.length > 0 && (
        <div className="callout callout-blue pt-callout" role="status">
          <span>
            {toReview.length === 1 ? '1 form is' : `${toReview.length} forms are`} waiting for review: {toReview.map(p => p.name).join(', ')}.
          </span>
          <button type="button" className="btn btn-sm" onClick={() => setFilter('submitted')}>Show forms to review</button>
        </div>
      )}

      <div className="pt-tools">
        <div className="pt-search">
          <Search size={15} aria-hidden="true" />
          <input
            className="input" type="search" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Name or phone number" aria-label="Search patients by name or phone number"
          />
        </div>
        <div className="segmented" role="group" aria-label="Filter patients">
          {FILTERS.map(f => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
      </div>

      <div className="card">
        {rows.length === 0 ? (
          <div className="empty">
            {state.patients.length === 0 ? 'No patients yet. Use New patient to add the first one.' : 'No patients match. Clear the search or choose All.'}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <caption className="pt-sub" style={{ textAlign: 'left', padding: '8px 12px' }}>{rows.length} of {state.patients.length} patients</caption>
              <thead>
                <tr>
                  <th scope="col">Patient</th>
                  <th scope="col" className="pt-col-phone">Phone</th>
                  <th scope="col" className="pt-col-lang">Language</th>
                  <th scope="col" className="pt-col-last">Last visit</th>
                  <th scope="col" className="pt-col-next">Next appointment</th>
                  <th scope="col" className="pt-col-balance">Balance</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(p => {
                  const lv = lastVisit(state, p.id)
                  const na = nextAppointment(state, p.id)
                  const bal = balanceFor(state, p.id)
                  return (
                    <tr key={p.id} className="clickable" onClick={() => openPatient(p.id)}>
                      <td>
                        <div className="pt-name">
                          <PatientLink id={p.id} />
                          <span className="pt-sub">{p.age ? `${p.age} y` : 'Age not given'}, {p.sex === 'F' ? 'F' : 'M'}</span>
                        </div>
                      </td>
                      <td className="pt-col-phone nowrap">{p.phone}</td>
                      <td className="pt-col-lang" lang={p.lang}>{LANG_LABEL[p.lang]}</td>
                      <td className="pt-col-last nowrap">{lv ? fmtDate(lv.date, false) : <span className="muted">None</span>}</td>
                      <td className="pt-col-next nowrap">{na ? `${fmtDate(na.date, false)}, ${fmtTime(na.start)}` : <span className="muted">None</span>}</td>
                      <td className="pt-col-balance mono">{bal > 0 ? <StatusPill tone="amber">{inr(bal)} due</StatusPill> : <span className="muted">Nil</span>}</td>
                      <td>
                        <div className="row">
                          {p.status === 'prereg' && <StatusPill tone="amber">Waiting for form</StatusPill>}
                          {p.status === 'submitted' && <StatusPill tone="blue">Form to review</StatusPill>}
                          {p.status === 'active' && <StatusPill>Active</StatusPill>}
                          {p.status === 'submitted' && (
                            <button
                              type="button" className="btn btn-sm btn-primary"
                              onClick={e => { e.stopPropagation(); setWizard({ patientId: p.id }) }}
                              aria-label={`Review form for ${p.name}`}
                            >
                              Review form
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {wizard && <NewPatientWizard patientId={wizard.patientId} onClose={() => setWizard(null)} />}
    </>
  )
}
