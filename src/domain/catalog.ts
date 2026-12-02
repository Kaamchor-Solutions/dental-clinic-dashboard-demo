// Reference data: procedures, default follow-up protocols, training content.
// Default protocol timings follow published guidance from dental bodies (sources listed per protocol).
// Dental societies rarely fix follow-up timings, so every protocol is editable by the dentist.

import type {
  CampaignSettings,
  ChecklistItem,
  Dentist,
  PhoneScript,
  Procedure,
  ProcedureId,
  Protocol,
  Staff,
  TrainingModule,
} from './types'

export const CLINIC = {
  name: 'Bright Molar Dental Clinic',
  area: 'Example Nagar West',
  phone: '+91 00000 00000',
  gstin: '00AAAAA0000A0Z0',
  chairs: 2,
  /** split shift, common in city clinics */
  sessions: [
    { label: 'Morning', start: 10 * 60, end: 14 * 60 },
    { label: 'Evening', start: 17 * 60, end: 21 * 60 },
  ],
}

export const DENTISTS: Dentist[] = [
  { id: 'd-mehta', name: 'Dr Anjali Mehta', short: 'Dr Mehta', speciality: 'Prosthodontist, clinic owner' },
  { id: 'd-shaikh', name: 'Dr Imran Shaikh', short: 'Dr Shaikh', speciality: 'Endodontist' },
]

export const STAFF: Staff[] = [
  { id: 's-mehta', name: 'Dr Anjali Mehta', role: 'Owner', joinedOn: '2014-06-01' },
  { id: 's-shaikh', name: 'Dr Imran Shaikh', role: 'Dentist', joinedOn: '2019-03-15' },
  { id: 's-priya', name: 'Priya Sawant', role: 'Front desk', joinedOn: '2026-10-05' },
  { id: 's-rohit', name: 'Rohit Jadhav', role: 'Front desk', joinedOn: '2026-08-18' },
  { id: 's-meena', name: 'Meena Gaikwad', role: 'Assistant', joinedOn: '2025-11-02' },
]

export const PROCEDURES: Procedure[] = [
  { id: 'consult', name: 'Consultation & exam', minutes: 20, fee: 500, gstRate: 0, colour: '#7c9cbf' },
  { id: 'scaling', name: 'Scaling & polishing', minutes: 40, fee: 1500, gstRate: 0, colour: '#5fa8a0' },
  { id: 'filling', name: 'Composite filling', minutes: 40, fee: 2000, gstRate: 0, colour: '#8fb573', protocolId: 'pr-filling' },
  { id: 'rct', name: 'Root canal treatment', minutes: 60, fee: 7000, gstRate: 0, colour: '#c48a5a', protocolId: 'pr-rct' },
  { id: 'extraction', name: 'Simple extraction', minutes: 30, fee: 1500, gstRate: 0, colour: '#c46b6b', protocolId: 'pr-extraction' },
  { id: 'surgical-extraction', name: 'Surgical / wisdom tooth extraction', minutes: 60, fee: 6000, gstRate: 0, colour: '#a8505a', protocolId: 'pr-surgical' },
  { id: 'crown', name: 'Crown cementation', minutes: 40, fee: 9000, gstRate: 0, colour: '#b59a4a', protocolId: 'pr-crown' },
  { id: 'implant', name: 'Implant placement', minutes: 90, fee: 35000, gstRate: 0, colour: '#6f6fae', protocolId: 'pr-implant' },
  { id: 'srp', name: 'Deep cleaning (scaling & root planing)', minutes: 60, fee: 4000, gstRate: 0, colour: '#4f8f8a', protocolId: 'pr-srp' },
  { id: 'ortho-adjust', name: 'Braces adjustment', minutes: 20, fee: 1500, gstRate: 0, colour: '#9a7cb5', protocolId: 'pr-ortho' },
  { id: 'denture', name: 'Denture delivery', minutes: 40, fee: 18000, gstRate: 0, colour: '#8a8a8a', protocolId: 'pr-denture' },
  { id: 'whitening', name: 'Teeth whitening (cosmetic)', minutes: 60, fee: 12000, gstRate: 18, colour: '#d29ac0', protocolId: 'pr-whitening' },
  { id: 'emergency', name: 'Emergency visit', minutes: 20, fee: 800, gstRate: 0, colour: '#d9534f' },
]

export const procedureById = (id: ProcedureId): Procedure => PROCEDURES.find(p => p.id === id)!
export const dentistById = (id: string): Dentist => DENTISTS.find(d => d.id === id)!

const POSTOP_QUESTIONS = [
  'Pain right now, 0 to 10?',
  'Compared with yesterday: better, same or worse?',
  'Any swelling?',
  'Any bleeding that does not stop with pressure?',
  'Any fever?',
  'Are you taking the medicines as prescribed?',
]

export const PROTOCOLS: Protocol[] = [
  {
    id: 'pr-extraction',
    procedureId: 'extraction',
    name: 'Simple extraction',
    basis: 'ADA patient guidance; Pippi et al. RCT 2018 (calls at 24h and 72h halved inflammatory complications).',
    steps: [
      {
        id: 's1', offsetHours: 48, channel: 'ai-call', purpose: '48-hour check-in',
        questions: POSTOP_QUESTIONS,
        redFlags: ['Bleeding not controlled after 1 hour of gauze pressure', 'Fever', 'Pain not relieved by prescribed painkiller', 'Swelling spreading'],
        expected: 'Some oozing in the first 24-48 hours is normal. Pain should be easing.',
      },
      {
        id: 's2', offsetHours: 168, channel: 'whatsapp', purpose: '7-day healing check',
        questions: ['Is the socket healing comfortably?', 'Any bad taste or bad smell?', 'Eating normally?'],
        redFlags: ['New throbbing pain', 'Bad taste with pain (possible dry socket)'],
        expected: 'Socket closing, eating normally.',
      },
    ],
  },
  {
    id: 'pr-surgical',
    procedureId: 'surgical-extraction',
    name: 'Surgical / wisdom tooth extraction',
    basis: 'Oral surgery post-op guidance; dry-socket window is day 3-5 (Mayo Clinic). Pain worsening after day 3 is the key warning sign.',
    steps: [
      {
        id: 's1', offsetHours: 24, channel: 'ai-call', purpose: '24-hour check-in',
        questions: POSTOP_QUESTIONS,
        redFlags: ['Bleeding not controlled after 1 hour of pressure', 'Difficulty swallowing or breathing', 'High fever', 'Rapidly increasing swelling'],
        expected: 'Swelling peaks at 48-72 hours. Pain controlled with medicines.',
      },
      {
        id: 's2', offsetHours: 72, channel: 'ai-call', purpose: '72-hour dry-socket check',
        questions: [...POSTOP_QUESTIONS, 'Throbbing pain spreading to the ear?', 'Bad taste in the mouth?'],
        redFlags: ['Pain worse than yesterday', 'Pain radiating to ear with bad taste', 'Fever'],
        expected: 'Steady improvement from day 3. Worsening pain now suggests dry socket.',
      },
      {
        id: 's3', offsetHours: 168, channel: 'visit', purpose: 'Suture removal and review',
        questions: [], redFlags: [], expected: 'Sutures out, soft tissue healing.',
      },
    ],
  },
  {
    id: 'pr-rct',
    procedureId: 'rct',
    name: 'Root canal treatment',
    basis: 'American Association of Endodontists: symptoms should improve in 3-5 days. Healing review at 6-12 months.',
    steps: [
      {
        id: 's1', offsetHours: 48, channel: 'ai-call', purpose: '48-hour symptom check',
        questions: [POSTOP_QUESTIONS[0], POSTOP_QUESTIONS[1], 'Any swelling of the gum or face?', 'Have you avoided chewing on that side?'],
        redFlags: ['Pain severe or getting worse', 'Facial swelling', 'Temporary filling came out'],
        expected: 'Tenderness on biting is common for a few days.',
      },
      {
        id: 's2', offsetHours: 24 * 14, channel: 'whatsapp', purpose: 'Crown reminder',
        questions: ['Has your crown appointment been booked?'],
        redFlags: ['Tooth cracked or broken'],
        expected: 'Tooth should be crowned soon after root canal to prevent fracture.',
      },
      {
        id: 's3', offsetHours: 24 * 180, channel: 'visit', purpose: '6-month healing X-ray',
        questions: [], redFlags: [], expected: 'Periapical healing on radiograph.',
      },
    ],
  },
  {
    id: 'pr-filling',
    procedureId: 'filling',
    name: 'Composite filling',
    basis: 'Clinical practice: bite and sensitivity check at 1-2 weeks.',
    steps: [
      {
        id: 's1', offsetHours: 24 * 7, channel: 'whatsapp', purpose: '7-day bite check',
        questions: ['Does the bite feel normal?', 'Pain when biting, or only with cold?'],
        redFlags: ['Pain on biting (filling may be high)', 'Sensitivity lasting more than 2-4 weeks'],
        expected: 'Mild cold sensitivity can last 1-2 weeks.',
      },
    ],
  },
  {
    id: 'pr-crown',
    procedureId: 'crown',
    name: 'Crown / bridge cementation',
    basis: 'Clinical practice: bite check at 1-2 weeks; review sensitivity beyond 4 weeks.',
    steps: [
      {
        id: 's1', offsetHours: 24 * 7, channel: 'whatsapp', purpose: '7-day bite check',
        questions: ['Does the crown feel high when you bite?', 'Any sensitivity?'],
        redFlags: ['Crown feels high', 'Crown loose'],
        expected: 'Crown should feel like your own tooth within a week.',
      },
      {
        id: 's2', offsetHours: 24 * 14, channel: 'ai-call', purpose: '14-day satisfaction call',
        questions: ['Are you happy with how the crown looks and feels?', 'Any gum soreness around it?'],
        redFlags: ['Persistent pain', 'Gum swelling around crown'],
        expected: 'Comfortable, gums healthy.',
      },
    ],
  },
  {
    id: 'pr-implant',
    procedureId: 'implant',
    name: 'Implant placement',
    basis: 'Peri-implant follow-up protocols; reviews note no fixed guideline, so timings are clinic choice.',
    steps: [
      {
        id: 's1', offsetHours: 48, channel: 'ai-call', purpose: '48-hour check-in',
        questions: POSTOP_QUESTIONS,
        redFlags: ['Bleeding not controlled', 'Fever', 'Numbness of lip or chin persisting'],
        expected: 'Mild swelling and discomfort for 2-3 days.',
      },
      {
        id: 's2', offsetHours: 24 * 10, channel: 'visit', purpose: 'Suture removal (10 days)',
        questions: [], redFlags: [], expected: 'Soft tissue healing.',
      },
      {
        id: 's3', offsetHours: 24 * 42, channel: 'visit', purpose: '6-week soft tissue review',
        questions: [], redFlags: [], expected: 'Gums healthy around healing cap.',
      },
      {
        id: 's4', offsetHours: 24 * 90, channel: 'visit', purpose: '3-month X-ray, start crown',
        questions: [], redFlags: [], expected: 'Osseointegration confirmed.',
      },
    ],
  },
  {
    id: 'pr-srp',
    procedureId: 'srp',
    name: 'Deep cleaning (scaling & root planing)',
    basis: 'AAP / EFP: re-evaluate at 4-6 weeks, then 3-monthly maintenance by risk.',
    steps: [
      {
        id: 's1', offsetHours: 72, channel: 'whatsapp', purpose: '3-day comfort check',
        questions: ['Any sensitivity or gum soreness?', 'Are you using the mouthwash?'],
        redFlags: ['Gum swelling with pus', 'Fever'],
        expected: 'Gums may be tender and sensitive to cold for a week.',
      },
      {
        id: 's2', offsetHours: 24 * 42, channel: 'visit', purpose: '6-week re-evaluation',
        questions: [], redFlags: [], expected: 'Pocket depths reduced, less bleeding.',
      },
    ],
  },
  {
    id: 'pr-ortho',
    procedureId: 'ortho-adjust',
    name: 'Braces adjustment',
    basis: 'Soreness usually settles in 2-3 days (AAO patient guidance). Adjustments every 4-10 weeks.',
    steps: [
      {
        id: 's1', offsetHours: 72, channel: 'whatsapp', purpose: '3-day soreness check',
        questions: ['Is the soreness settling?', 'Any wire poking or bracket loose?'],
        redFlags: ['Soreness beyond 3 days', 'Loose bracket or poking wire'],
        expected: 'Soreness settles within 2-3 days.',
      },
    ],
  },
  {
    id: 'pr-denture',
    procedureId: 'denture',
    name: 'Denture delivery',
    basis: 'Several adjustment visits are normal (studies report about 4 upper, 6 lower).',
    steps: [
      {
        id: 's1', offsetHours: 48, channel: 'ai-call', purpose: '48-hour sore-spot check',
        questions: ['Any sore spots?', 'Able to eat soft food?', 'Is the denture staying in place?'],
        redFlags: ['Ulcer or bleeding sore spot', 'Unable to wear denture'],
        expected: 'Some sore spots are normal. Wear it for 24h before the visit so we can see them.',
      },
      {
        id: 's2', offsetHours: 24 * 7, channel: 'visit', purpose: '1-week adjustment',
        questions: [], redFlags: [], expected: 'Ease sore spots.',
      },
    ],
  },
  {
    id: 'pr-whitening',
    procedureId: 'whitening',
    name: 'Teeth whitening',
    basis: 'Sensitivity occurs in about half of patients and usually resolves in 24-48 hours.',
    steps: [
      {
        id: 's1', offsetHours: 48, channel: 'whatsapp', purpose: '48-hour sensitivity check',
        questions: ['Any sensitivity?', 'Happy with the shade?'],
        redFlags: ['Pain lasting more than a few days'],
        expected: 'Sensitivity fades in 1-2 days.',
      },
    ],
  },
]

export const AI_CALL_PROVIDERS = [
  { id: 'internal', name: 'In-house AI caller', note: 'Runs from our own workflows. Hindi, Marathi, English.' },
  { id: 'sarvam-exotel', name: 'Sarvam + Exotel', note: 'Indian voice agent, 11 Indic languages, Exotel telephony.' },
  { id: 'gnani', name: 'Gnani.ai', note: 'Indian voice bots, 12+ languages, post-discharge check-ins.' },
  { id: 'retell', name: 'Retell AI', note: 'Global platform, warm transfer to a human with context.' },
]

export const PAYMENT_PROVIDERS = ['Razorpay', 'Cashfree', 'PhonePe'] as const

export const DEFAULT_CAMPAIGNS: CampaignSettings[] = [
  {
    campaign: 'post-op', label: 'Post-treatment check-in (48 hours)', provider: 'In-house AI caller',
    category: 'service', numberSeries: '1600', callingWindow: '10:00-20:00 (clinic choice)',
    needsExplicitConsent: false, retryAfterHours: 4, fallback: 'whatsapp',
  },
  {
    campaign: 'recall', label: 'Recall reminder (by risk: 3 to 24 months)', provider: 'Sarvam + Exotel',
    category: 'promotional', numberSeries: '140', callingWindow: '09:00-21:00 (TRAI rule)',
    needsExplicitConsent: true, retryAfterHours: 24, fallback: 'whatsapp',
  },
  {
    campaign: 'payment', label: 'Payment reminder', provider: 'In-house AI caller',
    category: 'service', numberSeries: '1600', callingWindow: '10:00-20:00 (clinic choice)',
    needsExplicitConsent: false, retryAfterHours: 48, fallback: 'whatsapp',
  },
]

export const CHECKLISTS: ChecklistItem[] = [
  { id: 'o1', list: 'open', text: 'Open today\'s diary. Note first-visit patients and anyone with a red alert.', why: 'The huddle is where missed context gets caught before the patient sits down.' },
  { id: 'o2', list: 'open', text: 'Call or WhatsApp any unconfirmed patients for today.' },
  { id: 'o3', list: 'open', text: 'Check lab work due today (crowns, dentures) has arrived.', why: 'A missing crown discovered with the patient in the chair wastes a chair hour.' },
  { id: 'o4', list: 'open', text: 'Review AI call escalations from last night. Same-day flags go to the doctor first.' },
  { id: 'o5', list: 'open', text: 'Read out outstanding balances for patients coming in today.' },
  { id: 'o6', list: 'open', text: 'Sterilisation log signed by assistant.' },
  { id: 'c1', list: 'close', text: 'Every patient seen today has a signed case note.' },
  { id: 'c2', list: 'close', text: 'Match cash and UPI received against today\'s receipts.', why: 'Daily reconciliation is how small leaks are found while people still remember.' },
  { id: 'c3', list: 'close', text: 'Confirm tomorrow\'s appointments. Fill gaps from the waitlist.' },
  { id: 'c4', list: 'close', text: 'Send payment links for any unpaid treatment from today.' },
  { id: 'c5', list: 'close', text: 'Scan any paper forms or handwritten notes into the patient file.' },
]

export const PHONE_SCRIPTS: PhoneScript[] = [
  {
    id: 'ps-new',
    title: 'New patient calling to book',
    situation: 'First call from someone who has not visited before.',
    lines: [
      { cue: 'Greet', say: 'Good morning, Bright Molar Dental, this is Priya. How can I help you?' },
      { cue: 'Reason', say: 'May I know what problem you are having? Is there any pain or swelling right now?' },
      { cue: 'Urgency', say: 'If pain or swelling: offer today\'s emergency slot. If routine: offer the next new-patient slot.' },
      { cue: 'Capture', say: 'May I have your full name and WhatsApp number? I will send you a short form to fill before you come.' },
      { cue: 'Source', say: 'How did you hear about us?' },
      { cue: 'Close', say: 'You are booked for Tuesday at 6:10 pm with Dr Mehta. Please come 10 minutes early. If you need to change it, just reply on WhatsApp.' },
    ],
  },
  {
    id: 'ps-cancel',
    title: 'Patient wants to cancel',
    situation: 'Patient calls or messages to cancel an appointment.',
    lines: [
      { cue: 'Acknowledge', say: 'No problem, thank you for letting us know.' },
      { cue: 'Rebook now', say: 'Shall I move it to another day this week? I have Thursday 11:00 or Friday 6:30 pm.' },
      { cue: 'If treatment is mid-way', say: 'Your root canal is half done, so it is important not to leave a long gap. Can we keep it within this week?' },
      { cue: 'Close', say: 'Done. You will get a WhatsApp confirmation.' },
    ],
  },
  {
    id: 'ps-pain',
    title: 'Patient calls in pain after treatment',
    situation: 'Post-op patient calls with a problem.',
    lines: [
      { cue: 'Listen', say: 'I am sorry to hear that. Which treatment did you have, and when?' },
      { cue: 'Red flags', say: 'Is there bleeding that will not stop, swelling that is spreading, fever, or difficulty swallowing?' },
      { cue: 'If any red flag', say: 'Please hold, I am connecting you to the doctor right now.' },
      { cue: 'If none', say: 'I will ask the doctor to call you back within the hour, and I will note this in your file.' },
    ],
  },
  {
    id: 'ps-payment',
    title: 'Explaining the treatment estimate',
    situation: 'Patient has accepted a plan and needs to pay a deposit.',
    lines: [
      { cue: 'Summarise', say: 'Doctor has planned a root canal and crown on the lower left tooth. The total is Rs 16,000.' },
      { cue: 'Options', say: 'You can pay a deposit of Rs 5,000 today and the rest at the crown visit.' },
      { cue: 'Link', say: 'I am sending a payment link to your WhatsApp. You can pay by UPI from any app.' },
      { cue: 'Receipt', say: 'The receipt comes on WhatsApp as soon as the payment goes through.' },
    ],
  },
]

export const TRAINING_MODULES: TrainingModule[] = [
  {
    id: 't-tour', title: 'Your first day at the desk', forRole: 'Front desk', window: 'Day 1', minutes: 20,
    steps: ['Open the Today screen and read the morning huddle.', 'Find the red alert patients for today.', 'Open one patient file and read the storyboard on the left.'],
    why: 'New staff learn faster from the real screens with a sample patient than from a manual.',
    source: 'Nielsen Norman Group, mobile tutorials study', practiceView: 'today',
  },
  {
    id: 't-register', title: 'Registering a new patient', forRole: 'Front desk', window: 'Day 1', minutes: 15,
    steps: ['Take only name and WhatsApp number on the phone.', 'Send the pre-registration link.', 'When the form comes back, review each answer before merging.', 'Book into a reserved new-patient slot.'],
    why: 'Short phone calls and a patient-filled form reduce errors. Staff review stops wrong data entering the file.',
    source: 'Open Dental and Dentrix Ascend web form review flows', practiceView: 'patients',
  },
  {
    id: 't-diary', title: 'Booking and the diary', forRole: 'Front desk', window: 'Week 1', minutes: 20,
    steps: ['Pick the procedure first. The slot length comes from it.', 'Use reserved blocks for new patients and emergencies.', 'Check the reminder timeline shows booking, 48h and 24h messages.', 'Offer cancelled slots to the waitlist.'],
    why: 'Procedure-timed slots and reminders cut overruns and no-shows.',
    source: 'Levin Group scheduling guidance; Dental Economics on text reminders', practiceView: 'diary',
  },
  {
    id: 't-payments', title: 'Estimates and payment links', forRole: 'Front desk', window: 'Week 1', minutes: 15,
    steps: ['Explain the estimate using the script.', 'Send a payment link on WhatsApp.', 'Watch the status: sent, viewed, paid.', 'Send a reminder only once per day.'],
    why: 'Agreeing money before treatment, in writing, is the single biggest factor in collections.',
    source: 'Dental Economics collections guidance', practiceView: 'payments',
  },
  {
    id: 't-scripts', title: 'Phone scripts', forRole: 'Front desk', window: 'Week 1', minutes: 30,
    steps: ['Read each script aloud once.', 'Role-play the new patient call with a colleague.', 'Role-play the patient in pain call.'],
    why: 'Scripts are a framework to practise, not words to read out.',
    source: 'dentalcare.com scripting guidance',
  },
  {
    id: 't-escalation', title: 'Handling AI call escalations', forRole: 'Front desk', window: 'Day 30', minutes: 15,
    steps: ['Same-day flags go to the doctor immediately.', 'Next-day flags: book a review slot and tell the patient.', 'Record what was done before closing the flag.'],
    why: 'Fast escalation is what makes automated calls safe.',
    source: 'Pippi et al. 2018; vendor triage playbooks', practiceView: 'calls',
  },
  {
    id: 't-privacy', title: 'Patient privacy and consent', forRole: 'All', window: 'Day 30', minutes: 20,
    steps: ['Never send clinical details in a WhatsApp message.', 'Check WhatsApp opt-in before sending.', 'Records are shared only with the patient or with written consent.'],
    why: 'The DPDP Act 2023 makes the clinic responsible for consent and data safety.',
    source: 'DPDP Act 2023 and Rules 2025',
  },
  {
    id: 't-close', title: 'Closing the day', forRole: 'Front desk', window: 'Day 60', minutes: 15,
    steps: ['Complete the closing checklist.', 'Reconcile cash and UPI.', 'Fill tomorrow\'s gaps from the waitlist.'],
    why: 'End-of-day reconciliation catches mistakes while people still remember.',
    source: 'Dental office manager checklists', practiceView: 'today',
  },
  {
    id: 't-signoff', title: '90-day sign-off', forRole: 'Front desk', window: 'Day 90', minutes: 30,
    steps: ['Doctor watches a full registration to booking.', 'Doctor watches a payment collection.', 'Doctor signs off each competency.'],
    why: 'Mentoring alone fails if no one checks the task is mastered.',
    source: 'Front Office Rocks; Accountable HQ 30/60/90 training matrix',
  },
  {
    id: 't-chairside', title: 'Chairside: recording the case note', forRole: 'Assistant', window: 'Week 1', minutes: 15,
    steps: ['Start the recording when the doctor begins the exam.', 'Say the tooth number in FDI (for example 36).', 'Scan any paper notes at the end of the visit.'],
    why: 'A good recording makes the AI draft accurate and the doctor\'s review short.',
    source: 'Overjet Voice, Heidi dental templates', practiceView: 'casefiles',
  },
]

/** Short, sourced explanations shown behind the (i) buttons. */
export const WHY: Record<string, { title: string; body: string; source: string }> = {
  prereg: {
    title: 'Why the patient fills the form',
    body: 'Leading systems send a registration link by text and make staff review the answers before they enter the file. The phone call stays short and the patient types their own medical history.',
    source: 'Open Dental Web Forms; Dentrix Ascend (2025)',
  },
  historyYesOnly: {
    title: 'Why only "Yes" answers are shown',
    body: 'A medical history has 20+ questions. Showing only the positives, with details, lets the doctor take it in at a glance.',
    source: 'Dentally patient medical history',
  },
  historyConfirmed: {
    title: 'Why confirm history every visit',
    body: 'One UK audit found history confirmed at only 37% of visits. A patient on warfarin who was given metronidazole ended up in hospital.',
    source: 'Dental Protection RiskWise; Dental Protection case study',
  },
  slotGrid: {
    title: 'Why 10-minute slots',
    body: 'Fifteen-minute units waste about 7 treatment days a year. Slot lengths come from timing each procedure, and blocks are kept for new patients and emergencies.',
    source: 'Levin Group via DentalCompare and Dental Economics',
  },
  reminders: {
    title: 'Why booking, 48h and 24h reminders',
    body: 'Confirmation on booking, then reminders at 48 and 24 hours with reply-to-confirm. In one study text reminders cut no-shows from 31% to 14%.',
    source: 'Dental Intelligence; Dental Economics',
  },
  protocols: {
    title: 'Why the doctor sets the timings',
    body: 'Dental societies publish what to watch for but rarely fix when to check in. Defaults here come from published guidance and trials. Change them to match how you practise.',
    source: 'ADA, AAE, AAP/EFP, Mayo Clinic; summarised for this demo',
  },
  postopCalls: {
    title: 'Why call after 24-48 hours',
    body: 'In a trial of 638 extraction patients, calls at 24 and 72 hours halved inflammatory complications (15.7% vs 30.7%). Patients rated the calls 8.6 out of 10.',
    source: 'Pippi et al., 2018 (randomised trial)',
  },
  trajectory: {
    title: 'Why the trend matters more than the score',
    body: 'After a wisdom tooth extraction, pain should ease from day 3. Pain getting worse at day 3-5 is the classic sign of dry socket, even if the number is moderate.',
    source: 'Mayo Clinic; oral surgery post-op guidance',
  },
  trai: {
    title: 'Which calls need consent',
    body: 'A post-treatment check-in is a service call to an existing patient and can use a 1600-series number. A recall nudge is promotional: explicit consent, 9am to 9pm, 140-series, DLT-registered template.',
    source: 'TRAI TCCCPR amendment, 12 Feb 2025',
  },
  recall: {
    title: 'Why recall is not always 6 months',
    body: 'NICE recommends setting recall by risk: 3 to 24 months for adults. Low-risk adults did as well with one visit a year; high-risk patients did better with two.',
    source: 'NICE CG19; University of Michigan claims study',
  },
  scribeReview: {
    title: 'Why every field is shown, even empty ones',
    body: 'In a Mayo Clinic test of four AI scribes, about three-quarters of errors were things left out. You cannot spot an omission by reading the output, so empty mandatory fields are highlighted.',
    source: 'Mayo Clinic AI scribe simulation; IDA record-keeping guideline',
  },
  noteFields: {
    title: 'Where these fields come from',
    body: 'The Indian Dental Association lists what a record must contain: complaint in the patient\'s words, examination, diagnosis, treatment with materials and anaesthetic dose, prescriptions, consent, post-op advice and next visit.',
    source: 'IDA record-keeping guideline',
  },
  addenda: {
    title: 'Why signed notes cannot be edited',
    body: 'Corrections are added as dated addenda. The original stays visible. This is the standard for dental records.',
    source: 'ADA "Writing in the dental record"; IDA guideline',
  },
  storyboard: {
    title: 'Why this panel never scrolls away',
    body: 'Hospital records keep allergies, alerts and key facts in a fixed side panel so nobody has to hunt for them.',
    source: 'Epic Storyboard; Open Dental medical alerts',
  },
  sideNotes: {
    title: 'Why side notes are separate',
    body: 'Small clinics run on sticky notes: anxious, comes with daughter, prefers Marathi. Keeping them as dated, signed notes means the next receptionist sees them too.',
    source: 'Open Dental popups; Dentally patient notes',
  },
  aiBrief: {
    title: 'Why each line links to its source',
    body: 'AI summaries can be wrong. Every bullet links to the visit note it came from so the doctor can check it in one click.',
    source: 'JMIR Human Factors 2026; Abridge Linked Evidence',
  },
  paymentLinks: {
    title: 'Why a link on WhatsApp',
    body: 'Payment links from Razorpay, Cashfree or PhonePe open any UPI app. Agree the amount before treatment and take a deposit for high-value work.',
    source: 'Razorpay and Cashfree docs; Dental Economics',
  },
  gst: {
    title: 'Bill of Supply vs tax invoice',
    body: 'Health care by a clinic is GST-exempt, so the clinic issues a Bill of Supply. Cosmetic work such as whitening attracts 18% GST.',
    source: 'GST Notification 12/2017, entry 74',
  },
  training: {
    title: 'Why training lives inside the dashboard',
    body: 'Most people skip upfront tours. Short tasks done on the real screens, with a supervisor sign-off at 30, 60 and 90 days, work better.',
    source: 'Nielsen Norman Group; Front Office Rocks; Accountable HQ',
  },
  huddle: {
    title: 'Why a morning huddle',
    body: 'Ten minutes before the first patient: who is coming, who has alerts, who owes money, which lab work is due.',
    source: 'Dental office manager daily checklists',
  },
}
