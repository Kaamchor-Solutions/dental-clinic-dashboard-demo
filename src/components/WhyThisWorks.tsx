import { Info, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { WHY } from '../domain/catalog'

/**
 * Small (i) button that opens a 2-3 sentence, sourced explanation from catalog.WHY.
 * Usage: <WhyThisWorks id="postopCalls" />
 */
export function WhyThisWorks({ id, label = 'Why' }: { id: keyof typeof WHY | string; label?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const popId = useId()
  const item = WHY[id]
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  if (!item) return null
  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" className="why-btn" aria-expanded={open} aria-controls={popId} onClick={() => setOpen(o => !o)} aria-label={`${label}: ${item.title}`}>
        <Info size={14} aria-hidden="true" />
        {label}
      </button>
      {open && (
        <div id={popId} role="dialog" aria-label={item.title} className="why-pop" style={{ top: '100%', left: 0, marginTop: 4 }}>
          <div className="row-between">
            <h3>{item.title}</h3>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}>
              <X size={14} />
            </button>
          </div>
          <p>{item.body}</p>
          <p className="src">Source: {item.source}</p>
        </div>
      )}
    </span>
  )
}
