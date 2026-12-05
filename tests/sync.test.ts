import { beforeEach, describe, expect, it } from "vitest"

import { MoodleError } from "@/lib/moodle/errors"
import { runSync, type SyncDeps } from "@/lib/moodle/sync"

import { FakeMoodle, loadFixtures, type Fixtures } from "./support/fake-moodle"
import { MemoryStore } from "./support/memory-store"

const USER = "8f8a6c1e-3b0f-4d6a-9a52-6f1f6d7c2b11"
const OTHER_USER = "1d2c3b4a-5e6f-4a7b-8c9d-0e1f2a3b4c5d"
const NOW = new Date("2026-12-04T17:30:00Z") // Friday 18:30 in Madrid
const BASE = "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"

let store: MemoryStore
let fixtures: Fixtures
let moodle: FakeMoodle
let now: Date

function deps(): SyncDeps {
  return {
    store,
    createClient: () => moodle,
    decryptToken: (encrypted) => {
      if (encrypted !== "encrypted-token") throw new Error("bad ciphertext")
      return "plain-token"
    },
    now: () => now,
  }
}

beforeEach(() => {
  store = new MemoryStore()
  store.connections.set(USER, {
    user_id: USER,
    base_url: BASE,
    token_encrypted: "encrypted-token",
    moodle_user_id: null,
    needs_reconnect: false,
    last_sync_at: null,
    last_error: null,
    site_name: null,
    sync_started_at: null,
  })
  fixtures = loadFixtures()
  moodle = new FakeMoodle(fixtures, BASE)
  now = NOW
})

describe("runSync: first sync", () => {
  it("imports active courses as subjects, keeping Moodle data", async () => {
    const result = await runSync(USER, deps())
    expect(result.status).toBe("ok")

    expect(store.subjects).toHaveLength(2) // ended and hidden courses are skipped
    const mates = store.subjects.find((s) => s.moodle_course_id === 101)!
    expect(mates.name).toBe("Matemáticas Académicas 4º ESO") // HTML entities decoded
    expect(mates.moodle_name).toBe(mates.name)
    expect(mates.short_name).toBe("MAT4B")
    expect(mates.teacher).toBe("Ana García")
    expect(mates.moodle_url).toBe(`${BASE}course/view.php?id=101`)

    const lengua = store.subjects.find((s) => s.moodle_course_id === 102)!
    expect(lengua.short_name).toBeNull() // long Moodle short names are not used
    expect(lengua.teacher).toBe("Luis Pérez, Marta Ruiz")
    expect(lengua.color).not.toBe(mates.color) // each subject gets its own palette colour
  })

  it("imports assignments with their submission status", async () => {
    await runSync(USER, deps())
    const mates = store.subjects.find((s) => s.moodle_course_id === 101)!

    const a501 = store.item("assign:501")!
    expect(a501.type).toBe("assignment")
    expect(a501.status).toBe("pendiente")
    expect(a501.subject_id).toBe(mates.id)
    expect(a501.start_at).toBe("2026-12-10T22:59:00.000Z")
    expect(a501.url).toBe(`${BASE}mod/assign/view.php?id=9001`)
    expect(a501.description).toBe("Haz los ejercicios 1 a 10 del libro.\nSube una foto.")

    expect(store.item("assign:502")!.status).toBe("entregada")
    expect(store.item("assign:503")!.status).toBe("entregada")
    expect(store.item("assign:503")!.description).toBe("Comentario de «La Regenta»")
    const noDue = store.item("assign:504")!
    expect(noDue.start_at).toBeNull()
    expect(noDue.status).toBe("pendiente") // a draft is not submitted
  })

  it("imports quizzes: short windows as timed sittings, exams detected by title", async () => {
    await runSync(USER, deps())
    const exam = store.item("quiz:701")!
    expect(exam.type).toBe("exam")
    expect(exam.start_at).toBe("2026-12-14T09:00:00.000Z")
    expect(exam.end_at).toBe("2026-12-14T10:00:00.000Z")
    expect(exam.status).toBe("pendiente")

    const reading = store.item("quiz:702")!
    expect(reading.type).toBe("quiz")
    expect(reading.start_at).toBe("2026-12-20T22:59:00.000Z") // the close time is the deadline
    expect(reading.end_at).toBeNull()
    expect(reading.status).toBe("entregada") // finished attempt
  })

  it("imports calendar events without duplicating assignment and quiz events", async () => {
    await runSync(USER, deps())
    expect(store.item("event:801")).toBeUndefined()
    expect(store.item("event:806")).toBeUndefined()

    const exam = store.item("event:802")!
    expect(exam.type).toBe("exam")
    expect(exam.all_day).toBe(false)
    expect(exam.end_at).toBe("2026-12-15T09:00:00.000Z")
    expect(exam.subject_id).toBe(store.subjects.find((s) => s.moodle_course_id === 102)!.id)

    const trip = store.item("event:803")!
    expect(trip.type).toBe("event")
    expect(trip.all_day).toBe(true) // starts at Madrid midnight with no duration
    expect(trip.end_at).toBeNull()

    const userEvent = store.item("event:804")!
    expect(userEvent.subject_id).toBeNull()
    expect(userEvent.end_at).toBe("2026-12-09T17:30:00.000Z")

    const holidays = store.item("event:805")!
    expect(holidays.all_day).toBe(true)
    expect(holidays.subject_id).toBeNull() // site events have no course
    expect(holidays.end_at).toBe("2027-01-05T23:00:00.000Z") // 14 days later, exclusive

    expect(store.items).toHaveLength(10)
  })

  it("asks Moodle for events in a window around today", async () => {
    await runSync(USER, deps())
    const call = moodle.calls.find((c) => c.fn === "core_calendar_get_calendar_events")!
    const options = call.params.options as { timestart: number; timeend: number; userevents: boolean }
    expect(options.userevents).toBe(true)
    expect(options.timestart).toBe(Math.floor(new Date("2026-11-04T17:30:00Z").getTime() / 1000))
    expect((call.params.events as { courseids: number[] }).courseids).toEqual([101, 102])
  })

  it("imports real grades only (no totals, no empty grades) with weight 1", async () => {
    await runSync(USER, deps())
    expect(store.grades.map((g) => g.external_id).sort()).toEqual(["gradeitem:601", "gradeitem:602", "gradeitem:611"])
    const comentario = store.grades.find((g) => g.external_id === "gradeitem:611")!
    expect(comentario.score).toBe(14)
    expect(comentario.max_score).toBe(20)
    expect(comentario.weight).toBe(1)
    expect(comentario.graded_at).toBe("2026-11-20T10:00:00.000Z")
  })

  it("records the outcome on the connection and releases the lock", async () => {
    await runSync(USER, deps())
    const c = store.connections.get(USER)!
    expect(c.last_sync_at).toBe(NOW.toISOString())
    expect(c.last_error).toBeNull()
    expect(c.moodle_user_id).toBe(4242)
    expect(c.site_name).toBe("Aula Virtual IES Ejemplo")
    expect(c.sync_started_at).toBeNull()
  })
})

describe("runSync: re-sync", () => {
  it("creates no duplicates and writes nothing when Moodle did not change", async () => {
    await runSync(USER, deps())
    const before = JSON.stringify({ s: store.subjects, i: store.items, g: store.grades })
    now = new Date(NOW.getTime() + 30 * 60_000)
    const result = await runSync(USER, deps())
    expect(result.status).toBe("ok")
    if (result.status !== "ok") return
    expect(result.counts).toEqual({
      subjectsCreated: 0,
      subjectsUpdated: 0,
      itemsWritten: 0,
      itemsDeleted: 0,
      gradesWritten: 0,
      gradesDeleted: 0,
    })
    expect(JSON.stringify({ s: store.subjects, i: store.items, g: store.grades })).toBe(before)
  })

  it("never overwrites type, subject, status, title or time of an item the user edited", async () => {
    await runSync(USER, deps())
    const item = store.item("assign:501")!
    Object.assign(item, {
      user_edited: true,
      type: "exam",
      title: "Mi título",
      subject_id: null,
      status: "hecha",
      start_at: "2026-12-11T10:00:00.000Z",
    })
    // Moodle changes the name, due date and description, and the student submits.
    const a = fixtures.assignments.courses[0].assignments[0] as Record<string, unknown>
    a.name = "Tarea: ejercicios tema 4 (ampliada)"
    a.duedate = 1797000000
    a.intro = "Nuevas instrucciones"
    fixtures.submissionStatus["501"] = { lastattempt: { submission: { status: "submitted" } } }

    await runSync(USER, deps())
    const after = store.item("assign:501")!
    expect(after.type).toBe("exam")
    expect(after.title).toBe("Mi título")
    expect(after.subject_id).toBeNull()
    expect(after.status).toBe("hecha")
    expect(after.start_at).toBe("2026-12-11T10:00:00.000Z")
    expect(after.description).toBe("Nuevas instrucciones") // not protected
  })

  it("follows Moodle for items the user did not edit", async () => {
    await runSync(USER, deps())
    const a = fixtures.assignments.courses[0].assignments[0] as Record<string, unknown>
    a.name = "Tarea: ejercicios tema 4 (ampliada)"
    a.duedate = 1797000000
    await runSync(USER, deps())
    const after = store.item("assign:501")!
    expect(after.title).toBe("Tarea: ejercicios tema 4 (ampliada)")
    expect(after.start_at).toBe(new Date(1797000000 * 1000).toISOString())
  })

  it("keeps the student's own 'hecha' until Moodle says it was submitted", async () => {
    await runSync(USER, deps())
    store.item("assign:501")!.status = "hecha"
    await runSync(USER, deps())
    expect(store.item("assign:501")!.status).toBe("hecha")

    fixtures.submissionStatus["501"] = { lastattempt: { submission: { status: "submitted" } } }
    await runSync(USER, deps())
    expect(store.item("assign:501")!.status).toBe("entregada")

    // The teacher reopens the submission: back to pending.
    fixtures.submissionStatus["501"] = { lastattempt: { submission: { status: "reopened" } } }
    await runSync(USER, deps())
    expect(store.item("assign:501")!.status).toBe("pendiente")
  })

  it("keeps user renames and colours of subjects, but follows Moodle renames otherwise", async () => {
    await runSync(USER, deps())
    const mates = store.subjects.find((s) => s.moodle_course_id === 101)!
    mates.name = "Mates"
    mates.color = "#123456"
    const courses = fixtures.courses as { id: number; fullname: string }[]
    courses[0].fullname = "Matemáticas B 4º ESO"
    courses[1].fullname = "Lengua y Literatura 4º ESO"
    await runSync(USER, deps())

    const matesAfter = store.subjects.find((s) => s.moodle_course_id === 101)!
    expect(matesAfter.name).toBe("Mates")
    expect(matesAfter.color).toBe("#123456")
    expect(matesAfter.moodle_name).toBe("Matemáticas B 4º ESO")
    expect(store.subjects.find((s) => s.moodle_course_id === 102)!.name).toBe("Lengua y Literatura 4º ESO")
  })

  it("never changes a grade's weight chosen by the user", async () => {
    await runSync(USER, deps())
    store.grades.find((g) => g.external_id === "gradeitem:601")!.weight = 3
    const items = (fixtures.gradeItems["101"] as { usergrades: { gradeitems: { graderaw: number | null }[] }[] })
      .usergrades[0].gradeitems
    items[0].graderaw = 9
    await runSync(USER, deps())
    const g = store.grades.find((x) => x.external_id === "gradeitem:601")!
    expect(g.weight).toBe(3)
    expect(g.score).toBe(9)
  })
})

describe("runSync: removed in Moodle", () => {
  it("deletes items that disappeared from a fully listed course", async () => {
    await runSync(USER, deps())
    fixtures.assignments.courses[1].assignments = fixtures.assignments.courses[1].assignments.filter((a) => a.id !== 503)
    fixtures.calendarEvents.events = fixtures.calendarEvents.events.filter((e) => e.id !== 804)
    const result = await runSync(USER, deps())
    expect(result.status).toBe("ok")
    expect(store.item("assign:503")).toBeUndefined()
    expect(store.item("event:804")).toBeUndefined()
    expect(store.items).toHaveLength(8)
  })

  it("keeps removed items that the user edited or that have study blocks", async () => {
    await runSync(USER, deps())
    store.item("assign:503")!.user_edited = true
    const exam = store.item("event:802")!
    store.items.push({
      id: "5f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f",
      user_id: USER,
      source: "planner",
      external_id: null,
      title: "Estudiar: Examen de Lengua",
      type: "study_block",
      subject_id: exam.subject_id,
      start_at: "2026-12-10T16:00:00.000Z",
      end_at: "2026-12-10T16:45:00.000Z",
      all_day: false,
      description: null,
      url: null,
      status: "pendiente",
      user_edited: false,
      parent_item_id: exam.id,
    })
    fixtures.assignments.courses[1].assignments = []
    fixtures.calendarEvents.events = fixtures.calendarEvents.events.filter((e) => e.id !== 802)
    await runSync(USER, deps())
    expect(store.item("assign:503")).toBeDefined()
    expect(store.item("event:802")).toBeDefined()
    expect(store.items.some((i) => i.type === "study_block")).toBe(true)
    expect(store.item("assign:504")).toBeUndefined() // not edited, so it goes
  })

  it("does not delete anything from a course Moodle refused to list", async () => {
    await runSync(USER, deps())
    fixtures.assignments.courses = fixtures.assignments.courses.filter((c) => c.id !== 102)
    fixtures.assignments.warnings = [{ item: "course", itemid: 102, warningcode: "1", message: "No access rights in course context" }]
    await runSync(USER, deps())
    expect(store.item("assign:503")).toBeDefined()
    expect(store.item("assign:504")).toBeDefined()
  })

  it("keeps grades of courses whose grade report failed", async () => {
    await runSync(USER, deps())
    moodle.override = (fn, params) =>
      fn === "gradereport_user_get_grade_items" && params.courseid === 102
        ? new MoodleError("nopermissions", "Sorry, but you do not currently have permissions to do that")
        : undefined
    const result = await runSync(USER, deps())
    expect(result.status).toBe("partial")
    expect(store.grades.some((g) => g.external_id === "gradeitem:611")).toBe(true)
    expect(store.connections.get(USER)!.last_error).toContain("las notas")
  })
})

describe("runSync: errors and guards", () => {
  it("marks the connection for reconnecting when the token is invalid", async () => {
    moodle.override = (fn) =>
      fn === "core_webservice_get_site_info" ? new MoodleError("invalidtoken", "Invalid token - token expired") : undefined
    const result = await runSync(USER, deps())
    expect(result).toMatchObject({ status: "failed", needsReconnect: true })
    const c = store.connections.get(USER)!
    expect(c.needs_reconnect).toBe(true)
    expect(c.last_error).toBe("La sesión del aula virtual ha caducado. Vuelve a conectar.")
    expect(c.sync_started_at).toBeNull()
    expect(c.last_sync_at).toBeNull()
  })

  it("stops everything if the token dies in the middle of a sync", async () => {
    moodle.override = (fn) =>
      fn === "mod_assign_get_submission_status" ? new MoodleError("invalidtoken", "Invalid token") : undefined
    const result = await runSync(USER, deps())
    expect(result).toMatchObject({ status: "failed", needsReconnect: true })
  })

  it("skips users who need to reconnect, or are not connected", async () => {
    store.connections.get(USER)!.needs_reconnect = true
    expect(await runSync(USER, deps())).toEqual({ status: "skipped", reason: "needs_reconnect" })
    expect(await runSync(OTHER_USER, deps())).toEqual({ status: "skipped", reason: "not_connected" })
    expect(moodle.calls).toHaveLength(0)
  })

  it("does not run twice at the same time", async () => {
    store.connections.get(USER)!.sync_started_at = new Date(NOW.getTime() - 60_000).toISOString()
    expect(await runSync(USER, deps())).toEqual({ status: "skipped", reason: "in_progress" })
    // A lock older than 5 minutes is considered abandoned.
    store.connections.get(USER)!.sync_started_at = new Date(NOW.getTime() - 6 * 60_000).toISOString()
    expect((await runSync(USER, deps())).status).toBe("ok")
  })

  it("skips when the last sync is recent enough", async () => {
    store.connections.get(USER)!.last_sync_at = new Date(NOW.getTime() - 5 * 60_000).toISOString()
    expect(await runSync(USER, deps(), { minIntervalMs: 15 * 60_000 })).toEqual({ status: "skipped", reason: "fresh" })
    store.connections.get(USER)!.last_sync_at = new Date(NOW.getTime() - 20 * 60_000).toISOString()
    expect((await runSync(USER, deps(), { minIntervalMs: 15 * 60_000 })).status).toBe("ok")
  })

  it("reports a stored token that cannot be decrypted as needing reconnect", async () => {
    store.connections.get(USER)!.token_encrypted = "tampered"
    const result = await runSync(USER, deps())
    expect(result).toMatchObject({ status: "failed", needsReconnect: true })
    expect(moodle.calls).toHaveLength(0)
  })

  it("treats a disabled mobile service as fatal with a clear message", async () => {
    moodle.override = (fn) =>
      fn === "core_webservice_get_site_info" ? new MoodleError("servicenotavailable", "Web service is not available") : undefined
    const result = await runSync(USER, deps())
    expect(result).toMatchObject({
      status: "failed",
      message: expect.stringContaining("no permite el acceso por la app de Moodle"),
    })
  })

  it("does not call Moodle for course data when there are no active courses", async () => {
    fixtures.courses = []
    const result = await runSync(USER, deps())
    expect(result.status).toBe("ok")
    expect(moodle.count("mod_assign_get_assignments")).toBe(0) // an empty list would mean "all courses"
    expect(moodle.count("core_calendar_get_calendar_events")).toBe(1) // personal and site events still come
  })
})
