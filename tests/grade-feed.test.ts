import { describe, expect, it } from "vitest"

import { answer, buildFeed, formatDelta, neededScore, parseQuestion, weekChange, type AskSubject } from "@/lib/grade-feed"

const g = (id: string, subject_id: string, score: number, date: string, weight = 1) => ({
  id,
  subject_id,
  title: id,
  score,
  max_score: 10,
  weight,
  graded_at: date,
  created_at: date,
})

describe("grade feed", () => {
  const grades = [g("a", "mat", 6, "2026-12-01T10:00:00Z"), g("b", "fis", 8, "2026-12-03T10:00:00Z"), g("c", "mat", 8, "2026-12-08T10:00:00Z")]

  it("orders newest first and measures each grade's effect on the overall average", () => {
    const feed = buildFeed(grades)
    expect(feed.map((e) => e.grade.id)).toEqual(["c", "b", "a"])
    expect(feed[2].delta).toBeNull() // first grade ever
    expect(feed[1].delta).toBeCloseTo(1) // 6 -> (6+8)/2 = 7
    expect(feed[0].delta).toBeCloseTo(0.5) // 7 -> (7+8)/2 = 7.5
    expect(feed[0].dayKey).toBe("2026-12-08")
  })

  it("compares against the start of the Madrid week", () => {
    expect(weekChange(grades, new Date("2026-12-08T12:00:00Z"))).toBeCloseTo(0.5)
    expect(weekChange([grades[2]], new Date("2026-12-08T12:00:00Z"))).toBeNull()
  })

  it("formats deltas with sign", () => {
    expect(formatDelta(0.3)).toBe("+0,30")
    expect(formatDelta(-0.25)).toBe("−0,25")
    expect(formatDelta(0.001)).toBe("0,00")
  })
})

describe("pregúntale", () => {
  const subjects: AskSubject[] = [
    { id: "mat", name: "Matemáticas", average: 6, weightSum: 2, nextExam: { title: "Tema 5", when: "mar 15 dic" } },
    { id: "fis", name: "Física", average: 8, weightSum: 1, nextExam: null },
  ]

  it("understands typed questions", () => {
    expect(parseQuestion("¿Cuál es mi peor asignatura?", subjects)).toEqual({ kind: "worst" })
    expect(parseQuestion("como voy en fisica", subjects)).toEqual({ kind: "how", subjectId: "fis" })
    expect(parseQuestion("¿Qué me falta para un 7 en Mates?", subjects)).toEqual({ kind: "need", subjectId: "mat", target: 7 })
    expect(parseQuestion("hola", subjects)).toBeNull()
  })

  it("computes the grade needed in the next exam", () => {
    expect(neededScore(subjects[0], 7)).toBeCloseTo(9) // (7*3 - 6*2) / 1
    expect(answer({ kind: "need", subjectId: "mat", target: 7 }, subjects)).toContain("necesitas un 9,00")
    expect(answer({ kind: "need", subjectId: "mat", target: 9 }, subjects)).toContain("no llegas")
    expect(answer({ kind: "worst" }, subjects)).toContain("Matemáticas, con un 6,00. Próximo examen: Tema 5")
  })
})
