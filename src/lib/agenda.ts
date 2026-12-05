// Pure helpers that slice items into the views of Inicio and Tareas (Madrid time).

import { addMadridDays, calendarDaysUntil, madridDateKey, madridIsoWeekday, startOfMadridDay } from "@/lib/dates"
import { TASK_TYPES, type Item } from "@/lib/types"

export const OVERDUE_WINDOW_DAYS = 30

export function isTask(item: Item): boolean {
  return TASK_TYPES.includes(item.type)
}

/** An item is "upcoming" until its moment passes (all-day items until the day ends). */
export function isUpcoming(item: Item, now: Date): boolean {
  if (!item.start_at) return false
  if (item.all_day) return calendarDaysUntil(item.start_at, now) >= 0
  return new Date(item.start_at).getTime() >= now.getTime()
}

/** Pending tasks whose due moment passed in the last 30 days. */
export function isOverdue(item: Item, now: Date): boolean {
  if (!isTask(item) || item.status !== "pendiente" || !item.start_at) return false
  const due = new Date(item.start_at).getTime()
  const end = item.all_day ? addMadridDays(item.start_at, 1).getTime() : due
  return end < now.getTime() && due >= addMadridDays(now, -OVERDUE_WINDOW_DAYS).getTime()
}

export function byStart(a: Item, b: Item): number {
  const ta = a.start_at ? new Date(a.start_at).getTime() : Number.POSITIVE_INFINITY
  const tb = b.start_at ? new Date(b.start_at).getTime() : Number.POSITIVE_INFINITY
  if (ta !== tb) return ta - tb
  // All-day first on the same instant, then exams first.
  if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
  if (a.type !== b.type) return a.type === "exam" ? -1 : b.type === "exam" ? 1 : 0
  return a.title.localeCompare(b.title, "es")
}

/** Next exams that are not done, soonest first. */
export function nextExams(items: Item[], now: Date, limit = 3): Item[] {
  return items
    .filter((i) => i.type === "exam" && i.status !== "hecha" && isUpcoming(i, now))
    .sort(byStart)
    .slice(0, limit)
}

export function itemsOnDay(items: Item[], dayKey: string): Item[] {
  return items.filter((i) => i.start_at && madridDateKey(i.start_at) === dayKey).sort(byStart)
}

export interface DayGroup {
  key: string
  date: Date
  items: Item[]
}

/**
 * "Esta semana": from tomorrow to Sunday. On Saturday and Sunday the window
 * extends to the next Sunday so the section is never almost empty.
 */
export function weekWindow(now: Date): { start: Date; end: Date; extended: boolean } {
  const tomorrow = addMadridDays(startOfMadridDay(now), 1)
  const weekday = madridIsoWeekday(now)
  const extended = weekday >= 6
  const daysToSunday = 7 - weekday + (extended ? 7 : 0)
  return { start: tomorrow, end: addMadridDays(startOfMadridDay(now), daysToSunday + 1), extended }
}

export function groupByDay(items: Item[], start: Date, end: Date): DayGroup[] {
  const groups = new Map<string, DayGroup>()
  for (const item of [...items].sort(byStart)) {
    if (!item.start_at) continue
    const t = new Date(item.start_at).getTime()
    if (t < start.getTime() || t >= end.getTime()) continue
    const key = madridDateKey(item.start_at)
    const group = groups.get(key) ?? { key, date: startOfMadridDay(item.start_at), items: [] }
    group.items.push(item)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key))
}
