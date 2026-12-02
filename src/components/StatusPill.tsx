import type { ReactNode } from 'react'

export type Tone = 'neutral' | 'red' | 'amber' | 'green' | 'blue' | 'violet' | 'brand' | 'solid-red'

export function StatusPill({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span className={`pill${tone === 'neutral' ? '' : ` pill-${tone}`}`} title={title}>
      {children}
    </span>
  )
}

/** Small "AI draft" marker for anything produced by the simulated AI and not yet reviewed by a human. */
export function AiTag({ children = 'AI draft' }: { children?: ReactNode }) {
  return <span className="ai-tag">{children}</span>
}

export function Thinking({ label = 'AI is working' }: { label?: string }) {
  return (
    <span className="row small" role="status" aria-live="polite" style={{ color: 'var(--violet)' }}>
      <span className="thinking" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {label}
    </span>
  )
}
