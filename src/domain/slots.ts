// Free-slot finder on the 10-minute grid, respecting clinic sessions, existing appointments and reserved blocks.
import { CLINIC } from './catalog'
import type { ReservedBlock, State } from './types'

export const GRID = 10
/** Default chair per dentist (each dentist mostly works one chair). */
export const CHAIR_OF: Record<string, 1 | 2> = { 'd-mehta': 1, 'd-shaikh': 2 }
export const DENTIST_OF_CHAIR: Record<1 | 2, string> = { 1: 'd-mehta', 2: 'd-shaikh' }

export interface Slot {
  date: string
  start: number
  chair: 1 | 2
  dentistId: string
  /** set when the slot sits inside a reserved block */
  reserved?: ReservedBlock['kind']
}

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1

export function isFree(s: State, date: string, chair: 1 | 2, start: number, minutes: number, ignoreAppointmentId?: string) {
  const end = start + minutes
  const inSession = CLINIC.sessions.some(x => start >= x.start && end <= x.end)
  if (!inSession) return false
  return !s.appointments.some(a => a.id !== ignoreAppointmentId && a.date === date && a.chair === chair && a.status !== 'cancelled' && overlaps(start, end, a.start, a.start + a.minutes))
}

export function reservedAt(s: State, date: string, chair: 1 | 2, start: number, minutes: number): ReservedBlock | undefined {
  return s.blocks.find(b => b.date === date && b.chair === chair && overlaps(start, start + minutes, b.start, b.start + b.minutes))
}

/**
 * Free slots on a date for a duration. By default reserved blocks are skipped unless `allowReserved`
 * matches the block kind (e.g. 'new-patient' when booking a first visit, 'emergency' for pain).
 * Past times on `state.today` are excluded.
 */
export function findFreeSlots(
  s: State,
  opts: { date: string; minutes: number; chair?: 1 | 2; dentistId?: string; allowReserved?: ReservedBlock['kind']; limit?: number },
): Slot[] {
  const chairs: (1 | 2)[] = opts.chair ? [opts.chair] : opts.dentistId ? [CHAIR_OF[opts.dentistId]] : [1, 2]
  const out: Slot[] = []
  for (const session of CLINIC.sessions) {
    for (let t = session.start; t + opts.minutes <= session.end; t += GRID) {
      if (opts.date === s.today && t < s.now) continue
      for (const chair of chairs) {
        if (!isFree(s, opts.date, chair, t, opts.minutes)) continue
        const block = reservedAt(s, opts.date, chair, t, opts.minutes)
        if (block && block.kind !== opts.allowReserved) continue
        out.push({ date: opts.date, start: t, chair, dentistId: DENTIST_OF_CHAIR[chair], reserved: block?.kind })
        if (opts.limit && out.length >= opts.limit) return out
      }
    }
  }
  return out
}
