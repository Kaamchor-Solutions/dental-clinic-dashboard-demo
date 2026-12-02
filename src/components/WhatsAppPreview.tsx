import { CLINIC } from '../domain/catalog'
import { LANG_LABEL, message, type MessageKind, type MessageVars } from '../domain/i18n'
import type { Lang } from '../domain/types'
import { useStore } from '../store'

/** EN / हिंदी / मराठी switch for patient-facing message previews. Uses the shared previewLang. */
export function LangToggle({ value, onChange }: { value?: Lang; onChange?: (l: Lang) => void }) {
  const { state, dispatch } = useStore()
  const current = value ?? state.previewLang
  const set = onChange ?? ((l: Lang) => dispatch({ type: 'SET_PREVIEW_LANG', lang: l }))
  return (
    <div className="segmented" role="group" aria-label="Message language">
      {(Object.keys(LANG_LABEL) as Lang[]).map(l => (
        <button key={l} type="button" aria-pressed={current === l} onClick={() => set(l)} lang={l}>
          {LANG_LABEL[l]}
        </button>
      ))}
    </div>
  )
}

/**
 * Phone-style preview of a WhatsApp message as the patient receives it.
 * `messages` lets you show a short thread (e.g. message + patient reply).
 */
export function WhatsAppPreview({
  kind,
  vars,
  lang,
  extra,
  showToggle = true,
  time = '11:42',
  buttonLabel,
}: {
  kind: MessageKind
  vars: MessageVars
  lang?: Lang
  extra?: { text: string; out?: boolean; time?: string }[]
  showToggle?: boolean
  time?: string
  buttonLabel?: string
}) {
  const { state } = useStore()
  const l = lang ?? state.previewLang
  const text = message(kind, l, { clinic: CLINIC.name, ...vars })
  return (
    <div className="stack-sm" style={{ alignItems: 'flex-start' }}>
      {showToggle && <LangToggle />}
      <div className="wa-phone" aria-label="WhatsApp message preview">
        <div className="wa-head">
          <span className="avatar" aria-hidden="true">SS</span>
          <div>
            <div style={{ fontWeight: 600 }}>{CLINIC.name}</div>
            <div style={{ fontSize: 11, opacity: 0.8 }}>Business account</div>
          </div>
        </div>
        <div className="wa-body">
          <div className="wa-msg" lang={l}>
            {text}
            {buttonLabel && <span className="wa-btn">{buttonLabel}</span>}
            <div className="meta">{time}</div>
          </div>
          {extra?.map((m, i) => (
            <div key={i} className={`wa-msg${m.out ? ' out' : ''}`}>
              {m.text}
              <div className="meta">{m.time ?? time}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
