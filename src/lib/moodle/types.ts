// The subset of Moodle Web Services responses this app reads.
// Field names follow the Moodle API exactly. Times are Unix seconds.

export interface MoodleWarning {
  item?: string
  itemid?: number
  warningcode?: string
  message?: string
}

export interface SiteInfo {
  sitename: string
  userid: number
  username?: string
  fullname?: string
  siteurl?: string
  release?: string
}

export interface EnrolledCourse {
  id: number
  shortname: string
  fullname: string
  displayname?: string
  visible?: number
  hidden?: boolean
  startdate?: number
  enddate?: number
}

export interface CourseContact {
  id: number
  fullname: string
}

export interface CourseByField {
  id: number
  contacts?: CourseContact[]
}

export interface CoursesByFieldResponse {
  courses: CourseByField[]
  warnings?: MoodleWarning[]
}

export interface Assignment {
  id: number
  cmid: number
  course: number
  name: string
  duedate: number
  allowsubmissionsfromdate?: number
  cutoffdate?: number
  intro?: string
  nosubmissions?: number
}

export interface AssignmentsResponse {
  courses: { id: number; assignments: Assignment[] }[]
  warnings?: MoodleWarning[]
}

export interface SubmissionStatusResponse {
  lastattempt?: {
    submission?: { status?: string }
    teamsubmission?: { status?: string }
    submissionsenabled?: boolean
  }
  warnings?: MoodleWarning[]
}

export interface Quiz {
  id: number
  course: number
  coursemodule: number
  name: string
  intro?: string
  timeopen?: number
  timeclose?: number
}

export interface QuizzesResponse {
  quizzes: Quiz[]
  warnings?: MoodleWarning[]
}

export interface QuizAttemptsResponse {
  attempts: { id: number; state?: string; timefinish?: number }[]
  warnings?: MoodleWarning[]
}

export interface CalendarEvent {
  id: number
  name: string
  description?: string
  courseid?: number
  groupid?: number
  userid?: number
  modulename?: string | null
  instance?: number | null
  eventtype?: string
  timestart: number
  timeduration?: number
  visible?: number
}

export interface CalendarEventsResponse {
  events: CalendarEvent[]
  warnings?: MoodleWarning[]
}

export interface GradeItem {
  id: number
  itemname?: string | null
  itemtype?: string
  itemmodule?: string | null
  iteminstance?: number
  graderaw?: number | null
  grademin?: number
  grademax?: number
  gradedategraded?: number | null
  gradedatesubmitted?: number | null
  gradeishidden?: boolean
}

export interface GradeItemsResponse {
  usergrades: { courseid: number; userid: number; gradeitems: GradeItem[] }[]
  warnings?: MoodleWarning[]
}
