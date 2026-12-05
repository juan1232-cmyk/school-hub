import "server-only"

import type { ServerSupabase } from "@/lib/auth"
import { resolveStudyPrefs, type StudyPrefs } from "@/lib/study-prefs"
import {
  CONNECTION_STATUS_COLUMNS,
  GRADE_COLUMNS,
  ITEM_COLUMNS,
  SUBJECT_COLUMNS,
  asGrade,
  asItem,
  type Grade,
  type Item,
  type MoodleConnectionStatus,
  type Subject,
} from "@/lib/types"

// Read helpers for Server Components. They run as the signed-in user, so Row
// Level Security guarantees only that user's rows come back.

function check(context: string, error: { message: string } | null): void {
  if (error) throw new Error(`${context}: ${error.message}`)
}

export async function getSubjects(supabase: ServerSupabase): Promise<Subject[]> {
  const { data, error } = await supabase.from("subjects").select(SUBJECT_COLUMNS).order("name")
  check("subjects", error)
  return (data ?? []).sort((a, b) => a.name.localeCompare(b.name, "es"))
}

export async function getSubject(supabase: ServerSupabase, id: string): Promise<Subject | null> {
  const { data, error } = await supabase.from("subjects").select(SUBJECT_COLUMNS).eq("id", id).maybeSingle()
  check("subject", error)
  return data
}

const PAGE = 1000

/** Items, optionally limited to a start_at window. Undated items are included when `includeUndated`. */
export async function getItems(
  supabase: ServerSupabase,
  options: { from?: Date; to?: Date; includeUndated?: boolean; subjectId?: string } = {},
): Promise<Item[]> {
  const rows: Item[] = []
  for (let offset = 0; ; offset += PAGE) {
    let query = supabase.from("items").select(ITEM_COLUMNS)
    if (options.subjectId) query = query.eq("subject_id", options.subjectId)
    if (options.from || options.to) {
      const range: string[] = []
      if (options.from && options.to) {
        range.push(`and(start_at.gte.${options.from.toISOString()},start_at.lt.${options.to.toISOString()})`)
      } else if (options.from) {
        range.push(`start_at.gte.${options.from.toISOString()}`)
      } else if (options.to) {
        range.push(`start_at.lt.${options.to.toISOString()}`)
      }
      if (options.includeUndated) range.push("start_at.is.null")
      query = query.or(range.join(","))
    } else if (options.includeUndated === false) {
      query = query.not("start_at", "is", null)
    }
    const { data, error } = await query
      .order("start_at", { ascending: true, nullsFirst: false })
      .order("id")
      .range(offset, offset + PAGE - 1)
    check("items", error)
    const page = (data ?? []).map(asItem)
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

export async function getItem(supabase: ServerSupabase, id: string): Promise<Item | null> {
  const { data, error } = await supabase.from("items").select(ITEM_COLUMNS).eq("id", id).maybeSingle()
  check("item", error)
  return data ? asItem(data) : null
}

export async function getGrades(supabase: ServerSupabase, subjectId?: string): Promise<Grade[]> {
  let query = supabase.from("grades").select(GRADE_COLUMNS)
  if (subjectId) query = query.eq("subject_id", subjectId)
  const { data, error } = await query.order("graded_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false })
  check("grades", error)
  return (data ?? []).map((g) => asGrade({ ...g, score: Number(g.score), max_score: Number(g.max_score), weight: Number(g.weight) }))
}

export async function getConnectionStatus(supabase: ServerSupabase): Promise<MoodleConnectionStatus | null> {
  const { data, error } = await supabase.from("moodle_connection").select(CONNECTION_STATUS_COLUMNS).maybeSingle()
  check("moodle_connection", error)
  return data
}

export async function getStudyPrefs(supabase: ServerSupabase): Promise<StudyPrefs> {
  const { data, error } = await supabase.from("settings").select("study_prefs").maybeSingle()
  check("settings", error)
  return resolveStudyPrefs(data?.study_prefs ?? null)
}
