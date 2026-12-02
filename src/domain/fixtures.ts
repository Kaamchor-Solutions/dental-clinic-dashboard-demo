// Synthetic demo data. Every person, phone number and record here is invented.
import { DEFAULT_CAMPAIGNS, PROTOCOLS, STAFF, procedureById } from './catalog'
import type {
  Appointment,
  Call,
  FollowUp,
  HistoryAnswer,
  Invoice,
  Note,
  NoteFields,
  Patient,
  PaymentLink,
  ProcedureId,
  ReservedBlock,
  SideNote,
  State,
  TrainingProgress,
  TreatmentPlan,
  WaitlistEntry,
} from './types'
import { addDays, addHours, toDateTime } from './time'

export const DEMO_TODAY = '2026-10-26' // Monday
export const DEMO_NOW = 11 * 60 + 40 // 11:40 am

export const STANDARD_HISTORY_QUESTIONS = [
  'Heart disease or high blood pressure?',
  'Diabetes?',
  'Taking blood thinners (warfarin, aspirin, clopidogrel)?',
  'Allergic to any medicine (penicillin, sulfa, local anaesthetic)?',
  'Asthma or breathing problems?',
  'Pregnant or breastfeeding?',
  'Bleeding problems after cuts or past extractions?',
  'Thyroid disorder?',
  'Epilepsy or fits?',
  'Hepatitis, HIV or TB?',
  'Taking bisphosphonates (bone medicine)?',
  'Smoke or chew tobacco / gutkha / paan?',
]

const history = (yes: Record<number, string>): HistoryAnswer[] =>
  STANDARD_HISTORY_QUESTIONS.map((question, i) => ({
    question,
    answer: i in yes,
    ...(i in yes && yes[i] ? { detail: yes[i] } : {}),
  }))

type P = Omit<Patient, 'status' | 'whatsappOptInAt' | 'dpdpConsentAt' | 'medicalHistory' | 'alerts' | 'historyConfirmedOn'> &
  Partial<Pick<Patient, 'status' | 'medicalHistory' | 'alerts' | 'historyConfirmedOn'>>

const patient = (p: P): Patient => ({
  status: 'active',
  whatsappOptInAt: `${p.registeredOn}T10:00`,
  dpdpConsentAt: `${p.registeredOn}T10:00`,
  medicalHistory: history({}),
  alerts: [],
  historyConfirmedOn: null,
  ...p,
})

export const PATIENTS: Patient[] = [
  patient({
    id: 'p01', name: 'Kavita Deshpande', sex: 'F', age: 62, phone: '+91 00000 00001', lang: 'mr', area: 'Park Colony',
    occupation: 'Retired teacher', referralSource: 'Existing patient (husband)', registeredOn: '2019-02-11', riskTier: 'high', recallMonths: 3,
    abha: '91-4417-2290-8812',
    medicalHistory: history({ 0: 'Hypertension, on amlodipine 5 mg', 2: 'Warfarin 3 mg daily (atrial fibrillation). INR checked monthly.', 3: 'Penicillin: rash in 2011', 7: 'Hypothyroid, thyroxine 50 mcg' }),
    alerts: [
      { kind: 'anticoagulant', label: 'Warfarin (AF). Check INR before extraction or surgery.' },
      { kind: 'allergy', label: 'Penicillin: rash' },
      { kind: 'cardiac', label: 'Hypertension' },
    ],
    historyConfirmedOn: '2026-07-20',
  }),
  patient({
    id: 'p02', name: 'Rajesh Iyer', sex: 'M', age: 47, phone: '+91 00000 00002', lang: 'en', area: 'Circle Road',
    occupation: 'Chartered accountant', referralSource: 'Google search', registeredOn: '2024-05-03', riskTier: 'medium', recallMonths: 6,
    medicalHistory: history({ 1: 'Type 2, on metformin. HbA1c 7.4 (Sept 2026)', 11: 'Ex-smoker, quit 2020' }),
    alerts: [{ kind: 'diabetes', label: 'Type 2 diabetes (metformin)' }],
    historyConfirmedOn: '2026-10-12',
  }),
  patient({
    id: 'p03', name: 'Fatima Qureshi', sex: 'F', age: 29, phone: '+91 00000 00003', lang: 'hi', area: 'Causeway Colony',
    occupation: 'Pharmacist', referralSource: 'Instagram', registeredOn: '2025-09-14', riskTier: 'low', recallMonths: 12,
    medicalHistory: history({ 5: '22 weeks pregnant (due Feb 2027)' }),
    alerts: [{ kind: 'pregnancy', label: 'Pregnant, 22 weeks. Avoid X-rays unless essential.' }],
    historyConfirmedOn: '2026-10-19',
  }),
  patient({
    id: 'p04', name: 'Suresh Patil', sex: 'M', age: 55, phone: '+91 00000 00004', lang: 'mr', area: 'Temple Road',
    occupation: 'Shop owner', referralSource: 'Walk-in', registeredOn: '2023-01-20', riskTier: 'high', recallMonths: 3,
    medicalHistory: history({ 11: 'Chews tobacco 10 years, trying to quit', 1: 'Pre-diabetic' }),
    alerts: [{ kind: 'other', label: 'Tobacco chewer. Screen soft tissue each visit.' }],
    historyConfirmedOn: '2026-09-02',
  }),
  patient({
    id: 'p05', name: 'Ananya Rao', sex: 'F', age: 16, phone: '+91 00000 00005', lang: 'en', area: 'Example Nagar East',
    occupation: 'Student (Std XI)', referralSource: 'School camp', registeredOn: '2025-04-08', riskTier: 'medium', recallMonths: 6,
    historyConfirmedOn: '2026-09-28',
  }),
  patient({
    id: 'p06', name: 'Mohammed Ansari', sex: 'M', age: 38, phone: '+91 00000 00006', lang: 'hi', area: 'Tannery Lane',
    occupation: 'Auto-rickshaw owner', referralSource: 'Existing patient (brother)', registeredOn: '2026-10-19', riskTier: 'medium', recallMonths: 6,
    historyConfirmedOn: '2026-10-19',
  }),
  patient({
    id: 'p07', name: 'Neha Kulkarni', sex: 'F', age: 34, phone: '+91 00000 00007', lang: 'mr', area: 'Example Nagar West',
    occupation: 'Software engineer', referralSource: 'Practo', registeredOn: '2026-03-02', riskTier: 'low', recallMonths: 12,
    historyConfirmedOn: '2026-10-22',
  }),
  patient({
    id: 'p08', name: 'Harish Shah', sex: 'M', age: 71, phone: '+91 00000 00008', lang: 'hi', area: 'Garden Colony',
    occupation: 'Retired', referralSource: 'Existing patient', registeredOn: '2016-08-30', riskTier: 'high', recallMonths: 3,
    medicalHistory: history({ 0: 'Two stents 2021', 2: 'Clopidogrel + aspirin', 10: 'Alendronate weekly (osteoporosis), since 2022' }),
    alerts: [
      { kind: 'anticoagulant', label: 'Dual antiplatelet (clopidogrel + aspirin)' },
      { kind: 'cardiac', label: 'Cardiac stents 2021' },
      { kind: 'other', label: 'Bisphosphonate (alendronate). Risk with extractions.' },
    ],
    historyConfirmedOn: '2026-08-14',
  }),
  patient({
    id: 'p09', name: 'Pooja Nair', sex: 'F', age: 41, phone: '+91 00000 00009', lang: 'en', area: 'Salt Pan Road',
    occupation: 'Bank manager', referralSource: 'Google search', registeredOn: '2025-12-10', riskTier: 'low', recallMonths: 12,
    historyConfirmedOn: '2026-10-21',
  }),
  patient({
    id: 'p10', name: 'Vikram Joshi', sex: 'M', age: 26, phone: '+91 00000 00010', lang: 'en', area: 'Mill Road',
    occupation: 'Gym trainer', referralSource: 'Instagram', registeredOn: '2026-10-20', riskTier: 'low', recallMonths: 12,
    historyConfirmedOn: '2026-10-21',
  }),
  patient({
    id: 'p11', name: 'Lata Bhosale', sex: 'F', age: 68, phone: '+91 00000 00011', lang: 'mr', area: 'Fishermen Colony',
    occupation: 'Homemaker', referralSource: 'Existing patient (daughter)', registeredOn: '2022-06-17', riskTier: 'medium', recallMonths: 6,
    medicalHistory: history({ 1: 'Type 2, insulin', 4: 'Mild asthma, inhaler' }),
    alerts: [{ kind: 'diabetes', label: 'Diabetes on insulin. Book mornings, check she has eaten.' }],
    historyConfirmedOn: '2026-10-23',
  }),
  patient({
    id: 'p12', name: 'Arjun Menon', sex: 'M', age: 33, phone: '+91 00000 00012', lang: 'en', area: 'Fort Hill',
    occupation: 'Film editor', referralSource: 'Friend', registeredOn: '2026-01-09', riskTier: 'medium', recallMonths: 6,
    medicalHistory: history({ 3: 'Ibuprofen: stomach upset (intolerance, not allergy)' }),
    historyConfirmedOn: '2026-10-21',
  }),
  patient({
    id: 'p13', name: 'Sneha Gupta', sex: 'F', age: 30, phone: '+91 00000 00013', lang: 'hi', area: 'Lower Mill Road',
    occupation: 'Marketing manager', referralSource: 'Instagram', registeredOn: '2026-07-03', riskTier: 'low', recallMonths: 12,
    historyConfirmedOn: '2026-10-24',
  }),
  patient({
    id: 'p14', name: 'Dinesh Kamble', sex: 'M', age: 50, phone: '+91 00000 00014', lang: 'mr', area: 'Old Village Road',
    occupation: 'BEST bus conductor', referralSource: 'Walk-in', registeredOn: '2024-11-25', riskTier: 'high', recallMonths: 3,
    medicalHistory: history({ 11: 'Smokes 10 bidis a day' }),
    alerts: [{ kind: 'other', label: 'Smoker. Periodontitis stage III.' }],
    historyConfirmedOn: '2026-09-07',
  }),
  patient({
    id: 'p15', name: 'Ritu Malhotra', sex: 'F', age: 44, phone: '+91 00000 00015', lang: 'hi', area: 'Station Road',
    occupation: 'Boutique owner', referralSource: 'Google search', registeredOn: '2026-05-19', riskTier: 'low', recallMonths: 12,
    historyConfirmedOn: '2026-10-20',
  }),
  patient({
    id: 'p16', name: 'Yusuf Khan', sex: 'M', age: 59, phone: '+91 00000 00016', lang: 'hi', area: 'Causeway Colony',
    occupation: 'Tailor', referralSource: 'Existing patient', registeredOn: '2021-03-08', riskTier: 'medium', recallMonths: 6,
    medicalHistory: history({ 0: 'Hypertension, telmisartan' }),
    alerts: [{ kind: 'cardiac', label: 'Hypertension. Check BP before anaesthetic.' }],
    historyConfirmedOn: null,
  }),
  patient({
    id: 'p17', name: 'Aarti Sawant', sex: 'F', age: 37, phone: '+91 00000 00017', lang: 'mr', area: 'Mill Lane',
    occupation: 'School teacher', referralSource: 'Practo', registeredOn: '2026-10-24', riskTier: 'low', recallMonths: 12,
    status: 'submitted', historyConfirmedOn: null,
    medicalHistory: [],
    pendingSubmission: {
      submittedAt: '2026-10-25T20:14', dob: '1989-04-12', sex: 'F', area: 'Mill Lane', occupation: 'School teacher', referralSource: 'Practo',
      medicalHistory: history({ 3: 'Sulfa drugs: hives', 7: 'Hypothyroid, thyroxine 25 mcg' }),
      alerts: [{ kind: 'allergy', label: 'Sulfa drugs: hives' }],
      whatsappOptIn: true, dpdpConsent: true,
    },
  }),
  patient({
    id: 'p18', name: 'Gaurav Thakur', sex: 'M', age: 28, phone: '+91 00000 00018', lang: 'hi', area: 'Junction Nagar',
    occupation: 'Delivery rider', referralSource: 'Walk-in (pain)', registeredOn: '2026-10-26', riskTier: 'medium', recallMonths: 6,
    status: 'prereg', historyConfirmedOn: null, medicalHistory: [],
  }),
]
// p18 has not opted in yet
PATIENTS[17].whatsappOptInAt = null
PATIENTS[17].dpdpConsentAt = null
PATIENTS[16].whatsappOptInAt = '2026-10-25T20:14'
PATIENTS[16].dpdpConsentAt = '2026-10-25T20:14'

export const SIDE_NOTES: SideNote[] = [
  { id: 'sn1', patientId: 'p01', text: 'Very anxious about needles. Use topical gel first and explain each step. Prefers Marathi.', author: 'Dr Mehta', createdOn: '2023-04-02', scope: 'patient' },
  { id: 'sn2', patientId: 'p01', text: 'Comes with her daughter Swati on Saturdays. Swati handles payments.', author: 'Rohit (front desk)', createdOn: '2025-11-15', scope: 'family' },
  { id: 'sn3', patientId: 'p01', text: 'Daughter\'s wedding 14 Dec. Wants front crown finished before that.', author: 'Priya (front desk)', createdOn: '2026-10-12', expiresOn: '2026-12-15', scope: 'patient' },
  { id: 'sn4', patientId: 'p08', text: 'Hard of hearing in left ear. Speak on his right side.', author: 'Meena (assistant)', createdOn: '2024-02-10', scope: 'patient' },
  { id: 'sn5', patientId: 'p02', text: 'Only available after 6 pm on weekdays. Prefers email receipts for his CA records.', author: 'Rohit (front desk)', createdOn: '2024-05-03', scope: 'patient' },
  { id: 'sn6', patientId: 'p11', text: 'Must eat before appointment (insulin). Keep glucose biscuits ready.', author: 'Dr Shaikh', createdOn: '2023-09-12', scope: 'patient' },
  { id: 'sn7', patientId: 'p06', text: 'Pays cash. Brother Salim (p-old) is also our patient.', author: 'Priya (front desk)', createdOn: '2026-10-19', scope: 'family' },
  { id: 'sn8', patientId: 'p05', text: 'Minor. Mother (Mrs Rao) must sign consent for any treatment.', author: 'Dr Mehta', createdOn: '2025-04-08', scope: 'patient' },
]

const reminders = (date: string, start: number, bookedOn: string, status: 'confirmed' | 'sent' | 'no-reply' | 'scheduled' = 'confirmed') => {
  const at = toDateTime(date, start)
  return [
    { kind: 'booking' as const, channel: 'whatsapp' as const, at: `${bookedOn}T12:00`, status: 'sent' as const },
    { kind: '48h' as const, channel: 'whatsapp' as const, at: addHours(at, -48), status: status === 'scheduled' ? ('scheduled' as const) : ('sent' as const) },
    { kind: '24h' as const, channel: 'whatsapp' as const, at: addHours(at, -24), status },
  ]
}

let apptN = 0
const appt = (
  patientId: string, date: string, hhmm: string, chair: 1 | 2, dentistId: string, procedureId: ProcedureId,
  extra: Partial<Appointment> = {},
): Appointment => {
  const [h, m] = hhmm.split(':').map(Number)
  const start = h * 60 + m
  const status = extra.status ?? 'booked'
  return {
    id: `a${String(++apptN).padStart(3, '0')}`,
    patientId, date, start, chair, dentistId, procedureId,
    minutes: procedureById(procedureId).minutes,
    status,
    reminders: reminders(date, start, addDays(date, -7), date <= addDays(DEMO_TODAY, 1) ? 'confirmed' : 'scheduled'),
    ...extra,
  }
}

const T = DEMO_TODAY
const D = (n: number) => addDays(T, n)
const M = 'd-mehta'
const S = 'd-shaikh'

export const APPOINTMENTS: Appointment[] = [
  // ---- past visits (history) ----
  appt('p01', '2026-07-20', '11:00', 1, M, 'scaling', { status: 'done' }),
  appt('p01', '2026-10-12', '11:00', 1, M, 'consult', { status: 'done' }),
  appt('p02', '2026-10-12', '18:30', 2, S, 'rct', { status: 'done', tooth: '46' }),
  appt('p12', '2026-10-21', '17:00', 1, M, 'surgical-extraction', { status: 'done', tooth: '48' }),
  appt('p10', '2026-10-21', '19:00', 2, S, 'filling', { status: 'done', tooth: '16' }),
  appt('p09', '2026-10-21', '11:00', 2, S, 'crown', { status: 'done', tooth: '26' }),
  appt('p07', '2026-10-22', '18:00', 1, M, 'whitening', { status: 'done' }),
  appt('p11', '2026-10-23', '10:30', 1, M, 'denture', { status: 'done' }),
  appt('p13', '2026-10-24', '11:30', 2, S, 'extraction', { status: 'done', tooth: '18' }),
  appt('p06', '2026-10-19', '19:00', 1, M, 'consult', { status: 'done', isNewPatient: true }),
  appt('p15', '2026-10-20', '12:00', 2, S, 'srp', { status: 'done' }),
  // ---- today ----
  appt('p11', T, '10:00', 1, M, 'consult', { status: 'done', note: 'Denture sore spot review' }),
  appt('p04', T, '10:00', 2, S, 'scaling', { status: 'done' }),
  appt('p08', T, '10:40', 2, S, 'rct', { status: 'in-chair', tooth: '36' }),
  appt('p01', T, '10:30', 1, M, 'crown', { status: 'arrived', tooth: '11' }),
  appt('p16', T, '11:30', 1, M, 'filling', { status: 'arrived', tooth: '24' }),
  appt('p05', T, '12:10', 2, S, 'ortho-adjust'),
  appt('p03', T, '12:30', 1, M, 'consult', { note: 'Gum bleeding in pregnancy' }),
  appt('p02', T, '17:00', 2, S, 'crown', { tooth: '46' }),
  appt('p14', T, '17:10', 1, M, 'srp'),
  appt('p09', T, '18:20', 1, M, 'consult', { note: 'Crown bite check' }),
  appt('p17', T, '19:00', 2, S, 'consult', { isNewPatient: true, note: 'New patient, form submitted, needs review' }),
  appt('p06', T, '19:30', 1, M, 'extraction', { tooth: '47' }),
  // ---- rest of the week ----
  appt('p12', D(1), '17:00', 1, M, 'consult', { note: 'Post-op review 48' }),
  appt('p15', D(1), '11:00', 2, S, 'scaling'),
  appt('p07', D(1), '18:30', 1, M, 'consult'),
  appt('p13', D(2), '12:00', 1, M, 'consult', { note: 'Socket review 18' }),
  appt('p10', D(2), '19:00', 2, S, 'filling', { tooth: '26' }),
  appt('p04', D(2), '10:30', 1, M, 'filling', { tooth: '37' }),
  appt('p08', D(3), '11:00', 2, S, 'rct', { tooth: '36', note: 'RCT visit 2: obturation' }),
  appt('p01', D(3), '18:00', 1, M, 'crown', { tooth: '21' }),
  appt('p16', D(4), '17:30', 1, M, 'scaling'),
  appt('p14', D(4), '18:00', 2, S, 'srp'),
  appt('p02', D(5), '10:30', 2, S, 'consult'),
  appt('p11', D(5), '10:00', 1, M, 'denture'),
  appt('p09', D(5), '12:00', 1, M, 'whitening'),
]

export const BLOCKS: ReservedBlock[] = [0, 1, 2, 3, 4, 5].flatMap(i => [
  { id: `bn${i}`, date: D(i), chair: 2 as const, start: 18 * 60, minutes: 40, kind: 'new-patient' as const },
  { id: `be${i}`, date: D(i), chair: 1 as const, start: 13 * 60 + 20, minutes: 40, kind: 'emergency' as const },
])

export const WAITLIST: WaitlistEntry[] = [
  { id: 'w1', patientId: 'p15', procedureId: 'whitening', preferred: 'Saturday mornings, any dentist', addedOn: '2026-10-20', removeAfter: '2026-11-30' },
  { id: 'w2', patientId: 'p07', procedureId: 'scaling', preferred: 'Weekday after 6 pm', addedOn: '2026-10-22', removeAfter: '2026-11-15' },
  { id: 'w3', patientId: 'p04', procedureId: 'rct', preferred: 'Earlier than Wed if possible, Dr Shaikh', addedOn: '2026-10-24', removeAfter: '2026-10-31' },
]

const fields = (f: Partial<NoteFields>): NoteFields => ({
  chiefComplaint: '', historyUpdate: '', extraOral: '', intraOral: '', findings: [], diagnosis: '',
  procedures: [], prescriptions: [], consent: '', postOp: '', nextVisit: '', ...f,
})
const ALL_FIELDS = Object.keys(fields({})) as (keyof NoteFields)[]

export const NOTES: Note[] = [
  {
    id: 'n01', patientId: 'p01', appointmentId: 'a001', source: 'scan', status: 'signed', author: 'Dr Mehta',
    createdAt: '2026-07-20T11:45', signedAt: '2026-07-20T13:10',
    transcript: '[Scanned from handwritten case paper, 20/7/26]',
    fields: fields({
      chiefComplaint: '"Gums bleed when I brush."', historyUpdate: 'No change. Warfarin, INR 2.4 last week.',
      extraOral: 'NAD', intraOral: 'Generalised marginal gingivitis, calculus lower anteriors.',
      findings: [{ tooth: '11', finding: 'Old composite, discoloured, fractured mesial edge' }, { tooth: '21', finding: 'Old composite, discoloured' }],
      diagnosis: 'Plaque-induced gingivitis. Failing restorations 11, 21.', procedures: [{ tooth: 'Full mouth', procedure: 'Scaling and polishing', material: 'Ultrasonic' }],
      consent: 'Verbal consent for scaling.', postOp: 'Soft brush, warm saline rinse.', nextVisit: 'Crowns 11, 21 discussed. Patient to think about it.',
    }),
    sourceSpans: {}, confirmedFields: ALL_FIELDS, addenda: [],
  },
  {
    id: 'n02', patientId: 'p01', appointmentId: 'a002', source: 'audio', status: 'signed', author: 'Dr Mehta',
    createdAt: '2026-10-12T11:30', signedAt: '2026-10-12T11:52',
    transcript: 'Mrs Deshpande is back, wants the front teeth done before her daughter\'s wedding in December. 11 and 21 both have old composites, 11 is fractured. Plan zirconia crowns on 11 and 21. Prep 11 first. She is on warfarin, INR was 2.6 on 8th October, fine for crown prep, no surgery planned. Penicillin allergy noted. Consent taken for crowns, estimate given 18 thousand.',
    fields: fields({
      chiefComplaint: '"I want my front teeth to look nice for my daughter\'s wedding."',
      historyUpdate: 'Warfarin, INR 2.6 on 8 Oct. Penicillin allergy. No other change.',
      extraOral: 'NAD', intraOral: 'Gingiva healthy after last scaling.',
      findings: [{ tooth: '11', surface: 'M', finding: 'Fractured composite' }, { tooth: '21', finding: 'Discoloured composite' }],
      diagnosis: 'Failing anterior restorations 11, 21.',
      procedures: [], prescriptions: [],
      consent: 'Written consent for zirconia crowns 11, 21. Estimate ₹18,000.',
      postOp: 'N/A', nextVisit: 'Crown prep 11, then 21.',
    }),
    sourceSpans: {
      chiefComplaint: 'wants the front teeth done before her daughter\'s wedding in December',
      historyUpdate: 'She is on warfarin, INR was 2.6 on 8th October',
      findings: '11 and 21 both have old composites, 11 is fractured',
      consent: 'Consent taken for crowns, estimate given 18 thousand',
    },
    confirmedFields: ALL_FIELDS, addenda: [{ at: '2026-10-13T09:20', author: 'Dr Mehta', text: 'Shade A2 selected with patient. Lab: Mahim Dental Lab.' }],
  },
  {
    id: 'n03', patientId: 'p12', appointmentId: 'a004', source: 'audio', status: 'signed', author: 'Dr Mehta',
    createdAt: '2026-10-21T18:10', signedAt: '2026-10-21T18:40',
    transcript: 'Arjun, 33, lower right wisdom tooth 48, mesioangular partially erupted, recurrent pericoronitis twice this year. Surgical removal under LA, 2 cartridges lignocaine with adrenaline, IANB right side. Bone removal distal, tooth sectioned, 3 silk sutures. Paracetamol 650 thrice a day 3 days, no ibuprofen he gets acidity. Amoxicillin 500 thrice a day 5 days. Review in 7 days for suture removal.',
    fields: fields({
      chiefComplaint: '"Lower right back tooth keeps swelling."', historyUpdate: 'Ibuprofen intolerance (acidity). No allergies.',
      extraOral: 'No swelling today.', intraOral: '48 partially erupted, mesioangular.',
      findings: [{ tooth: '48', finding: 'Partially erupted, mesioangular, recurrent pericoronitis' }],
      diagnosis: 'Impacted 48 with recurrent pericoronitis.',
      procedures: [{ tooth: '48', procedure: 'Surgical extraction, bone removal and sectioning, 3 silk sutures', anaesthetic: 'Lignocaine 2% with adrenaline 1:80,000, 2 cartridges, right IANB' }],
      prescriptions: [{ drug: 'Paracetamol', dose: '650 mg', frequency: 'Three times a day', days: 3 }, { drug: 'Amoxicillin', dose: '500 mg', frequency: 'Three times a day', days: 5 }],
      consent: 'Written consent, risks explained incl. nerve numbness.', postOp: 'Written and verbal instructions given. Cold packs 24h.', nextVisit: 'Suture removal in 7 days.',
    }),
    sourceSpans: {}, confirmedFields: ALL_FIELDS, addenda: [],
  },
  {
    id: 'n04', patientId: 'p08', appointmentId: 'a014', source: 'audio', status: 'draft', author: 'Dr Shaikh',
    createdAt: `${T}T11:25`,
    transcript: 'Mr Shah, 36 root canal first visit. Pain on chewing for 2 weeks. Deep distal caries 36, tender on percussion. IOPA shows periapical widening. Access opened, 3 canals, working length taken, cleaned to 25. Calcium hydroxide dressing, Cavit temporary. Next visit Thursday for obturation.',
    fields: fields({
      chiefComplaint: '"Pain on chewing on the left side for 2 weeks."',
      historyUpdate: '',
      extraOral: 'NAD',
      intraOral: 'Deep distal caries 36. Tender on percussion.',
      findings: [{ tooth: '36', surface: 'D', finding: 'Deep caries, TTP, periapical widening on IOPA' }],
      diagnosis: 'Symptomatic apical periodontitis 36.',
      procedures: [{ tooth: '36', procedure: 'RCT visit 1: access, 3 canals, WL, cleaned to #25, Ca(OH)2 dressing, Cavit' }],
      prescriptions: [],
      consent: '',
      postOp: '',
      nextVisit: 'Thursday: obturation.',
    }),
    sourceSpans: {
      chiefComplaint: 'Pain on chewing for 2 weeks',
      intraOral: 'Deep distal caries 36, tender on percussion',
      findings: 'IOPA shows periapical widening',
      procedures: 'Access opened, 3 canals, working length taken, cleaned to 25. Calcium hydroxide dressing, Cavit temporary',
      nextVisit: 'Next visit Thursday for obturation',
    },
    confirmedFields: [], addenda: [],
  },
  {
    id: 'n05', patientId: 'p04', appointmentId: 'a013', source: 'scan', status: 'draft', author: 'Dr Shaikh',
    createdAt: `${T}T10:45`,
    transcript: '[Scanned handwritten note] C/O stains. Calculus ++ lower ant. Tobacco stains. White patch L buccal mucosa ~1cm?? Adv. quit tob. Scaling done. Recall 3m.',
    fields: fields({
      chiefComplaint: '"Stains on teeth."', extraOral: '', intraOral: 'Heavy calculus lower anteriors. Tobacco staining.',
      findings: [{ tooth: 'Soft tissue', finding: 'White patch left buccal mucosa, about 1 cm (text unclear in scan)' }],
      diagnosis: 'Chronic gingivitis. Tobacco-associated mucosal change to be monitored.',
      procedures: [{ tooth: 'Full mouth', procedure: 'Scaling and polishing' }],
      postOp: 'Advised to quit tobacco.', nextVisit: 'Recall 3 months.',
    }),
    sourceSpans: { findings: 'White patch L buccal mucosa ~1cm??', nextVisit: 'Recall 3m' },
    confirmedFields: [], addenda: [],
  },
]

// Follow-ups generated by past procedures (normally created by the reducer when an appointment is marked done)
export const FOLLOW_UPS: FollowUp[] = [
  { id: 'f01', patientId: 'p12', appointmentId: 'a004', protocolId: 'pr-surgical', stepId: 's1', dueAt: '2026-10-22T18:00', status: 'answered', callId: 'c01' },
  { id: 'f02', patientId: 'p12', appointmentId: 'a004', protocolId: 'pr-surgical', stepId: 's2', dueAt: '2026-10-24T18:00', status: 'flagged', callId: 'c02' },
  { id: 'f03', patientId: 'p12', appointmentId: 'a004', protocolId: 'pr-surgical', stepId: 's3', dueAt: '2026-10-28T18:00', status: 'scheduled' },
  { id: 'f04', patientId: 'p10', appointmentId: 'a005', protocolId: 'pr-filling', stepId: 's1', dueAt: '2026-10-28T19:40', status: 'scheduled' },
  { id: 'f05', patientId: 'p09', appointmentId: 'a006', protocolId: 'pr-crown', stepId: 's1', dueAt: '2026-10-28T11:40', status: 'scheduled' },
  { id: 'f06', patientId: 'p09', appointmentId: 'a006', protocolId: 'pr-crown', stepId: 's2', dueAt: '2026-11-04T11:40', status: 'scheduled' },
  { id: 'f07', patientId: 'p07', appointmentId: 'a007', protocolId: 'pr-whitening', stepId: 's1', dueAt: '2026-10-24T19:00', status: 'answered', reply: 'Slight sensitivity on Saturday, gone now. Love the shade!' },
  { id: 'f08', patientId: 'p11', appointmentId: 'a008', protocolId: 'pr-denture', stepId: 's1', dueAt: '2026-10-25T11:10', status: 'answered', callId: 'c03' },
  { id: 'f09', patientId: 'p11', appointmentId: 'a008', protocolId: 'pr-denture', stepId: 's2', dueAt: '2026-10-30T11:10', status: 'scheduled' },
  { id: 'f10', patientId: 'p13', appointmentId: 'a009', protocolId: 'pr-extraction', stepId: 's1', dueAt: `${T}T12:00`, status: 'due', callId: 'c04' },
  { id: 'f11', patientId: 'p13', appointmentId: 'a009', protocolId: 'pr-extraction', stepId: 's2', dueAt: '2026-10-31T12:00', status: 'scheduled' },
  { id: 'f12', patientId: 'p02', appointmentId: 'a003', protocolId: 'pr-rct', stepId: 's1', dueAt: '2026-10-14T19:30', status: 'closed', callId: 'c05' },
  { id: 'f13', patientId: 'p02', appointmentId: 'a003', protocolId: 'pr-rct', stepId: 's2', dueAt: '2026-10-26T19:30', status: 'closed', reply: 'Crown booked for today 5 pm.' },
  { id: 'f14', patientId: 'p15', appointmentId: 'a011', protocolId: 'pr-srp', stepId: 's1', dueAt: '2026-10-23T13:00', status: 'sent' },
]

export const CALLS: Call[] = [
  {
    id: 'c01', patientId: 'p12', campaign: 'post-op', followUpId: 'f01', scheduledAt: '2026-10-22T18:00', provider: 'In-house AI caller', lang: 'en',
    attempt: 1, disposition: 'reached', consentRecorded: true, painScore: 5, painTrend: 'same', symptoms: ['Swelling (expected)'], medsAdherent: true, flag: 'none',
    summary: 'Pain 5/10, swelling as expected, taking medicines. No red flags.', resolved: true,
    transcript: [
      { speaker: 'ai', text: 'Hello, this is the automated care assistant from Bright Molar Dental calling for Arjun. This call is recorded for your file. Is now a good time?' },
      { speaker: 'patient', text: 'Yes, go ahead.' },
      { speaker: 'ai', text: 'On a scale of 0 to 10, how much pain do you have right now?' },
      { speaker: 'patient', text: 'About 5.' },
      { speaker: 'ai', text: 'Any bleeding that does not stop when you bite on gauze?' },
      { speaker: 'patient', text: 'No, it stopped yesterday.' },
      { speaker: 'ai', text: 'Thank you. Some swelling for 2 to 3 days is normal. If it gets worse or you get a fever, please call the clinic.' },
    ],
  },
  {
    id: 'c02', patientId: 'p12', campaign: 'post-op', followUpId: 'f02', scheduledAt: `${T}T11:05`, provider: 'In-house AI caller', lang: 'en',
    attempt: 3, disposition: 'reached', consentRecorded: true, painScore: 7, painTrend: 'worse', symptoms: ['Throbbing pain to ear', 'Bad taste'], medsAdherent: true, flag: 'same-day',
    summary: 'Day 5 (no answer on day 3, reached on retry): pain up from 5 to 7, radiating to ear, bad taste since morning. Possible dry socket.', resolved: false,
    transcript: [
      { speaker: 'ai', text: 'Hello Arjun, this is the care assistant from Bright Molar Dental. We could not reach you on Saturday, so I am calling for your recovery check. This call is recorded for your file. Is now a good time?' },
      { speaker: 'patient', text: 'Yes. Actually it is hurting more today.' },
      { speaker: 'ai', text: 'I am sorry. From 0 to 10, how bad is the pain?' },
      { speaker: 'patient', text: 'Seven. It goes up to my ear.' },
      { speaker: 'ai', text: 'Is there a bad taste or smell in your mouth?' },
      { speaker: 'patient', text: 'Yes, a bad taste since this morning.' },
      { speaker: 'ai', text: 'Thank you. I am flagging this for the doctor now. Someone from the clinic will call you back within the hour.' },
    ],
  },
  {
    id: 'c03', patientId: 'p11', campaign: 'post-op', followUpId: 'f08', scheduledAt: '2026-10-25T11:10', provider: 'In-house AI caller', lang: 'mr',
    attempt: 2, disposition: 'reached', consentRecorded: true, painScore: 3, painTrend: 'same', symptoms: ['Sore spot lower left'], medsAdherent: undefined, flag: 'next-day',
    summary: 'Sore spot under lower denture, left side. Able to eat soft food. Booked review Monday.', resolved: true, resolution: 'Booked today 10:00 with Dr Mehta.', resolvedBy: 'Rohit (front desk)',
    transcript: [
      { speaker: 'ai', text: 'नमस्कार, मी स्माईल स्टुडिओ डेंटल क्लिनिकमधून बोलत आहे. लताताई, नवीन कवळी कशी वाटते आहे?' },
      { speaker: 'patient', text: 'खालच्या डाव्या बाजूला थोडं टोचतंय.' },
      { speaker: 'ai', text: 'मऊ अन्न खाता येतं का?' },
      { speaker: 'patient', text: 'हो, खिचडी खाते.' },
      { speaker: 'ai', text: 'धन्यवाद. डॉक्टरांना दाखवण्यासाठी उद्या वेळ ठरवण्यासाठी क्लिनिकमधून फोन येईल. येताना कवळी लावून या.' },
    ],
  },
  {
    id: 'c04', patientId: 'p13', campaign: 'post-op', followUpId: 'f10', scheduledAt: `${T}T12:00`, provider: 'In-house AI caller', lang: 'hi',
    attempt: 0, disposition: 'pending', consentRecorded: false, symptoms: [], flag: 'none', transcript: [], resolved: false,
  },
  {
    id: 'c05', patientId: 'p02', campaign: 'post-op', followUpId: 'f12', scheduledAt: '2026-10-14T19:30', provider: 'In-house AI caller', lang: 'en',
    attempt: 1, disposition: 'reached', consentRecorded: true, painScore: 2, painTrend: 'better', symptoms: [], medsAdherent: true, flag: 'none',
    summary: 'Mild tenderness on biting, improving.', resolved: true, transcript: [],
  },
  {
    id: 'c06', patientId: 'p16', campaign: 'recall', scheduledAt: '2026-10-23T11:00', provider: 'Sarvam + Exotel', lang: 'hi',
    attempt: 2, disposition: 'no-answer', consentRecorded: false, symptoms: [], flag: 'none', transcript: [], resolved: false,
    summary: 'Two attempts, no answer. WhatsApp fallback sent.',
  },
  {
    id: 'c07', patientId: 'p05', campaign: 'recall', scheduledAt: `${D(2)}T17:30`, provider: 'Sarvam + Exotel', lang: 'en',
    attempt: 0, disposition: 'pending', consentRecorded: false, symptoms: [], flag: 'none', transcript: [], resolved: false,
  },
  {
    id: 'c08', patientId: 'p14', campaign: 'payment', scheduledAt: '2026-10-25T12:00', provider: 'In-house AI caller', lang: 'mr',
    attempt: 1, disposition: 'reached', consentRecorded: true, symptoms: [], flag: 'none', transcript: [], resolved: true,
    summary: 'Will pay balance at Thursday visit.',
  },
]

export const PLANS: TreatmentPlan[] = [
  {
    id: 'tp01', patientId: 'p01', createdOn: '2026-10-12', status: 'accepted', acceptedOn: '2026-10-12', depositRequired: 6000,
    items: [{ procedureId: 'crown', tooth: '11', fee: 9000, done: false }, { procedureId: 'crown', tooth: '21', fee: 9000, done: false }],
  },
  {
    id: 'tp02', patientId: 'p08', createdOn: `${T}`, status: 'accepted', acceptedOn: T, depositRequired: 5000,
    items: [{ procedureId: 'rct', tooth: '36', fee: 7000, done: false }, { procedureId: 'crown', tooth: '36', fee: 9000, done: false }],
  },
  {
    id: 'tp03', patientId: 'p14', createdOn: '2026-09-07', status: 'accepted', acceptedOn: '2026-09-07', depositRequired: 0,
    items: [{ procedureId: 'srp', fee: 4000, done: true }, { procedureId: 'srp', fee: 4000, done: false }, { procedureId: 'scaling', fee: 1500, done: false }],
  },
  {
    id: 'tp04', patientId: 'p06', createdOn: '2026-10-19', status: 'proposed', depositRequired: 0,
    items: [{ procedureId: 'extraction', tooth: '47', fee: 1500, done: false }, { procedureId: 'implant', tooth: '47', fee: 35000, done: false }],
  },
  {
    id: 'tp05', patientId: 'p02', createdOn: '2026-10-12', status: 'accepted', acceptedOn: '2026-10-12', depositRequired: 0,
    items: [{ procedureId: 'rct', tooth: '46', fee: 7000, done: true }, { procedureId: 'crown', tooth: '46', fee: 9000, done: false }],
  },
]

export const PAYMENTS: PaymentLink[] = [
  { id: 'pl01', patientId: 'p01', amount: 6000, purpose: 'Deposit: crowns 11, 21', provider: 'Razorpay', channel: 'whatsapp', createdAt: '2026-10-12T11:55', expiresAt: '2026-11-11T11:55', status: 'paid', paidAt: '2026-10-12T14:02', method: 'UPI', remindersSent: 0, invoiceId: 'inv01' },
  { id: 'pl02', patientId: 'p12', amount: 6000, purpose: 'Surgical extraction 48', provider: 'Razorpay', channel: 'whatsapp', createdAt: '2026-10-21T18:45', expiresAt: '2026-11-20T18:45', status: 'paid', paidAt: '2026-10-21T18:47', method: 'UPI', remindersSent: 0, invoiceId: 'inv02' },
  { id: 'pl03', patientId: 'p07', amount: 14160, purpose: 'Teeth whitening (incl. 18% GST)', provider: 'Razorpay', channel: 'whatsapp', createdAt: '2026-10-22T19:10', expiresAt: '2026-11-21T19:10', status: 'paid', paidAt: '2026-10-22T19:30', method: 'Card', remindersSent: 0, invoiceId: 'inv03' },
  { id: 'pl04', patientId: 'p14', amount: 4000, purpose: 'Deep cleaning, first half', provider: 'Cashfree', channel: 'whatsapp', createdAt: '2026-09-07T18:30', expiresAt: '2026-10-07T18:30', status: 'expired', remindersSent: 3 },
  { id: 'pl05', patientId: 'p11', amount: 18000, purpose: 'Complete denture', provider: 'Razorpay', channel: 'whatsapp', createdAt: '2026-10-23T11:20', expiresAt: '2026-11-22T11:20', status: 'viewed', remindersSent: 1 },
  { id: 'pl06', patientId: 'p15', amount: 4000, purpose: 'Deep cleaning', provider: 'PhonePe', channel: 'sms', createdAt: '2026-10-20T13:10', expiresAt: '2026-11-19T13:10', status: 'sent', remindersSent: 2 },
  { id: 'pl07', patientId: 'p09', amount: 9000, purpose: 'Crown 26', provider: 'Razorpay', channel: 'whatsapp', createdAt: '2026-10-21T11:50', expiresAt: '2026-11-20T11:50', status: 'paid', paidAt: '2026-10-21T16:20', method: 'UPI', remindersSent: 0, invoiceId: 'inv04' },
  { id: 'pl09', patientId: 'p04', amount: 1500, purpose: 'Scaling & polishing', provider: 'Razorpay', channel: 'whatsapp', createdAt: `${T}T10:44`, expiresAt: '2026-11-25T10:44', status: 'paid', paidAt: `${T}T10:47`, method: 'UPI', remindersSent: 0, invoiceId: 'inv05' },
  { id: 'pl08', patientId: 'p13', amount: 1500, purpose: 'Extraction 18', provider: 'Razorpay', channel: 'whatsapp', createdAt: '2026-10-24T12:10', expiresAt: '2026-11-23T12:10', status: 'sent', remindersSent: 0 },
]

export const INVOICES: Invoice[] = [
  { id: 'inv01', number: 'BOS/26-27/0138', patientId: 'p01', date: '2026-10-12', lines: [{ description: 'Deposit: zirconia crowns 11, 21', amount: 6000, gstRate: 0 }], paid: 6000 },
  { id: 'inv02', number: 'BOS/26-27/0141', patientId: 'p12', date: '2026-10-21', lines: [{ description: 'Surgical extraction 48', amount: 6000, gstRate: 0 }], paid: 6000 },
  { id: 'inv03', number: 'INV/26-27/0019', patientId: 'p07', date: '2026-10-22', lines: [{ description: 'In-office teeth whitening', amount: 12000, gstRate: 18 }], paid: 14160 },
  { id: 'inv05', number: 'BOS/26-27/0143', patientId: 'p04', date: DEMO_TODAY, lines: [{ description: 'Scaling & polishing', amount: 1500, gstRate: 0 }], paid: 1500 },
  { id: 'inv04', number: 'BOS/26-27/0142', patientId: 'p09', date: '2026-10-21', lines: [{ description: 'PFM crown 26', amount: 9000, gstRate: 0 }], paid: 9000 },
]

const prog = (staffId: string, entries: [string, TrainingProgress['status'], string?][]): TrainingProgress[] =>
  entries.map(([moduleId, status, by]) => ({ staffId, moduleId, status, ...(by ? { validatedBy: by, validatedOn: '2026-10-20' } : {}) }))

export const TRAINING_PROGRESS: TrainingProgress[] = [
  ...prog('s-priya', [['t-tour', 'validated', 'Dr Mehta'], ['t-register', 'validated', 'Dr Mehta'], ['t-diary', 'in-progress'], ['t-payments', 'in-progress'], ['t-scripts', 'assigned'], ['t-escalation', 'assigned'], ['t-privacy', 'assigned'], ['t-close', 'assigned'], ['t-signoff', 'assigned']]),
  ...prog('s-rohit', [['t-tour', 'validated', 'Dr Mehta'], ['t-register', 'validated', 'Dr Mehta'], ['t-diary', 'validated', 'Dr Mehta'], ['t-payments', 'validated', 'Dr Shaikh'], ['t-scripts', 'validated', 'Dr Mehta'], ['t-escalation', 'in-progress'], ['t-privacy', 'validated', 'Dr Mehta'], ['t-close', 'in-progress'], ['t-signoff', 'assigned']]),
  ...prog('s-meena', [['t-chairside', 'validated', 'Dr Shaikh'], ['t-privacy', 'validated', 'Dr Mehta']]),
]

export const initialState = (): State => ({
  today: DEMO_TODAY,
  now: DEMO_NOW,
  role: 'frontdesk',
  view: 'today',
  selectedPatientId: null,
  previewLang: 'en',
  seq: 100,
  patients: structuredClone(PATIENTS),
  sideNotes: structuredClone(SIDE_NOTES),
  appointments: structuredClone(APPOINTMENTS),
  blocks: structuredClone(BLOCKS),
  waitlist: structuredClone(WAITLIST),
  protocols: structuredClone(PROTOCOLS),
  followUps: structuredClone(FOLLOW_UPS),
  calls: structuredClone(CALLS),
  campaigns: structuredClone(DEFAULT_CAMPAIGNS),
  notes: structuredClone(NOTES),
  plans: structuredClone(PLANS),
  payments: structuredClone(PAYMENTS),
  invoices: structuredClone(INVOICES),
  staff: structuredClone(STAFF),
  training: structuredClone(TRAINING_PROGRESS),
  checklistDone: ['o1', 'o6'],
  activity: [
    { at: `${T}T10:05`, actor: 'Rohit (front desk)', text: 'Opened the day. Huddle done.' },
    { at: `${T}T10:45`, actor: 'Dr Shaikh', text: 'Scanned handwritten note for Suresh Patil', patientId: 'p04' },
    { at: `${T}T11:25`, actor: 'Dr Shaikh', text: 'Dictated case note for Harish Shah', patientId: 'p08' },
  ],
  guideStep: null,
})

