import type { DateStr, DateTimeStr } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

export const toDateTime = (date: DateStr, minutes: number): DateTimeStr =>
  `${date}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

export const splitDateTime = (dt: DateTimeStr): { date: DateStr; minutes: number } => {
  const [date, t] = dt.split('T')
  const [h, m] = t.split(':').map(Number)
  return { date, minutes: h * 60 + m }
}

const toUTC = (date: DateStr) => {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
const fromUTC = (ms: number): DateStr => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export const addDays = (date: DateStr, days: number): DateStr => fromUTC(toUTC(date) + days * 86400000)

export const addHours = (dt: DateTimeStr, hours: number): DateTimeStr => {
  const { date, minutes } = splitDateTime(dt)
  const total = minutes + Math.round(hours * 60)
  const dayShift = Math.floor(total / 1440)
  return toDateTime(addDays(date, dayShift), ((total % 1440) + 1440) % 1440)
}

export const addMonths = (date: DateStr, months: number): DateStr => {
  const [y, m, d] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}-${pad(Math.min(d, 28))}`
}

export const daysBetween = (a: DateStr, b: DateStr) => Math.round((toUTC(b) - toUTC(a)) / 86400000)

export const hoursBetween = (a: DateTimeStr, b: DateTimeStr) => {
  const A = splitDateTime(a)
  const B = splitDateTime(b)
  return (daysBetween(A.date, B.date) * 1440 + (B.minutes - A.minutes)) / 60
}

/** '18:10' -> 6:10 pm */
export const fmtTime = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const h12 = ((h + 11) % 12) + 1
  return `${h12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const weekday = (date: DateStr) => DAYS[new Date(toUTC(date)).getUTCDay()]

/** '2026-10-26' -> 'Mon 26 Oct' (year added when not 2026) */
export const fmtDate = (date: DateStr, withDay = true) => {
  const [y, m, d] = date.split('-').map(Number)
  const base = `${d} ${MONTHS[m - 1]}${y !== 2026 ? ` ${y}` : ''}`
  return withDay ? `${weekday(date)} ${base}` : base
}

export const fmtDateTime = (dt: DateTimeStr) => {
  const { date, minutes } = splitDateTime(dt)
  return `${fmtDate(date)}, ${fmtTime(minutes)}`
}

/** Relative label against the demo clock, e.g. 'in 2 days', '3 hours ago' */
export const relative = (dt: DateTimeStr, now: DateTimeStr) => {
  const h = hoursBetween(now, dt)
  const abs = Math.abs(h)
  const unit = abs >= 48 ? `${Math.round(abs / 24)} days` : abs >= 1 ? `${Math.round(abs)} hours` : `${Math.max(1, Math.round(abs * 60))} min`
  return h >= 0 ? `in ${unit}` : `${unit} ago`
}

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

/** Mon..Sat of the week containing date */
export const weekDates = (date: DateStr): DateStr[] => {
  const dow = new Date(toUTC(date)).getUTCDay() // 0 Sun
  const monday = addDays(date, dow === 0 ? -6 : 1 - dow)
  return Array.from({ length: 6 }, (_, i) => addDays(monday, i))
}
