import { TZDate } from "@date-fns/tz"
import {
  addDays,
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  isValid,
  startOfDay,
  startOfWeek,
} from "date-fns"
import { es } from "date-fns/locale"

/** Every date in the app is shown and reasoned about in Madrid time. */
export const TIME_ZONE = "Europe/Madrid"

export type DateInput = Date | string | number

/** The same instant, but whose getters (getHours, getDate...) report Madrid wall time. */
export function inMadrid(date: DateInput): TZDate {
  const ms = typeof date === "string" ? new Date(date).getTime() : typeof date === "number" ? date : date.getTime()
  return new TZDate(ms, TIME_ZONE)
}

/** Converts any TZDate back to a plain Date (same instant). */
export function toPlainDate(date: Date): Date {
  return new Date(date.getTime())
}

export function toIso(date: Date): string {
  return toPlainDate(date).toISOString()
}

/** "2026-12-04" for the Madrid calendar day of the instant. */
export function madridDateKey(date: DateInput): string {
  return format(inMadrid(date), "yyyy-MM-dd")
}

/** "17:05" in Madrid time. */
export function madridTimeKey(date: DateInput): string {
  return format(inMadrid(date), "HH:mm")
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_KEY = /^([01]\d|2[0-3]):([0-5]\d)$/

export function isDateKey(value: string): boolean {
  const m = DATE_KEY.exec(value)
  if (!m) return false
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3])
}

export function isTimeKey(value: string): boolean {
  return TIME_KEY.test(value)
}

/**
 * Builds the instant for a Madrid wall-clock date and time.
 * fromMadridWallTime("2026-12-10", "17:00") -> 2026-12-10T16:00:00.000Z
 * Without a time it returns Madrid midnight of that day.
 */
export function fromMadridWallTime(dateKey: string, timeKey?: string | null): Date {
  const m = DATE_KEY.exec(dateKey)
  if (!m || !isDateKey(dateKey)) throw new Error(`Fecha no válida: ${dateKey}`)
  let hours = 0
  let minutes = 0
  if (timeKey) {
    const t = TIME_KEY.exec(timeKey)
    if (!t) throw new Error(`Hora no válida: ${timeKey}`)
    hours = Number(t[1])
    minutes = Number(t[2])
  }
  const tzDate = new TZDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hours, minutes, 0, 0, TIME_ZONE)
  return toPlainDate(tzDate)
}

/** Madrid midnight at the start of the instant's Madrid day. */
export function startOfMadridDay(date: DateInput): Date {
  return toPlainDate(startOfDay(inMadrid(date)))
}

/** Adds calendar days in Madrid time (DST-safe). */
export function addMadridDays(date: DateInput, days: number): Date {
  return toPlainDate(addDays(inMadrid(date), days))
}

/** Monday 00:00 (Madrid) of the week that contains the instant. */
export function startOfMadridWeek(date: DateInput): Date {
  return toPlainDate(startOfWeek(inMadrid(date), { weekStartsOn: 1 }))
}

/** Whole Madrid calendar days from `now` to `target` (0 = today, 1 = tomorrow, -1 = yesterday). */
export function calendarDaysUntil(target: DateInput, now: DateInput): number {
  return differenceInCalendarDays(inMadrid(target), inMadrid(now))
}

/** ISO day of week in Madrid: 1 = lunes ... 7 = domingo. */
export function madridIsoWeekday(date: DateInput): number {
  const day = inMadrid(date).getDay()
  return day === 0 ? 7 : day
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const d = new Date(value)
  return isValid(d) ? d : null
}

// ---------------------------------------------------------------------------
// Formatting (Spanish)
// ---------------------------------------------------------------------------

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "Jueves, 4 de diciembre" */
export function formatLongDay(date: DateInput): string {
  return capitalize(format(inMadrid(date), "EEEE, d 'de' MMMM", { locale: es }))
}

/** "jue 11 dic" */
export function formatShortDay(date: DateInput): string {
  return format(inMadrid(date), "EEE d MMM", { locale: es }).replace(/\./g, "")
}

/** "11 dic 2026" */
export function formatDayWithYear(date: DateInput): string {
  return format(inMadrid(date), "d MMM yyyy", { locale: es }).replace(/\./g, "")
}

/** "17:00" */
export function formatTime(date: DateInput): string {
  return format(inMadrid(date), "HH:mm")
}

/** "jue 11 dic, 17:00" or "jue 11 dic" for all-day items. */
export function formatWhen(start: DateInput, allDay: boolean): string {
  return allDay ? formatShortDay(start) : `${formatShortDay(start)}, ${formatTime(start)}`
}

/** "Hoy", "Mañana", "Faltan 4 días", "Ayer", "Hace 3 días" */
export function formatCountdown(days: number): string {
  if (days === 0) return "Hoy"
  if (days === 1) return "Mañana"
  if (days === -1) return "Ayer"
  if (days > 1) return `Faltan ${days} días`
  return `Hace ${Math.abs(days)} días`
}

/** "en 3 días", "hoy", "mañana", "ayer", "hace 2 días" (lowercase, for inline use). */
export function formatRelativeDays(days: number): string {
  if (days === 0) return "hoy"
  if (days === 1) return "mañana"
  if (days === -1) return "ayer"
  if (days > 1) return `en ${days} días`
  return `hace ${Math.abs(days)} días`
}

/** "hace un momento", "hace 5 min", "hace 2 h", "hace 3 días" */
export function formatAgo(date: DateInput, now: DateInput): string {
  const minutes = differenceInMinutes(inMadrid(now), inMadrid(date))
  if (minutes < 1) return "hace un momento"
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? "hace 1 día" : `hace ${days} días`
}

/** "Buenos días" / "Buenas tardes" / "Buenas noches" by Madrid hour. */
export function greeting(now: DateInput): string {
  const hour = inMadrid(now).getHours()
  if (hour >= 6 && hour < 14) return "Buenos días"
  if (hour >= 14 && hour < 21) return "Buenas tardes"
  return "Buenas noches"
}
