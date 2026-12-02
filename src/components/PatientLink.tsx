import { AlertTriangle } from 'lucide-react'
import { patientById } from '../domain/selectors'
import { useStore } from '../store'

/** Clickable patient name that opens the patient record. Shows a red triangle if the patient has alerts. */
export function PatientLink({ id, showAlert = true }: { id: string; showAlert?: boolean }) {
  const { state, openPatient } = useStore()
  const p = patientById(state, id)
  if (!p) return <span>{id}</span>
  return (
    <button
      type="button"
      className="btn-ghost"
      style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', color: 'var(--text)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, textAlign: 'left' }}
      onClick={e => {
        e.stopPropagation()
        openPatient(p.id)
      }}
    >
      {p.name}
      {showAlert && p.alerts.length > 0 && <AlertTriangle size={13} color="var(--red)" aria-label={`${p.alerts.length} medical alerts`} />}
    </button>
  )
}
