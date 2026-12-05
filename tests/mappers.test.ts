import { describe, expect, it } from "vitest"

import {
  eventDraft,
  isActiveCourse,
  mergeItem,
  mergeStatus,
  quizDraft,
  subjectPatch,
  type ExistingMoodleItem,
  type MoodleItemDraft,
} from "@/lib/moodle/mappers"
import { cleanName, decodeEntities, htmlToText } from "@/lib/moodle/text"

const BASE = "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"
const NOW = new Date("2026-12-04T17:30:00Z")

describe("text helpers", () => {
  it("decodes entities", () => {
    expect(decodeEntities("Matem&aacute;ticas 4&ordm; &amp; m&#225;s &#x41;")).toBe("Matemáticas 4º & más A")
    expect(decodeEntities("&unknown; stays")).toBe("&unknown; stays")
  })

  it("cleans names", () => {
    expect(cleanName("<span lang='es'>Lengua</span>  &nbsp;4º")).toBe("Lengua 4º")
    expect(cleanName(null)).toBe("")
  })

  it("turns HTML into readable text", () => {
    expect(htmlToText("<p>Uno</p><p>Dos<br>Tres</p><ul><li>a</li><li>b</li></ul>")).toBe("Uno\nDos\nTres\n- a\n- b")
    expect(htmlToText("<script>alert(1)</script>Hola")).toBe("Hola")
    expect(htmlToText("<p> </p>")).toBeNull()
    expect(htmlToText("x".repeat(3000))?.length).toBe(2000)
  })
})

describe("courses", () => {
  it("skips hidden, invisible and long-finished courses", () => {
    const base = { id: 1, shortname: "A", fullname: "A" }
    expect(isActiveCourse({ ...base, enddate: 0 }, NOW)).toBe(true)
    expect(isActiveCourse({ ...base, hidden: true }, NOW)).toBe(false)
    expect(isActiveCourse({ ...base, visible: 0 }, NOW)).toBe(false)
    expect(isActiveCourse({ ...base, enddate: Math.floor(Date.parse("2026-06-30") / 1000) }, NOW)).toBe(false)
    // Ended 10 days ago: still within the grace period.
    expect(isActiveCourse({ ...base, enddate: Math.floor(Date.parse("2026-11-24") / 1000) }, NOW)).toBe(true)
  })

  it("only renames subjects the user never renamed", () => {
    const existing = { id: "s", moodle_course_id: 1, name: "Old", moodle_name: "Old", teacher: null, moodle_url: "u", color: "#000000" }
    expect(subjectPatch(existing, "New", "u", null)).toEqual({ moodle_name: "New", name: "New" })
    expect(subjectPatch({ ...existing, name: "Mi nombre" }, "New", "u", null)).toEqual({ moodle_name: "New" })
    expect(subjectPatch(existing, "Old", "u", null)).toBeNull()
    expect(subjectPatch(existing, "Old", "u2", "Ana")).toEqual({ moodle_url: "u2", teacher: "Ana" })
  })
})

describe("quizzes", () => {
  it("uses only the open time when there is no close time", () => {
    const d = quizDraft({ id: 1, course: 1, coursemodule: 2, name: "Quiz", timeopen: 1797238800, timeclose: 0 }, BASE, null)
    expect(d.start_at).toBe("2026-12-14T09:00:00.000Z")
    expect(d.end_at).toBeNull()
  })

  it("has no date when Moodle gives none", () => {
    const d = quizDraft({ id: 1, course: 1, coursemodule: 2, name: "Quiz" }, BASE, null)
    expect(d.start_at).toBeNull()
  })
})

describe("events", () => {
  it("timed events keep their duration", () => {
    const d = eventDraft({ id: 1, name: "Reunión", timestart: 1797321600, timeduration: 1800, courseid: 5 }, BASE)
    expect(d.all_day).toBe(false)
    expect(d.end_at).toBe("2026-12-15T08:30:00.000Z")
    expect(d.courseId).toBe(5)
  })

  it("an event at Madrid midnight lasting exactly a day is all-day without end", () => {
    const d = eventDraft({ id: 1, name: "Fiesta", timestart: 1797894000, timeduration: 86400 }, BASE)
    expect(d.all_day).toBe(true)
    expect(d.end_at).toBeNull()
  })
})

describe("mergeItem", () => {
  const draft: MoodleItemDraft = {
    external_id: "assign:1",
    courseId: 1,
    title: "T",
    type: "assignment",
    start_at: "2026-12-10T22:59:00.000Z",
    end_at: null,
    all_day: false,
    description: null,
    url: "u",
    moodleDone: false,
  }
  const existing: ExistingMoodleItem = {
    id: "i",
    external_id: "assign:1",
    title: "T",
    type: "assignment",
    subject_id: "s",
    start_at: "2026-12-10T22:59:00+00:00", // as Postgres returns it
    end_at: null,
    all_day: false,
    description: null,
    url: "u",
    status: "pendiente",
    user_edited: false,
    has_children: false,
  }

  it("returns null when nothing changed (timestamps compared as instants)", () => {
    expect(mergeItem(existing, draft, "s")).toBeNull()
  })

  it("creates new items as pending or submitted", () => {
    expect(mergeItem(undefined, draft, "s")).toMatchObject({ status: "pendiente", user_edited: false, subject_id: "s" })
    expect(mergeItem(undefined, { ...draft, moodleDone: true }, "s")).toMatchObject({ status: "entregada" })
    expect(mergeItem(undefined, { ...draft, moodleDone: null }, "s")).toMatchObject({ status: "pendiente" })
  })

  it("status merging", () => {
    expect(mergeStatus("pendiente", true)).toBe("entregada")
    expect(mergeStatus("hecha", true)).toBe("entregada")
    expect(mergeStatus("hecha", false)).toBe("hecha")
    expect(mergeStatus("entregada", false)).toBe("pendiente")
    expect(mergeStatus("entregada", null)).toBe("entregada")
  })
})
