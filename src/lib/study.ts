// Study sessions: what has been done, what was missed, and how to re-plan it.
// A session is an item of type study_block; when it is "hecha" its start/end
// hold the time really studied. Pure functions, no I/O.

import { isUpcoming, byStart } from "@/lib/agenda"
import { addMadridDays, madridDateKey, startOfMadridWeek } from "@/lib/dates"
import type { StudyMode } from "@/lib/practice"
import { planStudyBlocks, type ProposedBlock } from "@/lib/planner"
import type { StudyPrefs } from "@/lib/study-prefs"
import type { Item } from "@/lib/types"

const MINUTE = 60_000
/** How long the app keeps asking for the grade of an exam that has passed. */
export const GRADE_PENDING_DAYS = 21

export function blockMinutes(item: Pick<Item, "start_at" | "end_at">): number {
  if (!item.start_at || !item.end_at) return 0
  return Math.max(0, Math.round((Date.parse(item.end_at) - Date.parse(item.start_at)) / MINUTE))
}

function isExamBlock(item: Item, examId: string): boolean {
  return item.type === "study_block" && item.parent_item_id === examId
}

/** A planned session whose time went by without being done. */
export function isMissed(item: Item, now: Date): boolean {
  if (item.type !== "study_block" || item.status !== "pendiente" || !item.start_at || item.all_day) return false
  return Date.parse(item.end_at ?? item.start_at) < now.getTime()
}

export interface ExamProgress {
  done: number
  total: number
  missed: number
  /** Session to do next: the oldest pending one, so missed sessions come first. */
  nextBlockId: string | null
}

export function examProgress(items: readonly Item[], examId: string, now: Date): ExamProgress {
  const blocks = items.filter((i) => isExamBlock(i, examId)).sort(byStart)
  return {
    done: blocks.filter((b) => b.status === "hecha").length,
    total: blocks.length,
    missed: blocks.filter((b) => isMissed(b, now)).length,
    nextBlockId: blocks.find((b) => b.status === "pendiente")?.id ?? null,
  }
}

export interface StudyDay {
  key: string
  date: Date
  minutes: number
  bySubject: { subjectId: string | null; minutes: number }[]
}

/** Minutes really studied each day of the current week, Monday to Sunday. */
export function studyWeek(items: readonly Item[], now: Date): StudyDay[] {
  const monday = startOfMadridWeek(now)
  return Array.from({ length: 7 }, (_, i) => {
    const date = addMadridDays(monday, i)
    const key = madridDateKey(date)
    const totals = new Map<string | null, number>()
    for (const item of items) {
      if (item.type !== "study_block" || item.status !== "hecha" || !item.start_at) continue
      if (madridDateKey(item.start_at) !== key) continue
      totals.set(item.subject_id, (totals.get(item.subject_id) ?? 0) + blockMinutes(item))
    }
    const bySubject = [...totals].map(([subjectId, minutes]) => ({ subjectId, minutes })).filter((s) => s.minutes > 0)
    bySubject.sort((a, b) => (a.subjectId ?? "").localeCompare(b.subjectId ?? ""))
    return { key, date, minutes: bySubject.reduce((sum, s) => sum + s.minutes, 0), bySubject }
  })
}

/** Exams already taken and not ticked off: their grade is still missing. Latest first. */
export function examsWithoutGrade(items: readonly Item[], now: Date): Item[] {
  const oldest = addMadridDays(now, -GRADE_PENDING_DAYS).getTime()
  return items
    .filter(
      (i) => i.type === "exam" && i.status === "pendiente" && i.start_at && !isUpcoming(i, now) && Date.parse(i.start_at) >= oldest,
    )
    .sort((a, b) => byStart(b, a))
}

/** A planned session counts as done once at least half of it was studied. */
export function countsAsDone(plannedMinutes: number, studiedMinutes: number): boolean {
  return studiedMinutes * 2 >= plannedMinutes
}

export interface Replan {
  moves: (ProposedBlock & { id: string })[]
  creates: ProposedBlock[]
}

/** Finds new slots for the missed sessions of an exam and fills its plan up to the preferred number. */
export function replanExam(exam: Item & { start_at: string }, items: readonly Item[], prefs: StudyPrefs, now: Date): Replan {
  const missed = items.filter((i) => isExamBlock(i, exam.id) && isMissed(i, now)).sort(byStart)
  const missedIds = new Set(missed.map((m) => m.id))
  const rest = items.filter((i) => !missedIds.has(i.id))
  const kept = rest.filter((i) => isExamBlock(i, exam.id)).length
  const plan = planStudyBlocks(
    { id: exam.id, start_at: exam.start_at, all_day: exam.all_day },
    rest,
    { ...prefs, blocksPerExam: Math.max(prefs.blocksPerExam, kept + missed.length) },
    now,
  )
  return {
    moves: plan.blocks.slice(0, missed.length).map((slot, i) => ({ ...slot, id: missed[i].id })),
    creates: plan.blocks.slice(missed.length),
  }
}

// ---------------------------------------------------------------------------
// Timer
// ---------------------------------------------------------------------------

/** The session being timed. Kept in localStorage, so it survives a reload or a locked phone. */
export interface StudySession {
  /** Also the id of the saved row, so saving twice never duplicates it. */
  id: string
  blockId: string | null
  examId: string | null
  subjectId: string | null
  title: string
  mode: StudyMode
  /** Number of problems of a mock, 0 otherwise. */
  problems: number
  plannedMinutes: number
  startedAt: number
  pausedAt: number | null
  pausedMs: number
}

/** Time studied so far, without pauses and never more than planned. */
export function elapsedMs(session: StudySession, now: number): number {
  const raw = (session.pausedAt ?? now) - session.startedAt - session.pausedMs
  return Math.min(session.plannedMinutes * MINUTE, Math.max(0, raw))
}

export function isFinished(session: StudySession, now: number): boolean {
  return elapsedMs(session, now) >= session.plannedMinutes * MINUTE
}

export function togglePause(session: StudySession, now: number): StudySession {
  if (session.pausedAt === null) return { ...session, pausedAt: now }
  return { ...session, pausedMs: session.pausedMs + (now - session.pausedAt), pausedAt: null }
}

/** 1500000 -> "25:00", 3600000 -> "60:00". Rounds up so the clock starts at the full time. */
export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
}

/** 45 -> "45 min", 60 -> "1 h", 200 -> "3 h 20 min" */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}
