import { describe, expect, it } from "vitest"

import { averageHistory, neededGrade, pickFocus, ringFraction } from "@/lib/grade-overview"

const g = (score: number, date: string, weight = 1) => ({ score, max_score: 10, weight, graded_at: date, created_at: date })

describe("grade overview", () => {
  it("picks the subject with the lowest average and skips ones without grades", () => {
    expect(pickFocus([{ id: "a", average: 7.5 }, { id: "b", average: null }, { id: "c", average: 5.6 }])?.id).toBe("c")
    expect(pickFocus([{ id: "a", average: null }])).toBeNull()
  })

  it("fills the ring up to the target", () => {
    expect(ringFraction(3.5)).toBeCloseTo(0.5)
    expect(ringFraction(9)).toBe(1)
    expect(ringFraction(null)).toBe(0)
  })

  it("computes the grade needed in the next exam", () => {
    const lengua = [g(6.2, "2026-11-18"), g(5, "2026-12-07")] // average 5.6, weight 2
    expect(neededGrade(lengua, 6)).toBe(6.8) // (6*3 - 5.6*2) = 6.8
    expect(neededGrade(lengua, 5)).toBe(3.8)
    expect(neededGrade(lengua, 9)).toBe("impossible")
    expect(neededGrade([g(9, "2026-11-01")], 4)).toBe("done")
    expect(neededGrade([], 7)).toBe(7)
  })

  it("builds the average line oldest first", () => {
    const h = averageHistory([g(5, "2026-12-07"), g(6.2, "2026-11-18")])
    expect(h.map((p) => p.average)).toEqual([6.2, 5.6])
  })
})
