// Pure functions that turn Moodle API data into rows for our tables, and merge
// them with what is already stored without overwriting the user's own edits.

import { calendarDaysUntil, inMadrid, toIso } from "@/lib/dates"
import { classifyTitle } from "@/lib/moodle/classify"
import { cleanName, htmlToText } from "@/lib/moodle/text"
import type {
  Assignment,
  CalendarEvent,
  EnrolledCourse,
  GradeItem,
  Quiz,
} from "@/lib/moodle/types"
import { moodleUrl } from "@/lib/moodle/url"
import type { ItemStatus, ItemType } from "@/lib/types"

const DAY_SECONDS = 86_400
/** A quiz whose open window is at most this long is a sitting (shown as a timed block). */
const QUIZ_SITTING_MAX_SECONDS = 6 * 60 * 60

// ---------------------------------------------------------------------------
// Courses -> subjects
// ---------------------------------------------------------------------------

/** Courses that are hidden by the student or already finished are not imported. */
export function isActiveCourse(course: EnrolledCourse, now: Date, graceDays = 30): boolean {
  if (course.hidden === true) return false
  if (course.visible === 0) return false
  if (course.enddate && course.enddate > 0) {
    const endedDaysAgo = -calendarDaysUntil(course.enddate * 1000, now)
    if (endedDaysAgo > graceDays) return false
  }
  return true
}

export function courseName(course: EnrolledCourse): string {
  return cleanName(course.fullname) || cleanName(course.displayname) || cleanName(course.shortname) || `Curso ${course.id}`
}

export function courseShortName(course: EnrolledCourse): string | null {
  const short = cleanName(course.shortname)
  return short && short.length <= 16 ? short : null
}

export function courseUrl(baseUrl: string, courseId: number): string {
  return moodleUrl(baseUrl, `course/view.php?id=${courseId}`)
}

export interface ExistingSubject {
  id: string
  moodle_course_id: number | null
  name: string
  moodle_name: string | null
  teacher: string | null
  moodle_url: string | null
  color: string
}

export interface SubjectPatch {
  name?: string
  moodle_name?: string
  moodle_url?: string
  teacher?: string | null
}

/**
 * Changes sync may apply to an existing Moodle subject.
 * The user's renames and colours are kept: the name only follows Moodle while
 * it still equals the last Moodle name (i.e. the user never renamed it).
 */
export function subjectPatch(
  existing: ExistingSubject,
  moodleName: string,
  url: string,
  teacher: string | null | undefined,
): SubjectPatch | null {
  const patch: SubjectPatch = {}
  if (existing.moodle_name !== moodleName) {
    patch.moodle_name = moodleName
    const userRenamed = existing.moodle_name !== null && existing.name !== existing.moodle_name
    if (!userRenamed && existing.name !== moodleName) patch.name = moodleName
  }
  if (existing.moodle_url !== url) patch.moodle_url = url
  if (teacher !== undefined && teacher !== null && teacher !== existing.teacher) patch.teacher = teacher
  return Object.keys(patch).length ? patch : null
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export interface MoodleItemDraft {
  external_id: string
  courseId: number | null
  title: string
  type: Exclude<ItemType, "study_block">
  start_at: string | null
  end_at: string | null
  all_day: boolean
  description: string | null
  url: string
  /** true = submitted/attempted in Moodle, false = not yet, null = unknown (not checked). */
  moodleDone: boolean | null
}

function fromUnix(seconds: number | null | undefined): string | null {
  return seconds && seconds > 0 ? toIso(new Date(seconds * 1000)) : null
}

export function assignmentDraft(a: Assignment, baseUrl: string, moodleDone: boolean | null): MoodleItemDraft {
  return {
    external_id: `assign:${a.id}`,
    courseId: a.course,
    title: cleanName(a.name) || "Tarea",
    type: "assignment",
    start_at: fromUnix(a.duedate),
    end_at: null,
    all_day: false,
    description: htmlToText(a.intro),
    url: moodleUrl(baseUrl, `mod/assign/view.php?id=${a.cmid}`),
    moodleDone,
  }
}

export function quizDraft(q: Quiz, baseUrl: string, moodleDone: boolean | null): MoodleItemDraft {
  const open = q.timeopen && q.timeopen > 0 ? q.timeopen : 0
  const close = q.timeclose && q.timeclose > 0 ? q.timeclose : 0
  let start: number | null = null
  let end: number | null = null
  if (open && close && close > open && close - open <= QUIZ_SITTING_MAX_SECONDS) {
    // A short window is a sitting: show it as a block of time.
    start = open
    end = close
  } else if (close) {
    start = close
  } else if (open) {
    start = open
  }
  const title = cleanName(q.name) || "Cuestionario"
  return {
    external_id: `quiz:${q.id}`,
    courseId: q.course,
    title,
    type: classifyTitle(title) === "exam" ? "exam" : "quiz",
    start_at: fromUnix(start),
    end_at: fromUnix(end),
    all_day: false,
    description: htmlToText(q.intro),
    url: moodleUrl(baseUrl, `mod/quiz/view.php?id=${q.coursemodule}`),
    moodleDone,
  }
}

/** Events that belong to assignments and quizzes are imported through their own functions. */
export function isDuplicateModuleEvent(event: CalendarEvent): boolean {
  return event.modulename === "assign" || event.modulename === "quiz"
}

export function eventDraft(e: CalendarEvent, baseUrl: string): MoodleItemDraft {
  const title = cleanName(e.name) || "Evento"
  const duration = e.timeduration && e.timeduration > 0 ? e.timeduration : 0
  const startMadrid = inMadrid(e.timestart * 1000)
  const atMidnight = startMadrid.getHours() === 0 && startMadrid.getMinutes() === 0 && startMadrid.getSeconds() === 0
  const allDay = atMidnight && duration % DAY_SECONDS === 0
  let end: number | null = null
  if (duration > 0 && !(allDay && duration <= DAY_SECONDS)) end = e.timestart + duration
  const courseId = e.courseid && e.courseid > 1 ? e.courseid : null
  return {
    external_id: `event:${e.id}`,
    courseId,
    title,
    type: classifyTitle(title),
    start_at: fromUnix(e.timestart),
    end_at: fromUnix(end),
    all_day: allDay,
    description: htmlToText(e.description),
    url: moodleUrl(baseUrl, `calendar/view.php?view=day&time=${e.timestart}`),
    moodleDone: null,
  }
}

/** The stored item fields sync reads back to merge. */
export interface ExistingMoodleItem {
  id: string
  external_id: string
  title: string
  type: ItemType
  subject_id: string | null
  start_at: string | null
  end_at: string | null
  all_day: boolean
  description: string | null
  url: string | null
  status: ItemStatus
  user_edited: boolean
  has_children: boolean
}

/** Full row written for a Moodle item (always the same keys, so one upsert can carry many rows). */
export interface MoodleItemRow {
  source: "moodle"
  external_id: string
  title: string
  type: ItemType
  subject_id: string | null
  start_at: string | null
  end_at: string | null
  all_day: boolean
  description: string | null
  url: string | null
  status: ItemStatus
  user_edited: boolean
}

export function mergeStatus(existing: ItemStatus, moodleDone: boolean | null): ItemStatus {
  if (moodleDone === null) return existing
  if (moodleDone) return "entregada"
  // Not submitted in Moodle: keep the user's own "hecha", otherwise pending
  // (this also reverts "entregada" if the teacher reopened the submission).
  return existing === "hecha" ? "hecha" : "pendiente"
}

function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b
  return new Date(a).getTime() === new Date(b).getTime()
}

function rowsEqual(a: MoodleItemRow, b: MoodleItemRow): boolean {
  return (
    a.title === b.title &&
    a.type === b.type &&
    a.subject_id === b.subject_id &&
    sameInstant(a.start_at, b.start_at) &&
    sameInstant(a.end_at, b.end_at) &&
    a.all_day === b.all_day &&
    a.description === b.description &&
    a.url === b.url &&
    a.status === b.status &&
    a.user_edited === b.user_edited
  )
}

/**
 * Decides what to write for one Moodle item.
 * Returns null when nothing changed. When the user edited the item, its
 * title, type, subject, status and time are never overwritten.
 */
export function mergeItem(
  existing: ExistingMoodleItem | undefined,
  draft: MoodleItemDraft,
  subjectId: string | null,
): MoodleItemRow | null {
  if (!existing) {
    return {
      source: "moodle",
      external_id: draft.external_id,
      title: draft.title,
      type: draft.type,
      subject_id: subjectId,
      start_at: draft.start_at,
      end_at: draft.end_at,
      all_day: draft.all_day,
      description: draft.description,
      url: draft.url,
      status: draft.moodleDone ? "entregada" : "pendiente",
      user_edited: false,
    }
  }

  const keep = existing.user_edited
  const current: MoodleItemRow = {
    source: "moodle",
    external_id: existing.external_id,
    title: existing.title,
    type: existing.type,
    subject_id: existing.subject_id,
    start_at: existing.start_at,
    end_at: existing.end_at,
    all_day: existing.all_day,
    description: existing.description,
    url: existing.url,
    status: existing.status,
    user_edited: existing.user_edited,
  }
  const next: MoodleItemRow = {
    ...current,
    title: keep ? existing.title : draft.title,
    type: keep ? existing.type : draft.type,
    subject_id: keep ? existing.subject_id : subjectId,
    start_at: keep ? existing.start_at : draft.start_at,
    end_at: keep ? existing.end_at : draft.end_at,
    all_day: keep ? existing.all_day : draft.all_day,
    description: draft.description,
    url: draft.url,
    status: keep ? existing.status : mergeStatus(existing.status, draft.moodleDone),
  }
  return rowsEqual(current, next) ? null : next
}

// ---------------------------------------------------------------------------
// Grades
// ---------------------------------------------------------------------------

export interface MoodleGradeDraft {
  external_id: string
  courseId: number
  title: string
  score: number
  max_score: number
  graded_at: string | null
}

/** Only real graded activities: no course/category totals, no empty or hidden grades. */
export function gradeDrafts(courseId: number, items: GradeItem[]): MoodleGradeDraft[] {
  const drafts: MoodleGradeDraft[] = []
  for (const item of items) {
    if (item.itemtype !== "mod" && item.itemtype !== "manual") continue
    if (item.gradeishidden) continue
    if (item.graderaw === null || item.graderaw === undefined || !Number.isFinite(item.graderaw)) continue
    const max = item.grademax ?? 0
    if (!(max > 0)) continue
    drafts.push({
      external_id: `gradeitem:${item.id}`,
      courseId,
      title: cleanName(item.itemname) || "Calificación",
      score: Math.max(0, round3(item.graderaw)),
      max_score: round3(max),
      graded_at: fromUnix(item.gradedategraded ?? item.gradedatesubmitted ?? null),
    })
  }
  return drafts
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

export interface ExistingMoodleGrade {
  id: string
  external_id: string
  subject_id: string
  title: string
  score: number
  max_score: number
  weight: number
  graded_at: string | null
}

export interface MoodleGradeRow {
  source: "moodle"
  external_id: string
  subject_id: string
  title: string
  score: number
  max_score: number
  weight: number
  graded_at: string | null
}

/** The user's weight is never overwritten; everything else follows Moodle. */
export function mergeGrade(
  existing: ExistingMoodleGrade | undefined,
  draft: MoodleGradeDraft,
  subjectId: string,
): MoodleGradeRow | null {
  const next: MoodleGradeRow = {
    source: "moodle",
    external_id: draft.external_id,
    subject_id: subjectId,
    title: draft.title,
    score: draft.score,
    max_score: draft.max_score,
    weight: existing ? Number(existing.weight) : 1,
    graded_at: draft.graded_at,
  }
  if (!existing) return next
  const unchanged =
    existing.subject_id === next.subject_id &&
    existing.title === next.title &&
    Number(existing.score) === next.score &&
    Number(existing.max_score) === next.max_score &&
    sameInstant(existing.graded_at, next.graded_at)
  return unchanged ? null : next
}
