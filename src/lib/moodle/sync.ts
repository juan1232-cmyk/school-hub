// Orchestrates one synchronisation: Moodle -> subjects, items and grades.
// All storage goes through the SyncStore interface so the logic can be tested
// with an in-memory store and recorded Moodle responses.

import { es } from "@/lib/i18n/es"
import { nextPaletteColor } from "@/lib/colors"
import { addMadridDays, toIso } from "@/lib/dates"
import type { MoodleClient } from "@/lib/moodle/client"
import { MoodleError, isMoodleError, moodleErrorMessage } from "@/lib/moodle/errors"
import {
  assignmentDraft,
  courseName,
  courseShortName,
  courseUrl,
  eventDraft,
  gradeDrafts,
  isActiveCourse,
  isDuplicateModuleEvent,
  mergeGrade,
  mergeItem,
  quizDraft,
  subjectPatch,
  type ExistingMoodleGrade,
  type ExistingMoodleItem,
  type ExistingSubject,
  type MoodleGradeDraft,
  type MoodleGradeRow,
  type MoodleItemDraft,
  type MoodleItemRow,
  type SubjectPatch,
} from "@/lib/moodle/mappers"
import { cleanName } from "@/lib/moodle/text"
import type {
  AssignmentsResponse,
  CalendarEventsResponse,
  CoursesByFieldResponse,
  EnrolledCourse,
  GradeItemsResponse,
  QuizAttemptsResponse,
  QuizzesResponse,
  SiteInfo,
  SubmissionStatusResponse,
} from "@/lib/moodle/types"

export const EVENTS_PAST_DAYS = 30
export const EVENTS_FUTURE_DAYS = 180
/** Submission/attempt status is re-checked for items due after this many days ago. */
export const STATUS_RECHECK_DAYS = 45
/** Upper bound of per-item status calls in one sync (keeps it within serverless time limits). */
export const MAX_STATUS_CHECKS = 150
/** A lock older than this is considered abandoned (crashed run). */
export const LOCK_STALE_MS = 5 * 60 * 1000
const CONCURRENCY = 6

export interface SyncConnection {
  user_id: string
  base_url: string
  token_encrypted: string
  moodle_user_id: number | null
  needs_reconnect: boolean
  last_sync_at: string | null
}

export interface NewSubjectRow {
  name: string
  short_name: string | null
  color: string
  moodle_course_id: number
  moodle_name: string
  moodle_url: string
  teacher: string | null
}

export interface ConnectionUpdate {
  last_sync_at?: string
  last_error: string | null
  needs_reconnect: boolean
  moodle_user_id?: number
  site_name?: string
}

export interface SyncStore {
  getConnection(userId: string): Promise<SyncConnection | null>
  /** Atomically marks a sync as running. Returns false if another run holds a fresh lock. */
  acquireLock(userId: string, now: Date, staleBefore: Date): Promise<boolean>
  /** Clears the lock and records the outcome. */
  finish(userId: string, update: ConnectionUpdate): Promise<void>
  listSubjects(userId: string): Promise<ExistingSubject[]>
  insertSubjects(userId: string, rows: NewSubjectRow[]): Promise<ExistingSubject[]>
  updateSubject(userId: string, id: string, patch: SubjectPatch): Promise<void>
  listMoodleItems(userId: string): Promise<ExistingMoodleItem[]>
  upsertItems(userId: string, rows: MoodleItemRow[]): Promise<void>
  deleteItems(userId: string, ids: string[]): Promise<void>
  listMoodleGrades(userId: string): Promise<ExistingMoodleGrade[]>
  upsertGrades(userId: string, rows: MoodleGradeRow[]): Promise<void>
  deleteGrades(userId: string, ids: string[]): Promise<void>
}

export interface SyncDeps {
  store: SyncStore
  createClient: (baseUrl: string, token: string) => MoodleClient
  decryptToken: (encrypted: string) => string
  now?: () => Date
}

export interface SyncOptions {
  /** Skip when the last successful sync is more recent than this. */
  minIntervalMs?: number
}

export type SyncSkipReason = "not_connected" | "needs_reconnect" | "in_progress" | "fresh"

export interface SyncCounts {
  subjectsCreated: number
  subjectsUpdated: number
  itemsWritten: number
  itemsDeleted: number
  gradesWritten: number
  gradesDeleted: number
}

export type SyncResult =
  | { status: "ok"; counts: SyncCounts; warnings: string[] }
  | { status: "partial"; counts: SyncCounts; warnings: string[]; message: string }
  | { status: "skipped"; reason: SyncSkipReason }
  | { status: "failed"; message: string; needsReconnect: boolean }

type WarningPart = keyof typeof es.ajustes.moodle.warnings.parts

async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

/** Any invalid token stops the whole run: nothing else will work either. */
function rethrowIfFatal(error: unknown): void {
  if (isMoodleError(error) && (error.kind === "invalid_token" || error.kind === "service_disabled")) throw error
}

function emptyCounts(): SyncCounts {
  return { subjectsCreated: 0, subjectsUpdated: 0, itemsWritten: 0, itemsDeleted: 0, gradesWritten: 0, gradesDeleted: 0 }
}

export async function runSync(userId: string, deps: SyncDeps, options: SyncOptions = {}): Promise<SyncResult> {
  const now = deps.now?.() ?? new Date()
  const { store } = deps

  const connection = await store.getConnection(userId)
  if (!connection) return { status: "skipped", reason: "not_connected" }
  if (connection.needs_reconnect) return { status: "skipped", reason: "needs_reconnect" }
  if (options.minIntervalMs && connection.last_sync_at) {
    const age = now.getTime() - new Date(connection.last_sync_at).getTime()
    if (age >= 0 && age < options.minIntervalMs) return { status: "skipped", reason: "fresh" }
  }

  const locked = await store.acquireLock(userId, now, new Date(now.getTime() - LOCK_STALE_MS))
  if (!locked) return { status: "skipped", reason: "in_progress" }

  try {
    let token: string
    try {
      token = deps.decryptToken(connection.token_encrypted)
    } catch {
      const message = es.ajustes.moodle.errors.invalidToken
      await store.finish(userId, { last_error: message, needs_reconnect: true })
      return { status: "failed", message, needsReconnect: true }
    }
    const client = deps.createClient(connection.base_url, token)
    const result = await syncWithClient(userId, connection, client, store, now)
    const warningText = result.warnings.length
      ? es.ajustes.moodle.warnings.partial(
          result.warnings.map((w) => es.ajustes.moodle.warnings.parts[w as WarningPart] ?? w).join(", "),
        )
      : null
    await store.finish(userId, {
      last_sync_at: toIso(now),
      last_error: warningText,
      needs_reconnect: false,
      moodle_user_id: result.siteInfo.userid,
      site_name: cleanName(result.siteInfo.sitename) || undefined,
    })
    return warningText
      ? { status: "partial", counts: result.counts, warnings: result.warnings, message: warningText }
      : { status: "ok", counts: result.counts, warnings: [] }
  } catch (error) {
    const needsReconnect = isMoodleError(error) && error.kind === "invalid_token"
    const message = isMoodleError(error) ? moodleErrorMessage(error) : es.sync.failed
    // Only the error text is logged: never the token or any request parameter.
    console.error("[sync] failed:", isMoodleError(error) ? `${error.code} ${error.message}` : error instanceof Error ? error.message : "unknown")
    await store.finish(userId, { last_error: message, needs_reconnect: needsReconnect })
    return { status: "failed", message, needsReconnect }
  }
}

interface SyncRunResult {
  siteInfo: SiteInfo
  counts: SyncCounts
  warnings: WarningPart[]
}

async function syncWithClient(
  userId: string,
  connection: SyncConnection,
  client: MoodleClient,
  store: SyncStore,
  now: Date,
): Promise<SyncRunResult> {
  const warnings = new Set<WarningPart>()
  const counts = emptyCounts()
  const baseUrl = connection.base_url

  // 1. Who am I? (also validates the token)
  const siteInfo = await client.call<SiteInfo>("core_webservice_get_site_info")
  if (!siteInfo || typeof siteInfo.userid !== "number") {
    throw new MoodleError("invalidresponse", "Respuesta inesperada", "invalid_response")
  }
  const moodleUserId = siteInfo.userid

  // 2. Courses -> subjects
  const allCourses = await client.call<EnrolledCourse[]>("core_enrol_get_users_courses", { userid: moodleUserId })
  if (!Array.isArray(allCourses)) throw new MoodleError("invalidresponse", "Respuesta inesperada", "invalid_response")
  const courses = allCourses.filter((c) => isActiveCourse(c, now))
  const courseIds = courses.map((c) => c.id)

  let teachers = new Map<number, string>()
  if (courseIds.length) {
    try {
      const byField = await client.call<CoursesByFieldResponse>("core_course_get_courses_by_field", {
        field: "ids",
        value: courseIds.join(","),
      })
      teachers = new Map(
        (byField?.courses ?? []).map((c) => [
          c.id,
          (c.contacts ?? [])
            .map((p) => cleanName(p.fullname))
            .filter(Boolean)
            .join(", ")
            .slice(0, 200),
        ]),
      )
    } catch (error) {
      rethrowIfFatal(error)
      warnings.add("teachers")
    }
  }

  const subjects = await store.listSubjects(userId)
  const subjectByCourse = new Map<number, ExistingSubject>()
  for (const s of subjects) if (s.moodle_course_id !== null) subjectByCourse.set(Number(s.moodle_course_id), s)

  const usedColors = subjects.map((s) => s.color)
  const newSubjects: NewSubjectRow[] = []
  for (const course of courses) {
    const name = courseName(course)
    const url = courseUrl(baseUrl, course.id)
    const teacher = teachers.get(course.id) || null
    const existing = subjectByCourse.get(course.id)
    if (existing) {
      const patch = subjectPatch(existing, name, url, teacher)
      if (patch) {
        await store.updateSubject(userId, existing.id, patch)
        counts.subjectsUpdated++
      }
    } else {
      const color = nextPaletteColor([...usedColors, ...newSubjects.map((s) => s.color)])
      newSubjects.push({
        name,
        short_name: courseShortName(course),
        color,
        moodle_course_id: course.id,
        moodle_name: name,
        moodle_url: url,
        teacher,
      })
    }
  }
  if (newSubjects.length) {
    const inserted = await store.insertSubjects(userId, newSubjects)
    for (const s of inserted) if (s.moodle_course_id !== null) subjectByCourse.set(Number(s.moodle_course_id), s)
    counts.subjectsCreated += inserted.length
  }
  const subjectIdForCourse = (courseId: number | null): string | null =>
    courseId === null ? null : (subjectByCourse.get(courseId)?.id ?? null)
  const courseForSubject = new Map<string, number>()
  for (const [courseId, s] of subjectByCourse) courseForSubject.set(s.id, courseId)

  // 3. Items
  const existingItems = await store.listMoodleItems(userId)
  const existingByExternal = new Map(existingItems.map((i) => [i.external_id, i]))
  const recheckFrom = addMadridDays(now, -STATUS_RECHECK_DAYS).getTime()
  let statusBudget = MAX_STATUS_CHECKS
  const shouldCheckStatus = (externalId: string, dueSeconds: number): boolean => {
    if (statusBudget <= 0) return false
    const existing = existingByExternal.get(externalId)
    const relevant = !existing || dueSeconds === 0 || dueSeconds * 1000 >= recheckFrom
    // Once submitted, an old item does not need checking again.
    if (!relevant || (existing?.status === "entregada" && dueSeconds * 1000 < now.getTime())) return false
    statusBudget--
    return true
  }

  const drafts: MoodleItemDraft[] = []
  /** Courses whose assignments/quizzes were fully listed; only those may be pruned. */
  const assignCourses = new Set<number>()
  const quizCourses = new Set<number>()
  let eventsComplete = false

  if (courseIds.length) {
    // 3a. Assignments + submission status
    try {
      const response = await client.call<AssignmentsResponse>("mod_assign_get_assignments", { courseids: courseIds })
      const assignments = (response?.courses ?? []).flatMap((c) => {
        assignCourses.add(c.id)
        return c.assignments ?? []
      })
      for (const w of response?.warnings ?? []) if (w.itemid) assignCourses.delete(w.itemid)
      const statuses = await mapLimit(assignments, CONCURRENCY, async (a) => {
        if (!shouldCheckStatus(`assign:${a.id}`, a.duedate ?? 0)) return null
        try {
          const s = await client.call<SubmissionStatusResponse>("mod_assign_get_submission_status", { assignid: a.id })
          const attempt = s?.lastattempt
          if (!attempt) return false
          return attempt.submission?.status === "submitted" || attempt.teamsubmission?.status === "submitted"
        } catch (error) {
          rethrowIfFatal(error)
          warnings.add("submissions")
          return null
        }
      })
      assignments.forEach((a, i) => drafts.push(assignmentDraft(a, baseUrl, statuses[i])))
    } catch (error) {
      rethrowIfFatal(error)
      warnings.add("assignments")
    }

    // 3b. Quizzes + finished attempts
    try {
      const response = await client.call<QuizzesResponse>("mod_quiz_get_quizzes_by_courses", { courseids: courseIds })
      const quizzes = response?.quizzes ?? []
      for (const id of courseIds) quizCourses.add(id)
      for (const w of response?.warnings ?? []) if (w.itemid) quizCourses.delete(w.itemid)
      const attempted = await mapLimit(quizzes, CONCURRENCY, async (q) => {
        if (!shouldCheckStatus(`quiz:${q.id}`, q.timeclose ?? 0)) return null
        try {
          const r = await client.call<QuizAttemptsResponse>("mod_quiz_get_user_attempts", {
            quizid: q.id,
            status: "finished",
            includepreviews: false,
          })
          return (r?.attempts ?? []).length > 0
        } catch (error) {
          rethrowIfFatal(error)
          warnings.add("attempts")
          return null
        }
      })
      quizzes.forEach((q, i) => drafts.push(quizDraft(q, baseUrl, attempted[i])))
    } catch (error) {
      rethrowIfFatal(error)
      warnings.add("quizzes")
    }
  }

  // 3c. Calendar events (course, group, user and site events) in a window around today
  const windowStart = addMadridDays(now, -EVENTS_PAST_DAYS)
  const windowEnd = addMadridDays(now, EVENTS_FUTURE_DAYS)
  try {
    const response = await client.call<CalendarEventsResponse>("core_calendar_get_calendar_events", {
      events: { courseids: courseIds },
      options: {
        userevents: true,
        siteevents: true,
        timestart: Math.floor(windowStart.getTime() / 1000),
        timeend: Math.floor(windowEnd.getTime() / 1000),
        ignorehidden: true,
      },
    })
    const events = (response?.events ?? []).filter((e) => !isDuplicateModuleEvent(e))
    for (const e of events) drafts.push(eventDraft(e, baseUrl))
    eventsComplete = (response?.warnings ?? []).length === 0 && Array.isArray(response?.events)
  } catch (error) {
    rethrowIfFatal(error)
    warnings.add("events")
  }

  // Merge and write items
  const seen = new Set<string>()
  const rows: MoodleItemRow[] = []
  for (const draft of drafts) {
    if (seen.has(draft.external_id)) continue
    seen.add(draft.external_id)
    const row = mergeItem(existingByExternal.get(draft.external_id), draft, subjectIdForCourse(draft.courseId))
    if (row) rows.push(row)
  }
  if (rows.length) await store.upsertItems(userId, rows)
  counts.itemsWritten = rows.length

  // Remove items that disappeared from Moodle, only where the listing was complete,
  // never items the user edited and never exams that have study blocks.
  const toDelete = existingItems.filter((item) => {
    if (seen.has(item.external_id) || item.user_edited || item.has_children) return false
    const courseId = item.subject_id ? courseForSubject.get(item.subject_id) : undefined
    if (item.external_id.startsWith("assign:")) return courseId !== undefined && assignCourses.has(courseId)
    if (item.external_id.startsWith("quiz:")) return courseId !== undefined && quizCourses.has(courseId)
    if (item.external_id.startsWith("event:")) {
      if (!eventsComplete || !item.start_at) return false
      const t = new Date(item.start_at).getTime()
      return t >= windowStart.getTime() && t <= windowEnd.getTime()
    }
    return false
  })
  if (toDelete.length) await store.deleteItems(userId, toDelete.map((i) => i.id))
  counts.itemsDeleted = toDelete.length

  // 4. Grades
  const gradeCourses = new Set<number>()
  const gradeDraftList: MoodleGradeDraft[] = []
  await mapLimit(courseIds, 4, async (courseId) => {
    try {
      const response = await client.call<GradeItemsResponse>("gradereport_user_get_grade_items", {
        courseid: courseId,
        userid: moodleUserId,
      })
      const report = (response?.usergrades ?? []).find((g) => g.courseid === courseId) ?? response?.usergrades?.[0]
      if (!report) return
      gradeDraftList.push(...gradeDrafts(courseId, report.gradeitems ?? []))
      gradeCourses.add(courseId)
    } catch (error) {
      rethrowIfFatal(error)
      warnings.add("grades")
    }
  })

  const existingGrades = await store.listMoodleGrades(userId)
  const existingGradeByExternal = new Map(existingGrades.map((g) => [g.external_id, g]))
  const seenGrades = new Set<string>()
  const gradeRows: MoodleGradeRow[] = []
  for (const draft of gradeDraftList) {
    const subjectId = subjectIdForCourse(draft.courseId)
    if (!subjectId || seenGrades.has(draft.external_id)) continue
    seenGrades.add(draft.external_id)
    const row = mergeGrade(existingGradeByExternal.get(draft.external_id), draft, subjectId)
    if (row) gradeRows.push(row)
  }
  if (gradeRows.length) await store.upsertGrades(userId, gradeRows)
  counts.gradesWritten = gradeRows.length

  const gradesToDelete = existingGrades.filter((g) => {
    if (seenGrades.has(g.external_id)) return false
    const courseId = courseForSubject.get(g.subject_id)
    return courseId !== undefined && gradeCourses.has(courseId)
  })
  if (gradesToDelete.length) await store.deleteGrades(userId, gradesToDelete.map((g) => g.id))
  counts.gradesDeleted = gradesToDelete.length

  return { siteInfo, counts, warnings: [...warnings] }
}
