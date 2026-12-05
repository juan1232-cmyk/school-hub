// Grade maths. Every grade is converted to the Spanish 0-10 scale.

export interface GradeLike {
  score: number
  max_score: number
  weight: number
}

/** Score on a 0-10 scale. */
export function toTen(grade: Pick<GradeLike, "score" | "max_score">): number {
  const max = Number(grade.max_score)
  if (!(max > 0)) return 0
  return (Number(grade.score) / max) * 10
}

/**
 * Weighted average on a 0-10 scale: sum(weight x grade) / sum(weight).
 * Grades with weight 0 do not count. Returns null when nothing counts.
 */
export function weightedAverage(grades: readonly GradeLike[]): number | null {
  let total = 0
  let weights = 0
  for (const g of grades) {
    const w = Number(g.weight)
    if (!(w > 0) || !(Number(g.max_score) > 0)) continue
    total += toTen(g) * w
    weights += w
  }
  return weights > 0 ? total / weights : null
}

/** Plain mean of the subject averages that exist. */
export function overallAverage(subjectAverages: readonly (number | null)[]): number | null {
  const values = subjectAverages.filter((v): v is number => v !== null)
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}

const formatter = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 2 })
const formatterFixed = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "7,5" - Spanish decimal comma, up to 2 decimals. */
export function formatNumber(value: number): string {
  return formatter.format(value)
}

/** "7,45" - averages always with 2 decimals. */
export function formatAverage(value: number): string {
  return formatterFixed.format(Math.round(value * 100) / 100)
}

/** Parses "7,5" or "7.5" typed by the user. Returns NaN when invalid. */
export function parseDecimal(input: string): number {
  const text = input.trim().replace(",", ".")
  if (!/^-?\d+(\.\d+)?$/.test(text)) return Number.NaN
  return Number(text)
}

/** Colour band for a 0-10 grade: suspenso / aprobado / notable+. */
export function gradeBand(value: number): "fail" | "pass" | "good" {
  if (value < 5) return "fail"
  if (value < 7) return "pass"
  return "good"
}
