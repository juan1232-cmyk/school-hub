// Study planner: proposes study blocks before an exam. Pure function, no I/O.
//
// Rules:
// - blocks go on the `daysBefore` days before the exam day (never on the exam day),
// - inside the preferred hours (weekday / weekend windows, Madrid time),
// - never overlapping existing timed items (deadlines without duration do not block time),
// - at most `maxPerDay` blocks per day, separated by `breakMinutes`,
// - never in the past,
// - spread across the available days first, then doubled up starting closest to the exam.

import { addMadridDays, fromMadridWallTime, madridDateKey, madridIsoWeekday, startOfMadridDay, toIso } from "@/lib/dates"
import type { StudyPrefs } from "@/lib/study-prefs"
import type { ItemType } from "@/lib/types"

const SLOT_STEP_MINUTES = 15
const DEFAULT_EVENT_MINUTES = 60
const MINUTE = 60_000

export interface PlannerExam {
  id: string
  start_at: string
  all_day: boolean
}

export interface PlannerItem {
  id: string
  type: ItemType
  start_at: string | null
  end_at: string | null
  all_day: boolean
  parent_item_id?: string | null
}

export interface ProposedBlock {
  start: string
  end: string
}

export interface StudyPlan {
  blocks: ProposedBlock[]
  /** How many blocks the plan tried to place (preference minus blocks the exam already has). */
  wanted: number
  /** Blocks this exam already had before planning. */
  existing: number
  examPast: boolean
}

interface Interval {
  start: number
  end: number
}

/** Time actually occupied by an item, or null if it does not block time. */
export function busyInterval(item: PlannerItem): Interval | null {
  if (!item.start_at || item.all_day) return null
  const start = new Date(item.start_at).getTime()
  if (item.end_at) {
    const end = new Date(item.end_at).getTime()
    return end > start ? { start, end } : null
  }
  // A bare deadline ("entrega a las 23:59") is a moment, not an activity.
  if (item.type === "assignment" || item.type === "quiz") return null
  return { start, end: start + DEFAULT_EVENT_MINUTES * MINUTE }
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}

interface Day {
  key: string
  windowStart: number
  windowEnd: number
  placed: Interval[]
}

export function planStudyBlocks(
  exam: PlannerExam,
  existingItems: readonly PlannerItem[],
  prefs: StudyPrefs,
  now: Date,
): StudyPlan {
  const examStart = new Date(exam.start_at).getTime()
  const examDay = startOfMadridDay(exam.start_at)
  const existing = existingItems.filter((i) => i.parent_item_id === exam.id && i.type === "study_block").length
  const wanted = Math.max(0, prefs.blocksPerExam - existing)
  const examMoment = exam.all_day ? examDay.getTime() : examStart
  if (examMoment <= now.getTime()) return { blocks: [], wanted, existing, examPast: true }
  if (wanted === 0) return { blocks: [], wanted, existing, examPast: false }

  const blockMs = prefs.blockMinutes * MINUTE
  const breakMs = prefs.breakMinutes * MINUTE
  const nowMs = now.getTime()
  const busy = existingItems
    .filter((i) => i.id !== exam.id)
    .map(busyInterval)
    .filter((i): i is Interval => i !== null)

  // Candidate days, earliest first.
  const days: Day[] = []
  for (let k = prefs.daysBefore; k >= 1; k--) {
    const dayStart = addMadridDays(examDay, -k)
    const key = madridDateKey(dayStart)
    const window = madridIsoWeekday(dayStart) <= 5 ? prefs.weekday : prefs.weekend
    const windowStart = fromMadridWallTime(key, window.start).getTime()
    const windowEnd = fromMadridWallTime(key, window.end).getTime()
    if (windowEnd <= nowMs) continue
    days.push({ key, windowStart, windowEnd, placed: [] })
  }

  const firstFreeSlot = (day: Day): Interval | null => {
    for (let t = day.windowStart; t + blockMs <= day.windowEnd; t += SLOT_STEP_MINUTES * MINUTE) {
      if (t < nowMs) continue
      const slot = { start: t, end: t + blockMs }
      if (t + blockMs > examStart) continue
      if (busy.some((b) => overlaps(slot, b))) continue
      const padded = { start: slot.start - breakMs, end: slot.end + breakMs }
      if (day.placed.some((p) => overlaps(padded, p))) continue
      return slot
    }
    return null
  }

  let placedCount = 0
  const place = (day: Day): boolean => {
    if (day.placed.length >= prefs.maxPerDay) return false
    const slot = firstFreeSlot(day)
    if (!slot) return false
    day.placed.push(slot)
    placedCount++
    return true
  }

  // Pass 1: one block per day, spread evenly over the days that have room.
  const usable = days.filter((d) => firstFreeSlot(d) !== null)
  if (usable.length <= wanted) {
    for (const d of usable) place(d)
  } else if (wanted === 1) {
    place(usable[usable.length - 1])
  } else {
    const picks = new Set<number>()
    for (let i = 0; i < wanted; i++) picks.add(Math.round((i * (usable.length - 1)) / (wanted - 1)))
    for (const index of picks) place(usable[index])
  }

  // Pass 2: add more blocks per day, starting with the days closest to the exam.
  while (placedCount < wanted) {
    let progress = false
    for (let i = days.length - 1; i >= 0 && placedCount < wanted; i--) {
      if (place(days[i])) progress = true
    }
    if (!progress) break
  }

  const blocks = days
    .flatMap((d) => d.placed)
    .sort((a, b) => a.start - b.start)
    .map((s) => ({ start: toIso(new Date(s.start)), end: toIso(new Date(s.end)) }))
  return { blocks, wanted, existing, examPast: false }
}
