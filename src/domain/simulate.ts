// Canned, deterministic "AI" outputs. Nothing here calls a model or the network.
// In the real product these would come from speech-to-text + an LLM, OCR, and a voice-agent provider.
import { CLINIC, procedureById } from './catalog'
import { message } from './i18n'
import type {
  Appointment,
  Call,
  HistoryAnswer,
  Note,
  NoteFields,
  NoteFieldKey,
  Patient,
  PreRegSubmission,
  ProtocolStep,
  State,
  TranscriptLine,
} from './types'
import { STANDARD_HISTORY_QUESTIONS } from './fixtures'
import { fmtDate } from './time'

export const AI_DELAY_MS = 1200

const history = (yes: Record<number, string>): HistoryAnswer[] =>
  STANDARD_HISTORY_QUESTIONS.map((question, i) => ({ question, answer: i in yes, ...(yes[i] ? { detail: yes[i] } : {}) }))

/** What the patient types into the WhatsApp pre-registration form. */
export const simulatePreRegSubmission = (p: Patient, at: string): PreRegSubmission => ({
  submittedAt: at,
  dob: '1978-03-09',
  sex: p.sex,
  area: p.area || 'Example Nagar East',
  occupation: 'Tiffin service owner',
  referralSource: 'Neighbour (existing patient)',
  medicalHistory: history({ 0: 'High BP, takes Telma 40 every morning', 1: 'Sugar is borderline, no medicine yet' }),
  alerts: [
    { kind: 'cardiac', label: 'Hypertension (telmisartan 40 mg)' },
    { kind: 'diabetes', label: 'Borderline sugar, not on medicine' },
  ],
  whatsappOptIn: true,
  dpdpConsent: true,
})

const emptyFields = (): NoteFields => ({
  chiefComplaint: '', historyUpdate: '', extraOral: '', intraOral: '', findings: [], diagnosis: '',
  procedures: [], prescriptions: [], consent: '', postOp: '', nextVisit: '',
})

interface Draft {
  transcript: string
  fields: NoteFields
  sourceSpans: Partial<Record<NoteFieldKey, string>>
}

/** Doctor dictates after the procedure; AI drafts a structured note. */
export const simulateAudioDraft = (p: Patient, appt?: Appointment): Draft => {
  const tooth = appt?.tooth ?? '36'
  const proc = appt ? appt.procedureId : 'consult'
  const first = p.name.split(' ')[0]
  if (proc === 'extraction' || proc === 'surgical-extraction') {
    const transcript = `${first}, ${p.age}, came with pain lower left back tooth for one week, worse at night. BP tablets, telmisartan, took it this morning, BP today 138 by 86. Tooth ${tooth} grossly decayed, root stumps, not restorable. Tender on percussion. IOPA no periapical pathology of concern. Extraction under LA, lignocaine with adrenaline one point eight ml, IANB left. Extracted atraumatically, socket irrigated, gauze pack. Paracetamol 650 three times a day for 3 days. Post-op instructions explained in Marathi. Review in one week, discuss implant or bridge for ${tooth}.`
    return {
      transcript,
      fields: {
        ...emptyFields(),
        chiefComplaint: '"Pain in lower left back tooth for one week, worse at night."',
        historyUpdate: 'Hypertension on telmisartan, taken today. BP 138/86.',
        extraOral: 'No swelling, no lymphadenopathy.',
        intraOral: `${tooth} grossly decayed, root stumps.`,
        findings: [{ tooth, finding: 'Root stumps, non-restorable, tender on percussion' }],
        diagnosis: `Non-restorable ${tooth} with symptomatic apical periodontitis.`,
        procedures: [{ tooth, procedure: 'Extraction, socket irrigated, gauze pack', anaesthetic: 'Lignocaine 2% with adrenaline 1:80,000, 1.8 ml, left IANB' }],
        prescriptions: [{ drug: 'Paracetamol', dose: '650 mg', frequency: 'Three times a day', days: 3 }],
        consent: '',
        postOp: 'Post-op instructions explained in Marathi.',
        nextVisit: `Review in 1 week. Discuss implant or bridge for ${tooth}.`,
      },
      sourceSpans: {
        chiefComplaint: 'pain lower left back tooth for one week, worse at night',
        historyUpdate: 'BP tablets, telmisartan, took it this morning, BP today 138 by 86',
        intraOral: `Tooth ${tooth} grossly decayed, root stumps`,
        findings: 'not restorable. Tender on percussion',
        procedures: 'lignocaine with adrenaline one point eight ml, IANB left. Extracted atraumatically',
        prescriptions: 'Paracetamol 650 three times a day for 3 days',
        postOp: 'Post-op instructions explained in Marathi',
        nextVisit: `Review in one week, discuss implant or bridge for ${tooth}`,
      },
    }
  }
  if (proc === 'filling') {
    const transcript = `${first}, sensitivity to cold on ${tooth} for a month. Occlusal caries ${tooth}, no pain on percussion. Composite restoration under rubber dam, no anaesthetic needed, shade A2. Bite checked. Recall routine.`
    return {
      transcript,
      fields: {
        ...emptyFields(),
        chiefComplaint: `"Cold water hurts on ${tooth} for a month."`,
        intraOral: `Occlusal caries ${tooth}.`,
        findings: [{ tooth, surface: 'O', finding: 'Occlusal caries, not tender' }],
        diagnosis: `Reversible pulpitis ${tooth}.`,
        procedures: [{ tooth, procedure: 'Composite restoration, rubber dam, bite checked', material: 'Composite shade A2', anaesthetic: 'None' }],
        nextVisit: 'Routine recall.',
      },
      sourceSpans: {
        chiefComplaint: `sensitivity to cold on ${tooth} for a month`,
        findings: `Occlusal caries ${tooth}, no pain on percussion`,
        procedures: 'Composite restoration under rubber dam, no anaesthetic needed, shade A2',
      },
    }
  }
  const procName = procedureById(proc).name
  const transcript = `${first} seen for ${procName.toLowerCase()}. No change in medical history. Oral hygiene fair. Generalised mild gingivitis. Advised soft brush and flossing. Next visit as per plan.`
  return {
    transcript,
    fields: {
      ...emptyFields(),
      chiefComplaint: `"Came for ${procName.toLowerCase()}."`,
      historyUpdate: 'No change.',
      intraOral: 'Oral hygiene fair. Generalised mild gingivitis.',
      diagnosis: 'Plaque-induced gingivitis.',
      procedures: [{ tooth: 'Full mouth', procedure: procName }],
      postOp: 'Soft brush and daily flossing.',
      nextVisit: 'As per treatment plan.',
    },
    sourceSpans: {
      historyUpdate: 'No change in medical history',
      intraOral: 'Oral hygiene fair. Generalised mild gingivitis',
      postOp: 'Advised soft brush and flossing',
    },
  }
}

/** A handwritten case paper photographed and read by OCR. Uncertain text is marked "(?)". */
export const simulateScanDraft = (p: Patient): Draft => ({
  transcript: `[Scanned handwritten note]\nPt: ${p.name}\nC/O: pain LR (?) 2 wks\nO/E: caries 46 deep, TTP+\nAdv: RCT 46 + crown\nRx: Amox 500 tds x5d, PCM 650 sos\nNext: RCT start`,
  fields: {
    ...emptyFields(),
    chiefComplaint: '"Pain lower right for 2 weeks" (side unclear in scan)',
    intraOral: 'Deep caries 46, tender on percussion.',
    findings: [{ tooth: '46', finding: 'Deep caries, TTP' }],
    diagnosis: 'Symptomatic irreversible pulpitis 46 (inferred, confirm).',
    prescriptions: [
      { drug: 'Amoxicillin', dose: '500 mg', frequency: 'Three times a day', days: 5 },
      { drug: 'Paracetamol', dose: '650 mg', frequency: 'When needed', days: 3 },
    ],
    nextVisit: 'Start RCT 46. Crown after.',
  },
  sourceSpans: {
    chiefComplaint: 'C/O: pain LR (?) 2 wks',
    intraOral: 'O/E: caries 46 deep, TTP+',
    prescriptions: 'Rx: Amox 500 tds x5d, PCM 650 sos',
    nextVisit: 'Adv: RCT 46 + crown / Next: RCT start',
  },
})

export type CallScenario = 'better' | 'worse' | 'no-answer'

/** Default scenario: deterministic per patient so the demo is repeatable. */
export const defaultScenario = (patientId: string): CallScenario => {
  const n = patientId.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  return n % 5 === 0 ? 'no-answer' : n % 3 === 0 ? 'worse' : 'better'
}

/** Runs an AI call and returns the fields to merge into the Call. */
export const simulateCall = (
  call: Call,
  p: Patient,
  step: ProtocolStep | undefined,
  scenario: CallScenario,
): Pick<Call, 'attempt' | 'disposition' | 'consentRecorded' | 'painScore' | 'painTrend' | 'symptoms' | 'medsAdherent' | 'flag' | 'transcript' | 'summary'> => {
  const first = p.name.split(' ')[0]
  const opener = message('callOpener', p.lang, { clinic: CLINIC.name, name: first })
  if (scenario === 'no-answer') {
    return {
      attempt: call.attempt + 1, disposition: 'no-answer', consentRecorded: false, symptoms: [], flag: 'none', transcript: [],
      summary: `No answer (attempt ${call.attempt + 1}). Retry scheduled, WhatsApp fallback queued.`,
    }
  }
  if (call.campaign === 'recall') {
    const t: TranscriptLine[] = [
      { speaker: 'ai', text: opener },
      { speaker: 'patient', text: 'Yes, tell me.' },
      { speaker: 'ai', text: `It is time for your check-up. Would you like a morning or evening slot next week?` },
      { speaker: 'patient', text: 'Evening, after 6.' },
      { speaker: 'ai', text: 'I have Tuesday at 6:30 pm with Dr Mehta. Shall I book it?' },
      { speaker: 'patient', text: 'Yes, book it.' },
    ]
    return { attempt: call.attempt + 1, disposition: 'reached', consentRecorded: true, symptoms: [], flag: 'none', transcript: t, summary: 'Agreed to Tuesday 6:30 pm. Front desk to confirm booking.' }
  }
  const worse = scenario === 'worse'
  const purpose = step?.purpose ?? 'check-in'
  const t: TranscriptLine[] = [
    { speaker: 'ai', text: opener },
    { speaker: 'patient', text: worse ? 'Yes. It is paining more since last night.' : 'Yes, I am fine, go ahead.' },
    { speaker: 'ai', text: 'From 0 to 10, how much pain do you have right now?' },
    { speaker: 'patient', text: worse ? 'Around 7. Yesterday it was 4.' : 'About 2.' },
    { speaker: 'ai', text: 'Any swelling, or bleeding that does not stop when you press with gauze?' },
    { speaker: 'patient', text: worse ? 'Cheek is a little more swollen. No bleeding.' : 'No.' },
    { speaker: 'ai', text: 'Any fever?' },
    { speaker: 'patient', text: worse ? 'I felt warm in the night, did not check.' : 'No fever.' },
    { speaker: 'ai', text: 'Are you taking the medicines as prescribed?' },
    { speaker: 'patient', text: 'Yes.' },
    worse
      ? { speaker: 'ai', text: 'Thank you. Because the pain is increasing, I am flagging this for the doctor now. Someone from the clinic will call you within the hour. If you have trouble swallowing or breathing, go to the nearest hospital.' }
      : { speaker: 'ai', text: 'That is good to hear. Recovery is on track. If anything changes, reply on WhatsApp or call the clinic.' },
  ]
  return {
    attempt: call.attempt + 1,
    disposition: 'reached',
    consentRecorded: true,
    painScore: worse ? 7 : 2,
    painTrend: worse ? 'worse' : 'better',
    symptoms: worse ? ['Pain increasing', 'Swelling increasing', 'Possible fever'] : [],
    medsAdherent: true,
    flag: worse ? 'same-day' : 'none',
    transcript: t,
    summary: worse
      ? `${purpose}: pain up from 4 to 7, swelling increasing, felt feverish. Flagged same-day.`
      : `${purpose}: pain 2/10 and improving, no red flags.`,
  }
}

const clip = (t: string) => t.trim().replace(/[.\s]+$/, '')

export interface BriefLine {
  text: string
  noteId?: string
  kind: 'alert' | 'history' | 'plan' | 'call' | 'money' | 'personal'
}

/**
 * "Since last visit" brief for a returning patient. Max 5 lines, each pointing to its source.
 * Deterministic stand-in for an LLM summary over signed notes, calls, plans and side notes.
 */
export const simulateBrief = (s: State, patientId: string): BriefLine[] => {
  const p = s.patients.find(x => x.id === patientId)
  if (!p) return []
  const lines: BriefLine[] = []
  const signed = s.notes.filter(n => n.patientId === patientId && n.status === 'signed').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const anticoag = p.alerts.find(a => a.kind === 'anticoagulant')
  if (anticoag) {
    const src = signed.find(n => /INR|warfarin|clopidogrel/i.test(n.fields.historyUpdate))
    lines.push({ kind: 'alert', text: `${anticoag.label}${src ? ` Last recorded: "${src.fields.historyUpdate}"` : ''}`, noteId: src?.id })
  }
  const last: Note | undefined = signed[0]
  if (last) {
    lines.push({ kind: 'history', text: `Last visit ${fmtDate(last.createdAt.slice(0, 10))}: ${clip(last.fields.diagnosis || last.fields.chiefComplaint)}. Plan was: ${clip(last.fields.nextVisit || 'not recorded')}.`, noteId: last.id })
    const add = last.addenda[last.addenda.length - 1]
    if (add) lines.push({ kind: 'history', text: `Added later: ${add.text}`, noteId: last.id })
  }
  const plan = s.plans.find(pl => pl.patientId === patientId && pl.status !== 'completed')
  if (plan) {
    const left = plan.items.filter(i => !i.done)
    lines.push({ kind: 'plan', text: `Open plan (${plan.status}): ${left.map(i => `${procedureById(i.procedureId).name}${i.tooth ? ` ${i.tooth}` : ''}`).join(', ')}.` })
  }
  const flagged = s.calls.find(c => c.patientId === patientId && c.flag !== 'none')
  if (flagged) lines.push({ kind: 'call', text: `AI call ${fmtDate(flagged.scheduledAt.slice(0, 10))}: ${flagged.summary ?? flagged.flag}` })
  const sn = s.sideNotes.filter(n => n.patientId === patientId && (!n.expiresOn || n.expiresOn >= s.today)).pop()
  if (sn && lines.length < 5) lines.push({ kind: 'personal', text: `Side note: ${sn.text}` })
  return lines.slice(0, 5)
}
