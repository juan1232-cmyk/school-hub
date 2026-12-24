import { describe, expect, it } from "vitest"

import { afterReview, dueMistakes, firstReview, mockGrade, reasonCounts, suggestMode, type Mistake } from "@/lib/practice"

// Wednesday 9 December 2026, 16:00 in Madrid.
const NOW = new Date("2026-12-09T15:00:00Z")
const mistake = (over: Partial<Mistake>): Mistake => ({
  id: "m", subject_id: "mates", title: "x", reason: "cuentas", streak: 0, due_on: "2026-12-09", created_at: "", ...over,
})

describe("review dates", () => {
  it("comes back in 2 days, then 4, and closes after two in a row", () => {
    expect(firstReview(NOW, null)).toBe("2026-12-11")
    expect(afterReview(0, true, NOW, null)).toEqual({ streak: 1, due_on: "2026-12-13" })
    expect(afterReview(1, true, NOW, null).streak).toBe(2)
  })
  it("starts again tomorrow when it fails", () => {
    expect(afterReview(1, false, NOW, null)).toEqual({ streak: 0, due_on: "2026-12-10" })
  })
  it("lands before the exam, but never on the same day", () => {
    expect(afterReview(0, true, NOW, "2026-12-12T09:00:00Z").due_on).toBe("2026-12-11")
    expect(firstReview(NOW, "2026-12-10T09:00:00Z")).toBe("2026-12-10")
  })
})

describe("dueMistakes", () => {
  it("returns open ones due by today, oldest first, optionally of one subject", () => {
    const all = [
      mistake({ id: "today" }),
      mistake({ id: "late", due_on: "2026-12-01" }),
      mistake({ id: "future", due_on: "2026-12-10" }),
      mistake({ id: "closed", streak: 2 }),
      mistake({ id: "other", subject_id: "fisica" }),
    ]
    expect(dueMistakes(all, NOW).map((m) => m.id)).toEqual(["late", "today", "other"])
    expect(dueMistakes(all, NOW, "fisica").map((m) => m.id)).toEqual(["other"])
  })
})

it("suggests redoing mistakes, then practice first and mocks after", () => {
  expect(suggestMode({ dueCount: 2, sessionsDone: 0 })).toBe("errores")
  expect(suggestMode({ dueCount: 0, sessionsDone: 0 })).toBe("ejercicios")
  expect(suggestMode({ dueCount: 0, sessionsDone: 1 })).toBe("simulacro")
})

it("grades a mock out of 10 and counts reasons", () => {
  expect(mockGrade({ problems: 5, correct: 3 })).toBe(6)
  expect(reasonCounts([mistake({}), mistake({ reason: "blanco" }), mistake({})])).toEqual([
    { reason: "cuentas", count: 2 },
    { reason: "blanco", count: 1 },
  ])
})
