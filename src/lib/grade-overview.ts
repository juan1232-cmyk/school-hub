// Notas screen logic: which subject needs most help, the grade needed in the
// next exam, and how a subject's average moved over time.

import { toTen, weightedAverage, type GradeLike } from "@/lib/grades"

/** Target average every ring closes at. Fixed for now; later a user setting. */
export const GRADE_TARGET = 7

export interface SubjectSummary {
  id: string
  average: number | null
}

/** The subject furthest below its target (lowest average). Null when nothing has grades. */
export function pickFocus<T extends SubjectSummary>(subjects: readonly T[]): T | null {
  let best: T | null = null
  for (const s of subjects) {
    if (s.average === null) continue
    if (best === null || s.average < (best.average as number)) best = s
  }
  return best
}

/** How much of the ring is filled: 1 once the average reaches the target. */
export function ringFraction(average: number | null, target = GRADE_TARGET): number {
  if (average === null || target <= 0) return 0
  return Math.max(0, Math.min(1, average / target))
}

/** Sum of the weights that count towards the average. */
export function countedWeight(grades: readonly GradeLike[]): number {
  return grades.reduce((sum, g) => sum + (Number(g.weight) > 0 && Number(g.max_score) > 0 ? Number(g.weight) : 0), 0)
}

/**
 * Grade (0-10) needed in one new exam of `weight` so the average becomes `goal`.
 * Returns "done" when even a 0 keeps you at the goal, "impossible" when it needs more than 10.
 */
export function neededGrade(grades: readonly GradeLike[], goal: number, weight = 1): number | "done" | "impossible" {
  const avg = weightedAverage(grades)
  const w = countedWeight(grades)
  if (avg === null || w === 0) return goal
  const need = (goal * (w + weight) - avg * w) / weight
  if (need <= 0) return "done"
  if (need > 10) return "impossible"
  return Math.ceil(need * 10 - 1e-9) / 10
}

export interface DatedGrade extends GradeLike {
  graded_at: string | null
  created_at: string
}

/** Average after each grade, oldest first: the points of the "your average" line. */
export function averageHistory(grades: readonly DatedGrade[]): { at: string; average: number; score: number }[] {
  const ordered = [...grades].sort(
    (a, b) => Date.parse(a.graded_at ?? a.created_at) - Date.parse(b.graded_at ?? b.created_at),
  )
  const seen: GradeLike[] = []
  const out: { at: string; average: number; score: number }[] = []
  for (const g of ordered) {
    seen.push(g)
    const avg = weightedAverage(seen)
    if (avg !== null) out.push({ at: g.graded_at ?? g.created_at, average: avg, score: toTen(g) })
  }
  return out
}
