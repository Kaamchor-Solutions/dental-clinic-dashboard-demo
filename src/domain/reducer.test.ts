import { describe, expect, it } from 'vitest'
import { initialState } from './fixtures'
import { GUIDE, GUIDE_PATIENT_ID, applyGuide, canSign, reducer } from './reducer'
import { balanceFor, escalations } from './selectors'

describe('intake', () => {
  it('registers, submits and merges a new patient', () => {
    let s = reducer(initialState(), { type: 'START_REGISTRATION', name: 'Test Patient', phone: '+91 00000 00019', lang: 'hi' })
    const id = s.selectedPatientId!
    expect(s.patients.find(p => p.id === id)?.status).toBe('prereg')
    s = reducer(s, { type: 'SIMULATE_PREREG_SUBMIT', patientId: id })
    expect(s.patients.find(p => p.id === id)?.status).toBe('submitted')
    s = reducer(s, { type: 'MERGE_PREREG', patientId: id })
    const p = s.patients.find(p => p.id === id)!
    expect(p.status).toBe('active')
    expect(p.alerts.length).toBeGreaterThan(0)
    expect(p.historyConfirmedOn).toBe(s.today)
  })
})

describe('follow-ups', () => {
  it('schedules protocol follow-ups and AI calls when an extraction is done', () => {
    const s0 = initialState()
    const appt = s0.appointments.find(a => a.patientId === 'p06' && a.date === s0.today)!
    const s = reducer(s0, { type: 'SET_APPT_STATUS', id: appt.id, status: 'done' })
    const fus = s.followUps.filter(f => f.appointmentId === appt.id)
    expect(fus).toHaveLength(2)
    expect(fus[0].dueAt).toBe('2026-10-28T20:00')
    expect(s.calls.some(c => c.followUpId === fus[0].id && c.disposition === 'pending')).toBe(true)
  })

  it('flags a worsening call and resolves it', () => {
    let s = initialState()
    s = reducer(s, { type: 'RUN_CALL', callId: 'c04', scenario: 'worse' })
    expect(s.calls.find(c => c.id === 'c04')?.flag).toBe('same-day')
    expect(s.followUps.find(f => f.id === 'f10')?.status).toBe('flagged')
    expect(escalations(s).map(c => c.id)).toContain('c04')
    s = reducer(s, { type: 'RESOLVE_ESCALATION', callId: 'c04', resolution: 'Called back' })
    expect(escalations(s).map(c => c.id)).not.toContain('c04')
  })
})

describe('case notes', () => {
  it('cannot sign until mandatory fields are confirmed; signed notes are locked', () => {
    let s = initialState()
    const n = s.notes.find(n => n.id === 'n04')!
    expect(canSign(n)).toBe(false)
    s = reducer(s, { type: 'SIGN_NOTE', noteId: 'n04' })
    expect(s.notes.find(n => n.id === 'n04')?.status).toBe('draft')
    s = reducer(s, { type: 'CONFIRM_ALL_NOTE_FIELDS', noteId: 'n04' })
    s = reducer(s, { type: 'SIGN_NOTE', noteId: 'n04' })
    expect(s.notes.find(n => n.id === 'n04')?.status).toBe('signed')
    s = reducer(s, { type: 'UPDATE_NOTE_FIELD', noteId: 'n04', field: 'diagnosis', value: 'changed' })
    expect(s.notes.find(n => n.id === 'n04')?.fields.diagnosis).not.toBe('changed')
    s = reducer(s, { type: 'ADD_ADDENDUM', noteId: 'n04', text: 'Correction' })
    expect(s.notes.find(n => n.id === 'n04')?.addenda).toHaveLength(1)
  })
})

describe('payments', () => {
  it('moves a link sent -> viewed -> paid and issues a bill', () => {
    let s = initialState()
    s = reducer(s, { type: 'CREATE_PAYMENT_LINK', patientId: 'p06', amount: 1500, purpose: 'Extraction 47' })
    const id = s.payments[s.payments.length - 1].id
    s = reducer(s, { type: 'ADVANCE_PAYMENT', id })
    expect(s.payments.find(p => p.id === id)?.status).toBe('viewed')
    s = reducer(s, { type: 'ADVANCE_PAYMENT', id })
    const link = s.payments.find(p => p.id === id)!
    expect(link.status).toBe('paid')
    expect(s.invoices.find(i => i.id === link.invoiceId)?.number).toBe('BOS/26-27/0144')
  })

  it('computes outstanding balances', () => {
    const s = initialState()
    expect(balanceFor(s, 'p14')).toBe(4000)
    expect(balanceFor(s, 'p12')).toBe(0)
  })
})

describe('guided demo', () => {
  it('replays every step deterministically', () => {
    for (let i = 0; i < GUIDE.length; i++) {
      const a = applyGuide(i)
      const b = applyGuide(i)
      expect(a).toEqual(b)
      expect(a.view).toBe(GUIDE[i].view)
    }
    const end = applyGuide(GUIDE.length - 1)
    expect(end.patients.find(p => p.id === GUIDE_PATIENT_ID)?.status).toBe('active')
    expect(end.notes.find(n => n.patientId === GUIDE_PATIENT_ID)?.status).toBe('signed')
    expect(end.payments.find(p => p.patientId === GUIDE_PATIENT_ID)?.status).toBe('paid')
    expect(end.calls.find(c => c.patientId === GUIDE_PATIENT_ID && c.campaign === 'post-op')?.resolved).toBe(true)
  })
})

import { findFreeSlots } from './slots'
describe('slots', () => {
  it('finds free slots in sessions and honours reserved blocks', () => {
    const s = initialState()
    const slots = findFreeSlots(s, { date: '2026-10-27', minutes: 30 })
    expect(slots.length).toBeGreaterThan(0)
    expect(slots.every(x => !x.reserved)).toBe(true)
    const np = findFreeSlots(s, { date: '2026-10-27', minutes: 40, chair: 2, allowReserved: 'new-patient' })
    expect(np.some(x => x.reserved === 'new-patient')).toBe(true)
  })
})
