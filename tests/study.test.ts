import { describe, expect, it } from "vitest"

import { madridDateKey } from "@/lib/dates"
import {
  countsAsDone,
  elapsedMs,
  examProgress,
  examsWithoutGrade,
  formatClock,
  formatMinutes,
  isFinished,
  replanExam,
  studyWeek,
  togglePause,
  type StudySession,
} from "@/lib/study"
import { DEFAULT_STUDY_PREFS } from "@/lib/study-prefs"
import type { Item } from "@/lib/types"

// Wednesday 9 December 2026, 16:00 in Madrid.
const NOW = new Date("2026-12-09T15:00:00Z")

function item(over: Partial<Item>): Item {
  return {
    id: "x", user_id: "u", source: "planner", external_id: null, title: "x", type: "study_block", subject_id: null,
    start_at: null, end_at: null, all_day: false, description: null, url: null, status: "pendiente", user_edited: false,
    parent_item_id: null, created_at: "", updated_at: "", ...over,
  }
}
const exam = { ...item({ id: "exam", type: "exam" }), start_at: "2026-12-14T09:00:00Z" }
const block = (id: string, day: string, over: Partial<Item> = {}) =>
  item({ id, parent_item_id: "exam", start_at: `${day}T16:00:00Z`, end_at: `${day}T16:45:00Z`, ...over })

describe("examProgress", () => {
  it("counts done and missed sessions and offers the missed one first", () => {
    const items = [block("c", "2026-12-11"), block("a", "2026-12-07", { status: "hecha" }), block("b", "2026-12-08"), exam]
    expect(examProgress(items, "exam", NOW)).toEqual({ done: 1, total: 3, missed: 1, nextBlockId: "b" })
  })
  it("ignores other exams", () => {
    expect(examProgress([block("a", "2026-12-08", { parent_item_id: "other" })], "exam", NOW).total).toBe(0)
  })
})

describe("replanExam", () => {
  it("moves missed sessions to future slots and completes the plan without touching the rest", () => {
    const items = [exam, block("done", "2026-12-07", { status: "hecha" }), block("missed", "2026-12-08"), block("next", "2026-12-11")]
    const plan = replanExam(exam, items, DEFAULT_STUDY_PREFS, NOW)
    expect(plan.moves.map((m) => m.id)).toEqual(["missed"])
    expect(plan.creates).toHaveLength(1)
    for (const b of [...plan.moves, ...plan.creates]) {
      expect(Date.parse(b.start)).toBeGreaterThanOrEqual(NOW.getTime())
      expect(Date.parse(b.end)).toBeLessThanOrEqual(Date.parse(exam.start_at))
      expect(b.start).not.toBe("2026-12-11T16:00:00.000Z")
    }
  })
  it("moves every missed session even above the preferred number", () => {
    const items = [exam, ...["1", "2", "3", "4", "5"].map((id) => block(id, "2026-12-08"))]
    const plan = replanExam(exam, items, DEFAULT_STUDY_PREFS, NOW)
    expect(plan.moves).toHaveLength(5)
    expect(plan.creates).toHaveLength(0)
  })
  it("returns nothing once the exam has started", () => {
    expect(replanExam({ ...exam, start_at: "2026-12-09T14:00:00Z" }, [], DEFAULT_STUDY_PREFS, NOW)).toEqual({ moves: [], creates: [] })
  })
})

describe("studyWeek", () => {
  it("adds only finished sessions, by Madrid day and subject", () => {
    const week = studyWeek(
      [
        block("a", "2026-12-07", { status: "hecha", subject_id: "m" }),
        block("b", "2026-12-07", { status: "hecha", subject_id: "f" }),
        block("c", "2026-12-07"),
        // 00:15 on Tuesday in Madrid, still Monday in UTC.
        item({ status: "hecha", start_at: "2026-12-07T23:15:00Z", end_at: "2026-12-07T23:45:00Z" }),
        block("old", "2026-12-06", { status: "hecha" }),
      ],
      NOW,
    )
    expect(week.map((d) => d.minutes)).toEqual([90, 30, 0, 0, 0, 0, 0])
    expect(madridDateKey(week[0].date)).toBe("2026-12-07")
    expect(week[0].bySubject).toHaveLength(2)
  })
})

describe("examsWithoutGrade", () => {
  it("lists recent past exams that are still pending, latest first", () => {
    const past = (id: string, start_at: string, over: Partial<Item> = {}) => item({ id, type: "exam", start_at, ...over })
    const items = [
      past("old", "2026-11-10T09:00:00Z"),
      past("a", "2026-12-01T09:00:00Z"),
      past("b", "2026-12-09T09:00:00Z"),
      past("done", "2026-12-02T09:00:00Z", { status: "hecha" }),
      past("today", "2026-12-08T23:00:00Z", { all_day: true }),
      exam,
    ]
    expect(examsWithoutGrade(items, NOW).map((e) => e.id)).toEqual(["b", "a"])
  })
})

describe("timer", () => {
  const session: StudySession = {
    id: "s", blockId: null, examId: null, subjectId: null, title: "", mode: "ejercicios", problems: 0, plannedMinutes: 25, startedAt: 0, pausedAt: null, pausedMs: 0,
  }
  const min = 60_000
  it("does not count pauses", () => {
    const paused = togglePause(session, 10 * min)
    expect(elapsedMs(paused, 60 * min)).toBe(10 * min)
    const resumed = togglePause(paused, 60 * min)
    expect(elapsedMs(resumed, 65 * min)).toBe(15 * min)
    expect(isFinished(resumed, 75 * min)).toBe(true)
  })
  it("never counts more than planned after being left open", () => {
    expect(elapsedMs(session, 600 * min)).toBe(25 * min)
  })
  it("ticks a planned session off from half of it", () => {
    expect(countsAsDone(45, 23)).toBe(true)
    expect(countsAsDone(45, 22)).toBe(false)
  })
  it("formats times", () => {
    expect(formatClock(25 * min)).toBe("25:00")
    expect(formatClock(59_001)).toBe("01:00")
    expect(formatClock(0)).toBe("00:00")
    expect([0, 45, 60, 200].map(formatMinutes)).toEqual(["0 min", "45 min", "1 h", "3 h 20 min"])
  })
})
