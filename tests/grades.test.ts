import { describe, expect, it } from "vitest"

import { formatAverage, formatNumber, gradeBand, overallAverage, parseDecimal, toTen, weightedAverage } from "@/lib/grades"

describe("grades", () => {
  it("converts to a 0-10 scale", () => {
    expect(toTen({ score: 14, max_score: 20 })).toBe(7)
    expect(toTen({ score: 8, max_score: 10 })).toBe(8)
    expect(toTen({ score: 5, max_score: 0 })).toBe(0)
  })

  it("computes the weighted average", () => {
    expect(
      weightedAverage([
        { score: 8, max_score: 10, weight: 1 },
        { score: 6, max_score: 10, weight: 3 },
      ]),
    ).toBeCloseTo(6.5)
    // Different scales are normalised first: 14/20 = 7, 9/10 = 9 -> (7*2 + 9*1)/3
    expect(
      weightedAverage([
        { score: 14, max_score: 20, weight: 2 },
        { score: 9, max_score: 10, weight: 1 },
      ]),
    ).toBeCloseTo(23 / 3)
  })

  it("ignores zero weights and returns null with nothing to average", () => {
    expect(weightedAverage([{ score: 2, max_score: 10, weight: 0 }, { score: 8, max_score: 10, weight: 1 }])).toBe(8)
    expect(weightedAverage([])).toBeNull()
    expect(weightedAverage([{ score: 2, max_score: 10, weight: 0 }])).toBeNull()
  })

  it("averages subject averages", () => {
    expect(overallAverage([8, null, 6])).toBe(7)
    expect(overallAverage([null])).toBeNull()
  })

  it("parses Spanish decimals", () => {
    expect(parseDecimal("7,5")).toBe(7.5)
    expect(parseDecimal("7.25")).toBe(7.25)
    expect(parseDecimal(" 10 ")).toBe(10)
    expect(parseDecimal("7,5,1")).toBeNaN()
    expect(parseDecimal("abc")).toBeNaN()
    expect(parseDecimal("")).toBeNaN()
  })

  it("formats with a decimal comma", () => {
    expect(formatNumber(7.5)).toBe("7,5")
    expect(formatAverage(6.666)).toBe("6,67")
    expect(formatAverage(7)).toBe("7,00")
  })

  it("bands grades", () => {
    expect(gradeBand(4.99)).toBe("fail")
    expect(gradeBand(5)).toBe("pass")
    expect(gradeBand(7)).toBe("good")
  })
})
