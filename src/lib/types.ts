import type { Tables } from "@/lib/database.types"

export const ITEM_TYPES = ["exam", "assignment", "quiz", "event", "study_block"] as const
export type ItemType = (typeof ITEM_TYPES)[number]

export const ITEM_STATUSES = ["pendiente", "entregada", "hecha"] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export const ITEM_SOURCES = ["moodle", "manual", "planner"] as const
export type ItemSource = (typeof ITEM_SOURCES)[number]

export const GRADE_SOURCES = ["moodle", "manual"] as const
export type GradeSource = (typeof GRADE_SOURCES)[number]

/** Types that behave like "things to hand in" (shown in Tareas, can be overdue). */
export const TASK_TYPES: readonly ItemType[] = ["assignment", "quiz"]

export type ItemRow = Tables<"items">
export type SubjectRow = Tables<"subjects">
export type GradeRow = Tables<"grades">
export type SettingsRow = Tables<"settings">

/** Status columns of moodle_connection that the browser is allowed to read. */
export type MoodleConnectionStatus = Pick<
  Tables<"moodle_connection">,
  "base_url" | "site_name" | "last_sync_at" | "last_error" | "needs_reconnect" | "sync_started_at" | "moodle_user_id"
>

/** An item with the typed enums the database guarantees through CHECK constraints. */
export type Item = Omit<ItemRow, "type" | "status" | "source"> & {
  type: ItemType
  status: ItemStatus
  source: ItemSource
}

export type Subject = SubjectRow

export type Grade = Omit<GradeRow, "source"> & { source: GradeSource }

export function asItem(row: ItemRow): Item {
  return row as Item
}

export function asGrade(row: GradeRow): Grade {
  return row as Grade
}

export function isItemType(value: unknown): value is ItemType {
  return typeof value === "string" && (ITEM_TYPES as readonly string[]).includes(value)
}

export function isItemStatus(value: unknown): value is ItemStatus {
  return typeof value === "string" && (ITEM_STATUSES as readonly string[]).includes(value)
}

/** Columns selected when reading items, kept in one place. */
export const ITEM_COLUMNS =
  "id,user_id,source,external_id,title,type,subject_id,start_at,end_at,all_day,description,url,status,user_edited,parent_item_id,created_at,updated_at" as const

export const SUBJECT_COLUMNS =
  "id,user_id,name,short_name,color,moodle_course_id,moodle_name,teacher,moodle_url,created_at,updated_at" as const

export const GRADE_COLUMNS =
  "id,user_id,subject_id,title,score,max_score,weight,graded_at,source,external_id,created_at,updated_at" as const

export const CONNECTION_STATUS_COLUMNS =
  "base_url,site_name,last_sync_at,last_error,needs_reconnect,sync_started_at,moodle_user_id" as const
