import { describe, expect, it } from "vitest"

import { formatTime, madridDateKey } from "@/lib/dates"
import { busyInterval, planStudyBlocks, type PlannerItem } from "@/lib/planner"
import { DEFAULT_STUDY_PREFS, resolveStudyPrefs, type StudyPrefs } from "@/lib/study-prefs"

// Monday 7 December 2026, 09:00 in Madrid.
const NOW = new Date("2026-12-07T08:00:00Z")
// Exam on Monday 14 December 2026 at 10:00 Madrid.
const EXAM = { id: "exam-1", start_at: "2026-12-14T09:00:00.000Z", all_day: false }
const prefs: StudyPrefs = DEFAULT_STUDY_PREFS

function summary(blocks: { start: string; end: string }[]) {
  return blocks.map((b) => `${madridDateKey(b.start)} ${formatTime(b.start)}-${formatTime(b.end)}`)
}

describe("planStudyBlocks", () => {
  it("spreads 4 blocks of 45 min over the 6 days before the exam, inside preferred hours", () => {
    const plan = planStudyBlocks(EXAM, [], prefs, NOW)
    expect(plan.wanted).toBe(4)
    expect(summary(plan.blocks)).toEqual([
      "2026-12-08 17:00-17:45", // Tuesday
      "2026-12-10 17:00-17:45", // Thursday
      "2026-12-11 17:00-17:45", // Friday
      "2026-12-13 10:00-10:45", // Sunday (weekend window)
    ])
  })

  it("never places blocks in the past", () => {
    // Thursday 10 Dec, 17:20: today's window is partly gone.
    const now = new Date("2026-12-10T16:20:00Z")
    const plan = planStudyBlocks(EXAM, [], prefs, now)
    for (const b of plan.blocks) expect(new Date(b.start).getTime()).toBeGreaterThanOrEqual(now.getTime())
    expect(summary(plan.blocks)).toEqual([
      "2026-12-10 17:30-18:15",
      "2026-12-11 17:00-17:45",
      "2026-12-12 10:00-10:45",
      "2026-12-13 10:00-10:45",
    ])
  })

  it("avoids existing timed items, but not bare deadlines or all-day items", () => {
    const items: PlannerItem[] = [
      // Tuesday 17:00-18:00 football practice.
      { id: "a", type: "event", start_at: "2026-12-08T16:00:00.000Z", end_at: "2026-12-08T17:00:00.000Z", all_day: false },
      // Thursday 17:00 an event without end (counts as 1 hour).
      { id: "b", type: "event", start_at: "2026-12-10T16:00:00.000Z", end_at: null, all_day: false },
      // Friday 17:00 a deadline: not an activity, does not block.
      { id: "c", type: "assignment", start_at: "2026-12-11T16:00:00.000Z", end_at: null, all_day: false },
      // Sunday: all-day event does not block hours.
      { id: "d", type: "event", start_at: "2026-12-12T23:00:00.000Z", end_at: null, all_day: true },
    ]
    const plan = planStudyBlocks(EXAM, items, prefs, NOW)
    expect(summary(plan.blocks)).toEqual([
      "2026-12-08 18:00-18:45",
      "2026-12-10 18:00-18:45",
      "2026-12-11 17:00-17:45",
      "2026-12-13 10:00-10:45",
    ])
    for (const block of plan.blocks) {
      for (const item of items) {
        const busy = busyInterval(item)
        if (!busy) continue
        const s = new Date(block.start).getTime()
        const e = new Date(block.end).getTime()
        expect(s < busy.end && busy.start < e).toBe(false)
      }
    }
  })

  it("puts at most maxPerDay blocks on a day, separated by the break", () => {
    // Saturday 12 Dec 09:00: only Saturday and Sunday are left.
    const now = new Date("2026-12-12T08:00:00Z")
    const plan = planStudyBlocks(EXAM, [], prefs, now)
    expect(summary(plan.blocks)).toEqual([
      "2026-12-12 10:00-10:45",
      "2026-12-12 11:00-11:45",
      "2026-12-13 10:00-10:45",
      "2026-12-13 11:00-11:45",
    ])
    const perDay = new Map<string, number>()
    for (const b of plan.blocks) perDay.set(madridDateKey(b.start), (perDay.get(madridDateKey(b.start)) ?? 0) + 1)
    for (const n of perDay.values()) expect(n).toBeLessThanOrEqual(prefs.maxPerDay)
  })

  it("returns fewer blocks when there is no room", () => {
    // Sunday 13 Dec 12:20: only the end of Sunday's window remains -> nothing fits.
    const plan = planStudyBlocks(EXAM, [], prefs, new Date("2026-12-13T11:20:00Z"))
    expect(plan.blocks).toEqual([])
    expect(plan.examPast).toBe(false)

    // A single free day with maxPerDay 1.
    const onePerDay = { ...prefs, maxPerDay: 1 }
    const plan2 = planStudyBlocks(EXAM, [], onePerDay, new Date("2026-12-13T08:00:00Z"))
    expect(plan2.blocks).toHaveLength(1)
  })

  it("never plans on the exam day and refuses past exams", () => {
    const plan = planStudyBlocks(EXAM, [], prefs, NOW)
    for (const b of plan.blocks) expect(madridDateKey(b.start) < "2026-12-14").toBe(true)
    const past = planStudyBlocks(EXAM, [], prefs, new Date("2026-12-14T10:00:00Z"))
    expect(past).toMatchObject({ blocks: [], examPast: true })
  })

  it("handles all-day exams", () => {
    const allDay = { id: "exam-2", start_at: "2026-12-13T23:00:00.000Z", all_day: true } // 14 Dec, all day
    const plan = planStudyBlocks(allDay, [], prefs, NOW)
    expect(plan.blocks).toHaveLength(4)
    expect(plan.blocks.every((b) => madridDateKey(b.start) < "2026-12-14")).toBe(true)
  })

  it("only tops up to the preferred number when the exam already has blocks", () => {
    const existing: PlannerItem[] = [
      { id: "s1", type: "study_block", start_at: "2026-12-09T16:00:00.000Z", end_at: "2026-12-09T16:45:00.000Z", all_day: false, parent_item_id: "exam-1" },
      { id: "s2", type: "study_block", start_at: "2026-12-12T09:00:00.000Z", end_at: "2026-12-12T09:45:00.000Z", all_day: false, parent_item_id: "exam-1" },
    ]
    const plan = planStudyBlocks(EXAM, existing, prefs, NOW)
    expect(plan.existing).toBe(2)
    expect(plan.wanted).toBe(2)
    expect(plan.blocks).toHaveLength(2)
    // And they never collide with the existing blocks.
    expect(summary(plan.blocks)).not.toContain("2026-12-09 17:00-17:45")
  })

  it("is deterministic", () => {
    expect(planStudyBlocks(EXAM, [], prefs, NOW)).toEqual(planStudyBlocks(EXAM, [], prefs, NOW))
  })

  it("respects custom preferences", () => {
    const custom: StudyPrefs = {
      ...prefs,
      blocksPerExam: 2,
      blockMinutes: 60,
      daysBefore: 3,
      weekday: { start: "18:00", end: "21:00" },
    }
    const plan = planStudyBlocks(EXAM, [], custom, NOW)
    expect(summary(plan.blocks)).toEqual(["2026-12-11 18:00-19:00", "2026-12-13 10:00-11:00"])
  })
})

describe("resolveStudyPrefs", () => {
  it("falls back to defaults for missing or broken values", () => {
    expect(resolveStudyPrefs(null)).toEqual(DEFAULT_STUDY_PREFS)
    expect(resolveStudyPrefs({ blocksPerExam: 6 })).toEqual({ ...DEFAULT_STUDY_PREFS, blocksPerExam: 6 })
    expect(resolveStudyPrefs({ blocksPerExam: -1 })).toEqual(DEFAULT_STUDY_PREFS)
    expect(resolveStudyPrefs({ weekday: { start: "20:00", end: "17:00" } })).toEqual(DEFAULT_STUDY_PREFS)
  })
})
