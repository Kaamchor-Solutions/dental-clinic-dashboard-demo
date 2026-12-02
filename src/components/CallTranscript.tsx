import '../views/Calls.css'
import { patientById } from '../domain/selectors'
import { LANG_LABEL } from '../domain/i18n'
import { fmtDateTime } from '../domain/time'
import { useStore } from '../store'
import { StatusPill, type Tone } from './StatusPill'

const SPEAKER: Record<'ai' | 'patient' | 'staff', string> = { ai: 'AI caller', patient: 'Patient', staff: 'Clinic staff' }

const DISPOSITION_LABEL: Record<string, string> = {
  pending: 'Pending',
  reached: 'Reached',
  'no-answer': 'No answer',
  voicemail: 'Voicemail',
  declined: 'Declined',
  'wrong-number': 'Wrong number',
}
const FLAG_LABEL: Record<string, string> = { none: 'No flag', 'next-day': 'Next day', 'same-day': 'Same day', emergency: 'Emergency' }
const FLAG_TONE: Record<string, Tone> = { none: 'neutral', 'next-day': 'blue', 'same-day': 'amber', emergency: 'solid-red' }
const TREND_LABEL: Record<string, string> = { better: 'Better', same: 'Same', worse: 'Worse' }

/** Chat-style transcript on the left, recorded outcome on the right. */
export function CallTranscript({ callId }: { callId: string }) {
  const { state } = useStore()
  const call = state.calls.find(c => c.id === callId)
  if (!call) return <div className="empty">Call not found.</div>
  const patient = patientById(state, call.patientId)
  const attempted = call.disposition !== 'pending'
  return (
    <div className="call-transcript">
      <section aria-label="Transcript" className="call-transcript-chat">
        <h3>Transcript</h3>
        {call.transcript.length === 0 ? (
          <div className="empty">No conversation recorded</div>
        ) : (
          <ol className="chat" lang={call.lang}>
            {call.transcript.map((line, i) => (
              <li key={i} className={`bubble bubble-${line.speaker}`}>
                <span className="bubble-who">{SPEAKER[line.speaker]}</span>
                {line.text}
              </li>
            ))}
          </ol>
        )}
      </section>
      <section aria-label="Recorded outcome" className="call-transcript-outcome">
        <h3>Recorded outcome</h3>
        <dl className="outcome-list">
          <dt>Patient</dt>
          <dd>{patient?.name ?? call.patientId}</dd>
          <dt>Call time</dt>
          <dd>{fmtDateTime(call.scheduledAt)}</dd>
          <dt>Disposition</dt>
          <dd>{DISPOSITION_LABEL[call.disposition]}</dd>
          <dt>Attempt</dt>
          <dd>{call.attempt === 0 ? 'Not yet attempted' : `Attempt ${call.attempt}`}</dd>
          <dt>Recording disclosure</dt>
          <dd>{call.consentRecorded ? 'Recorded: patient told the call is recorded' : attempted ? 'Not recorded' : 'Not applicable yet'}</dd>
          <dt>Pain score</dt>
          <dd>{call.painScore !== undefined ? `${call.painScore} out of 10` : 'Not asked'}</dd>
          <dt>Trend</dt>
          <dd>{call.painTrend ? TREND_LABEL[call.painTrend] : 'Not recorded'}</dd>
          <dt>Symptoms</dt>
          <dd>{call.symptoms.length ? call.symptoms.join(', ') : 'None reported'}</dd>
          <dt>Medicines as prescribed</dt>
          <dd>{call.medsAdherent === undefined ? 'Not recorded' : call.medsAdherent ? 'Yes' : 'No'}</dd>
          <dt>Flag</dt>
          <dd>
            <StatusPill tone={FLAG_TONE[call.flag]}>{FLAG_LABEL[call.flag]}</StatusPill>
          </dd>
          <dt>Provider</dt>
          <dd>{call.provider}</dd>
          <dt>Language</dt>
          <dd lang={call.lang}>{LANG_LABEL[call.lang]}</dd>
          <dt>Summary</dt>
          <dd>{call.summary ?? 'No summary yet'}</dd>
          {call.resolved && call.resolution && (
            <>
              <dt>Resolution</dt>
              <dd>
                {call.resolution}
                {call.resolvedBy && <span className="muted"> ({call.resolvedBy})</span>}
              </dd>
            </>
          )}
        </dl>
      </section>
    </div>
  )
}
