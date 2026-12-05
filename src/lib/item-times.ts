// Conversions between what the forms/calendar send (Madrid wall time) and what
// the database stores (UTC instants). Pure functions.

import { addMadridDays, fromMadridWallTime, isDateKey, madridDateKey, madridTimeKey, toIso } from "@/lib/dates"
import type { ItemType } from "@/lib/types"

export interface ItemTimes {
  start_at: string | null
  end_at: string | null
  all_day: boolean
}

export interface WallTimeInput {
  date: string | null
  allDay: boolean
  startTime: string | null
  endTime: string | null
}

/** Form values (Madrid date + times) -> stored instants. */
export function wallTimeToTimes(input: WallTimeInput): ItemTimes {
  if (!input.date) return { start_at: null, end_at: null, all_day: false }
  if (input.allDay || !input.startTime) {
    return { start_at: toIso(fromMadridWallTime(input.date)), end_at: null, all_day: true }
  }
  const start = fromMadridWallTime(input.date, input.startTime)
  const end = input.endTime ? fromMadridWallTime(input.date, input.endTime) : null
  return { start_at: toIso(start), end_at: end && end > start ? toIso(end) : null, all_day: false }
}

/** Stored instants -> form values. */
export function timesToWallTime(times: ItemTimes): WallTimeInput {
  if (!times.start_at) return { date: null, allDay: false, startTime: null, endTime: null }
  if (times.all_day) return { date: madridDateKey(times.start_at), allDay: true, startTime: null, endTime: null }
  return {
    date: madridDateKey(times.start_at),
    allDay: false,
    startTime: madridTimeKey(times.start_at),
    endTime: times.end_at && madridDateKey(times.end_at) === madridDateKey(times.start_at) ? madridTimeKey(times.end_at) : null,
  }
}

export interface CalendarMove {
  allDay: boolean
  /** "yyyy-MM-dd" for all-day, ISO 8601 with offset otherwise (FullCalendar startStr). */
  start: string
  end: string | null
}

/** Types whose time is a deadline (a moment), not a block of time. */
export function isDeadlineType(type: ItemType): boolean {
  return type === "assignment" || type === "quiz"
}

/** A calendar drag/resize -> stored instants. */
export function moveToTimes(move: CalendarMove, item: { type: ItemType; end_at: string | null }): ItemTimes {
  if (move.allDay) {
    if (!isDateKey(move.start)) throw new Error("Fecha no válida")
    const start = fromMadridWallTime(move.start)
    let end: string | null = null
    // FullCalendar's all-day end is exclusive; a one-day event is stored without end.
    if (move.end && isDateKey(move.end)) {
      const endDate = fromMadridWallTime(move.end)
      if (endDate.getTime() > addMadridDays(start, 1).getTime()) end = toIso(endDate)
    }
    return { start_at: toIso(start), end_at: end, all_day: true }
  }
  const start = new Date(move.start)
  if (Number.isNaN(start.getTime())) throw new Error("Fecha no válida")
  let end: string | null = null
  // Deadlines stay moments: dragging moves the due time but never gives it a duration.
  if (move.end && !(isDeadlineType(item.type) && item.end_at === null)) {
    const endDate = new Date(move.end)
    if (!Number.isNaN(endDate.getTime()) && endDate > start) end = toIso(endDate)
  }
  return { start_at: toIso(start), end_at: end, all_day: false }
}

export function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b
  return new Date(a).getTime() === new Date(b).getTime()
}
