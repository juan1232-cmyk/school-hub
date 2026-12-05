import { describe, expect, it } from "vitest"

import {
  addMadridDays,
  calendarDaysUntil,
  formatCountdown,
  formatLongDay,
  formatShortDay,
  formatTime,
  fromMadridWallTime,
  greeting,
  isDateKey,
  madridDateKey,
  madridIsoWeekday,
  startOfMadridDay,
  startOfMadridWeek,
} from "@/lib/dates"

describe("dates in Europe/Madrid regardless of the machine timezone", () => {
  it("runs the suite outside Madrid on purpose", () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(300) // America/New_York
  })

  it("converts Madrid wall time to instants, across DST", () => {
    expect(fromMadridWallTime("2026-12-10", "17:00").toISOString()).toBe("2026-12-10T16:00:00.000Z") // CET +1
    expect(fromMadridWallTime("2026-06-10", "17:00").toISOString()).toBe("2026-06-10T15:00:00.000Z") // CEST +2
    expect(fromMadridWallTime("2026-12-10").toISOString()).toBe("2026-12-09T23:00:00.000Z")
  })

  it("rejects impossible dates", () => {
    expect(isDateKey("2026-02-30")).toBe(false)
    expect(isDateKey("2026-02-28")).toBe(true)
    expect(() => fromMadridWallTime("2026-13-01")).toThrow()
    expect(() => fromMadridWallTime("2026-12-01", "25:00")).toThrow()
  })

  it("finds the Madrid calendar day of an instant", () => {
    // 23:30 UTC on the 4th is already the 5th in Madrid.
    expect(madridDateKey("2026-12-04T23:30:00Z")).toBe("2026-12-05")
    expect(startOfMadridDay("2026-12-04T23:30:00Z").toISOString()).toBe("2026-12-04T23:00:00.000Z")
  })

  it("counts calendar days, not 24h periods", () => {
    const now = new Date("2026-12-04T22:30:00Z") // 23:30 Friday in Madrid
    expect(calendarDaysUntil("2026-12-04T23:15:00Z", now)).toBe(1) // 00:15 Saturday
    expect(calendarDaysUntil("2026-12-08T08:00:00Z", now)).toBe(4)
    expect(calendarDaysUntil("2026-12-03T08:00:00Z", now)).toBe(-1)
  })

  it("adds days across the DST change", () => {
    // 28 March 2027 is the spring-forward day.
    expect(addMadridDays("2027-03-27T23:00:00Z", 1).toISOString()).toBe("2027-03-28T22:00:00.000Z")
  })

  it("weeks start on Monday", () => {
    expect(startOfMadridWeek("2026-12-06T12:00:00Z").toISOString()).toBe("2026-11-29T23:00:00.000Z")
    expect(madridIsoWeekday("2026-12-06T12:00:00Z")).toBe(7)
    expect(madridIsoWeekday("2026-12-07T12:00:00Z")).toBe(1)
  })

  it("formats in Spanish", () => {
    expect(formatLongDay("2026-12-04T12:00:00Z")).toBe("Viernes, 4 de diciembre")
    expect(formatShortDay("2026-12-10T12:00:00Z")).toBe("jue 10 dic")
    expect(formatTime("2026-12-10T22:59:00Z")).toBe("23:59")
    expect(formatCountdown(0)).toBe("Hoy")
    expect(formatCountdown(1)).toBe("Mañana")
    expect(formatCountdown(4)).toBe("Faltan 4 días")
    expect(greeting("2026-12-04T17:30:00Z")).toBe("Buenas tardes")
    expect(greeting("2026-12-04T08:30:00Z")).toBe("Buenos días")
  })
})
