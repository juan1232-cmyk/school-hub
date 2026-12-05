// A Moodle stand-in that answers from recorded JSON fixtures.

import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import type { MoodleClient } from "@/lib/moodle/client"
import { MoodleError } from "@/lib/moodle/errors"
import type { MoodleParams } from "@/lib/moodle/params"

export function fixture<T>(name: string): T {
  const path = fileURLToPath(new URL(`../fixtures/moodle/${name}`, import.meta.url))
  return JSON.parse(readFileSync(path, "utf8")) as T
}

export interface Fixtures {
  siteInfo: unknown
  courses: unknown
  coursesByField: unknown
  assignments: { courses: { id: number; assignments: { id: number; name: string; duedate: number }[] }[]; warnings?: unknown[] }
  submissionStatus: Record<string, unknown>
  quizzes: { quizzes: unknown[]; warnings?: unknown[] }
  quizAttempts: Record<string, unknown>
  calendarEvents: { events: { id: number; [key: string]: unknown }[]; warnings?: unknown[] }
  gradeItems: Record<string, unknown>
}

export function loadFixtures(): Fixtures {
  return {
    siteInfo: fixture("site-info.json"),
    courses: fixture("courses.json"),
    coursesByField: fixture("courses-by-field.json"),
    assignments: fixture("assignments.json"),
    submissionStatus: fixture("submission-status.json"),
    quizzes: fixture("quizzes.json"),
    quizAttempts: fixture("quiz-attempts.json"),
    calendarEvents: fixture("calendar-events.json"),
    gradeItems: fixture("grade-items.json"),
  }
}

export type Override = (fn: string, params: MoodleParams) => unknown | Error | undefined

export class FakeMoodle implements MoodleClient {
  readonly baseUrl: string
  calls: { fn: string; params: MoodleParams }[] = []
  override: Override | null = null

  constructor(
    public fixtures: Fixtures,
    baseUrl = "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/",
  ) {
    this.baseUrl = baseUrl
  }

  async call<T>(fn: string, params: MoodleParams = {}): Promise<T> {
    this.calls.push({ fn, params })
    if (this.override) {
      const result = this.override(fn, params)
      if (result instanceof Error) throw result
      if (result !== undefined) return structuredClone(result) as T
    }
    const f = this.fixtures
    const answer = (() => {
      switch (fn) {
        case "core_webservice_get_site_info":
          return f.siteInfo
        case "core_enrol_get_users_courses":
          return f.courses
        case "core_course_get_courses_by_field":
          return f.coursesByField
        case "mod_assign_get_assignments":
          return f.assignments
        case "mod_assign_get_submission_status":
          return f.submissionStatus[String(params.assignid)] ?? { lastattempt: { submission: { status: "new" } } }
        case "mod_quiz_get_quizzes_by_courses":
          return f.quizzes
        case "mod_quiz_get_user_attempts":
          return f.quizAttempts[String(params.quizid)] ?? { attempts: [] }
        case "core_calendar_get_calendar_events":
          return f.calendarEvents
        case "gradereport_user_get_grade_items":
          return f.gradeItems[String(params.courseid)] ?? { usergrades: [] }
        default:
          throw new MoodleError("invalidrecord", `Función no simulada: ${fn}`)
      }
    })()
    return structuredClone(answer) as T
  }

  count(fn: string): number {
    return this.calls.filter((c) => c.fn === fn).length
  }
}
