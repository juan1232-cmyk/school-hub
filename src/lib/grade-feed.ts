// Notas screen logic: the "movimientos" feed (each grade with how much it moved
// the overall average) and the rule-based answers of "Pregúntale".

import { madridDateKey, startOfMadridWeek } from "@/lib/dates"
import { formatAverage, overallAverage, toTen, weightedAverage, type GradeLike } from "@/lib/grades"

export interface FeedGrade extends GradeLike {
  id: string
  subject_id: string
  title: string
  graded_at: string | null
  created_at: string
}

export interface FeedEntry<G extends FeedGrade = FeedGrade> {
  grade: G
  /** Score on the 0-10 scale. */
  ten: number
  /** Overall average after this grade minus before it. Null for the very first grade. */
  delta: number | null
  /** Madrid calendar day, "2026-12-08". */
  dayKey: string
}

/** When a grade happened: graded_at, or when it was added if Moodle gave no date. */
export function gradeTime(g: Pick<FeedGrade, "graded_at" | "created_at">): number {
  return new Date(g.graded_at ?? g.created_at).getTime()
}

function overallOf(bySubject: Map<string, GradeLike[]>): number | null {
  return overallAverage([...bySubject.values()].map((list) => weightedAverage(list)))
}

/** Feed entries newest first, each with its effect on the overall average. */
export function buildFeed<G extends FeedGrade>(grades: readonly G[]): FeedEntry<G>[] {
  const ordered = [...grades].sort((a, b) => gradeTime(a) - gradeTime(b) || a.id.localeCompare(b.id))
  const bySubject = new Map<string, GradeLike[]>()
  const out: FeedEntry<G>[] = []
  for (const grade of ordered) {
    const before = overallOf(bySubject)
    bySubject.set(grade.subject_id, [...(bySubject.get(grade.subject_id) ?? []), grade])
    const after = overallOf(bySubject)
    out.push({
      grade,
      ten: toTen(grade),
      delta: before === null || after === null ? null : after - before,
      dayKey: madridDateKey(new Date(gradeTime(grade))),
    })
  }
  return out.reverse()
}

/** Overall average now minus at the start of this week (Monday, Madrid). Null if nothing to compare. */
export function weekChange(grades: readonly FeedGrade[], now: Date): number | null {
  const weekStart = startOfMadridWeek(now).getTime()
  const group = (list: readonly FeedGrade[]) => {
    const map = new Map<string, GradeLike[]>()
    for (const g of list) map.set(g.subject_id, [...(map.get(g.subject_id) ?? []), g])
    return overallOf(map)
  }
  const before = group(grades.filter((g) => gradeTime(g) < weekStart))
  const nowAvg = group(grades)
  if (before === null || nowAvg === null) return null
  return nowAvg - before
}

/** "+0,30" / "−0,25" / "0,00" with a real minus sign. */
export function formatDelta(delta: number): string {
  const rounded = Math.round(delta * 100) / 100
  if (rounded === 0) return "0,00"
  return (rounded > 0 ? "+" : "−") + formatAverage(Math.abs(rounded))
}

// ---------------------------------------------------------------------------
// Pregúntale
// ---------------------------------------------------------------------------

export interface AskSubject {
  id: string
  name: string
  average: number | null
  /** Sum of weights of the grades that count, so a new grade's share is known. */
  weightSum: number
  /** Next exam of this subject, if any. */
  nextExam: { title: string; when: string } | null
}

export type Question =
  | { kind: "worst" }
  | { kind: "best" }
  | { kind: "how"; subjectId: string }
  | { kind: "need"; subjectId: string; target: number }

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")

/** Reads a typed question. Returns null when it doesn't match anything we can answer. */
export function parseQuestion(text: string, subjects: readonly AskSubject[]): Question | null {
  const q = normalize(text)
  // "mates" finds "Matemáticas", "fisica" finds "Física": match on the first 4 letters of a word.
  const words = q.split(/[^a-z0-9]+/).filter((w) => w.length >= 4)
  const subject = subjects.find((s) => {
    const name = normalize(s.name)
    return q.includes(name) || words.some((w) => name.startsWith(w.slice(0, 4)))
  })
  const target = q.match(/\b(10|[1-9])([.,]\d)?\b/)
  if (subject && target && /(falta|necesit|sacar|para un)/.test(q)) {
    return { kind: "need", subjectId: subject.id, target: Number(target[0].replace(",", ".")) }
  }
  if (subject) return { kind: "how", subjectId: subject.id }
  if (/(peor|flojo|floja|baja|suspens)/.test(q)) return { kind: "worst" }
  if (/(mejor|alta)/.test(q)) return { kind: "best" }
  return null
}

/** Grade needed in one new exam (weight 1) so the subject average reaches `target`. */
export function neededScore(subject: Pick<AskSubject, "average" | "weightSum">, target: number, weight = 1): number {
  if (subject.average === null || subject.weightSum <= 0) return target
  return (target * (subject.weightSum + weight) - subject.average * subject.weightSum) / weight
}

export function answer(question: Question, subjects: readonly AskSubject[]): string {
  const graded = subjects.filter((s): s is AskSubject & { average: number } => s.average !== null)
  if (question.kind === "worst" || question.kind === "best") {
    if (!graded.length) return "Todavía no tienes notas."
    const sorted = [...graded].sort((a, b) => a.average - b.average)
    const s = question.kind === "worst" ? sorted[0] : sorted[sorted.length - 1]
    const label = question.kind === "worst" ? "Tu peor asignatura es" : "Tu mejor asignatura es"
    return `${label} ${s.name}, con un ${formatAverage(s.average)}.${examLine(s)}`
  }
  const s = subjects.find((x) => x.id === question.subjectId)
  if (!s) return "No encuentro esa asignatura."
  if (question.kind === "how") {
    if (s.average === null) return `Aún no tienes notas en ${s.name}.${examLine(s)}`
    return `En ${s.name} llevas un ${formatAverage(s.average)}.${examLine(s)}`
  }
  const need = neededScore(s, question.target)
  const goal = formatAverage(question.target)
  if (s.average === null) return `Es tu primera nota en ${s.name}: necesitas un ${goal}.`
  if (need <= 0) return `Ya tienes más de un ${goal} en ${s.name} aunque saques un 0 en el próximo examen.`
  if (need > 10) return `Con un solo examen no llegas a un ${goal} en ${s.name}: harían falta ${formatAverage(need)} puntos.`
  return `Para llegar a un ${goal} en ${s.name} necesitas un ${formatAverage(need)} en el próximo examen.${examLine(s)}`
}

function examLine(s: AskSubject): string {
  return s.nextExam ? ` Próximo examen: ${s.nextExam.title}, ${s.nextExam.when}.` : ""
}

/** The three suggested questions, built from the student's own subjects. */
export function suggestions(subjects: readonly AskSubject[]): { label: string; question: Question }[] {
  const out: { label: string; question: Question }[] = [{ label: "¿Cuál es mi peor asignatura?", question: { kind: "worst" } }]
  const graded = subjects.filter((s) => s.average !== null)
  const first = graded[0] ?? subjects[0]
  if (first) out.push({ label: `¿Cómo voy en ${first.name}?`, question: { kind: "how", subjectId: first.id } })
  const lowest = [...graded].sort((a, b) => (a.average ?? 0) - (b.average ?? 0))[0]
  if (lowest) {
    const target = Math.min(10, Math.floor(lowest.average ?? 0) + 1)
    out.push({ label: `¿Qué me falta para un ${target} en ${lowest.name}?`, question: { kind: "need", subjectId: lowest.id, target } })
  }
  return out
}
