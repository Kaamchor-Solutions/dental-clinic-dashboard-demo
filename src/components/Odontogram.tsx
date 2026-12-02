import '../views/PatientRecord.css'

export type ToothMark = 'finding' | 'treated' | 'planned' | 'missing'

const MARK_META: Record<ToothMark, { symbol: string; label: string }> = {
  finding: { symbol: 'F', label: 'Finding' },
  treated: { symbol: 'T', label: 'Treated' },
  planned: { symbol: 'P', label: 'Planned' },
  missing: { symbol: 'X', label: 'Missing or extracted' },
}

// Viewed from in front of the patient: the patient's right side is on the left of the screen.
const QUADRANTS: { id: string; label: string; teeth: number[] }[][] = [
  [
    { id: 'UR', label: 'Upper right', teeth: [18, 17, 16, 15, 14, 13, 12, 11] },
    { id: 'UL', label: 'Upper left', teeth: [21, 22, 23, 24, 25, 26, 27, 28] },
  ],
  [
    { id: 'LR', label: 'Lower right', teeth: [48, 47, 46, 45, 44, 43, 42, 41] },
    { id: 'LL', label: 'Lower left', teeth: [31, 32, 33, 34, 35, 36, 37, 38] },
  ],
]

export function Odontogram({
  marks,
  selected,
  onSelect,
}: {
  marks: Record<string, ToothMark>
  selected: string | null
  onSelect: (tooth: string) => void
}) {
  return (
    <div className="odo">
      <p className="small muted odo-orient">Chart is drawn as you face the patient: the patient's right side is on the left of the screen. FDI numbering.</p>
      {QUADRANTS.map((row, i) => (
        <div key={i} className="odo-arch">
          {row.map(q => (
            <div key={q.id} className="odo-quad" role="group" aria-label={`${q.label} quadrant`}>
              <div className="odo-quad-label small">{q.label}</div>
              <div className="odo-teeth">
                {q.teeth.map(n => {
                  const t = String(n)
                  const mark = marks[t]
                  const meta = mark ? MARK_META[mark] : undefined
                  return (
                    <button
                      key={t}
                      type="button"
                      className={`odo-tooth${mark ? ` odo-${mark}` : ''}${selected === t ? ' odo-selected' : ''}`}
                      aria-pressed={selected === t}
                      aria-label={`Tooth ${t}${meta ? `, ${meta.label.toLowerCase()}` : ', no record'}`}
                      onClick={() => onSelect(t)}
                    >
                      <span className="odo-num">{t}</span>
                      <span className="odo-sym" aria-hidden="true">{meta ? meta.symbol : ' '}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
      <ul className="odo-legend small" aria-label="Chart legend">
        {(Object.keys(MARK_META) as ToothMark[]).map(k => (
          <li key={k}>
            <span className={`odo-key odo-${k}`} aria-hidden="true">{MARK_META[k].symbol}</span>
            {MARK_META[k].label}
          </li>
        ))}
        <li>
          <span className="odo-key" aria-hidden="true">&nbsp;</span>No record
        </li>
      </ul>
    </div>
  )
}
