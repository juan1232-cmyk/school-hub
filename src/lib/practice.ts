// Exam practice: mock exams and the mistakes that come back days later. Pure functions.
//
// A mistake is due 2 days after it was made. Redone well, it returns 4 days
// later; well twice in a row closes it. Failed again, it returns the next day.
// Whenever there is an exam ahead, the review lands before the exam day.

import { addMadridDays, calendarDaysUntil, madridDateKey } from "@/lib/dates"

export const MISTAKE_REASONS = ["blanco", "no_sabia", "cuentas", "tiempo"] as const
export type MistakeReason = (typeof MISTAKE_REASONS)[number]

export const STREAK_TO_CLOSE = 2

export interface Mistake {
  id: string
  subject_id: string
  title: string
  reason: MistakeReason
  streak: number
  /** "yyyy-MM-dd", Madrid day. */
  due_on: string
  created_at: string
}

export interface MockExam {
  id: string
  subject_id: string
  exam_id: string | null
  problems: number
  correct: number
  taken_at: string
}

export type StudyMode = "ejercicios" | "errores" | "simulacro"

function dueIn(days: number, now: Date, examAt: string | null): string {
  const untilExam = examAt ? calendarDaysUntil(examAt, now) : null
  // At least tomorrow: redoing it the same day only proves short-term memory.
  const capped = untilExam !== null && untilExam > 0 ? Math.max(1, Math.min(days, untilExam - 1)) : days
  return madridDateKey(addMadridDays(now, capped))
}

export function firstReview(now: Date, examAt: string | null): string {
  return dueIn(2, now, examAt)
}

export function afterReview(streak: number, solved: boolean, now: Date, examAt: string | null): { streak: number; due_on: string } {
  if (!solved) return { streak: 0, due_on: dueIn(1, now, examAt) }
  return { streak: Math.min(STREAK_TO_CLOSE, streak + 1), due_on: dueIn(4, now, examAt) }
}

export function isOpen(mistake: Mistake): boolean {
  return mistake.streak < STREAK_TO_CLOSE
}

export function dueMistakes<T extends Mistake>(mistakes: readonly T[], now: Date, subjectId?: string | null): T[] {
  const today = madridDateKey(now)
  return mistakes
    .filter((m) => isOpen(m) && m.due_on <= today && (subjectId === undefined || m.subject_id === subjectId))
    .sort((a, b) => a.due_on.localeCompare(b.due_on) || a.created_at.localeCompare(b.created_at))
}

/** 0-10 grade of a mock. */
export function mockGrade(mock: Pick<MockExam, "problems" | "correct">): number {
  return mock.problems > 0 ? (mock.correct / mock.problems) * 10 : 0
}

/** The kind of session that helps most now: redo what is due, practise first, then mocks. */
export function suggestMode({ dueCount, sessionsDone }: { dueCount: number; sessionsDone: number }): StudyMode {
  if (dueCount > 0) return "errores"
  return sessionsDone === 0 ? "ejercicios" : "simulacro"
}

export function reasonCounts(mistakes: readonly Pick<Mistake, "reason">[]): { reason: MistakeReason; count: number }[] {
  return MISTAKE_REASONS.map((reason) => ({ reason, count: mistakes.filter((m) => m.reason === reason).length }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count)
}
