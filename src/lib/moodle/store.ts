import "server-only"

import type { AdminClient } from "@/lib/supabase/admin"
import type { ExistingMoodleGrade, ExistingMoodleItem, ExistingSubject } from "@/lib/moodle/mappers"
import type { SyncStore } from "@/lib/moodle/sync"
import type { ItemStatus, ItemType } from "@/lib/types"

const CHUNK = 200

function chunks<T>(rows: T[], size = CHUNK): T[][] {
  const out: T[][] = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}

function fail(context: string, error: { message: string } | null): void {
  if (error) throw new Error(`${context}: ${error.message}`)
}

const PAGE = 1000

/** Reads every row of a query page by page (PostgREST caps one response at 1000 rows). */
async function selectAll<T>(
  context: string,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    fail(context, error)
    const rows = data ?? []
    all.push(...rows)
    if (rows.length < PAGE) return all
  }
}

/**
 * SyncStore backed by Supabase with the service-role client.
 * The service role bypasses RLS, so every statement filters by user_id.
 */
export function createSupabaseSyncStore(db: AdminClient): SyncStore {
  return {
    async getConnection(userId) {
      const { data, error } = await db
        .from("moodle_connection")
        .select("user_id,base_url,token_encrypted,moodle_user_id,needs_reconnect,last_sync_at")
        .eq("user_id", userId)
        .maybeSingle()
      fail("getConnection", error)
      return data
    },

    async acquireLock(userId, now, staleBefore) {
      const { data, error } = await db
        .from("moodle_connection")
        .update({ sync_started_at: now.toISOString() })
        .eq("user_id", userId)
        .or(`sync_started_at.is.null,sync_started_at.lt.${staleBefore.toISOString()}`)
        .select("user_id")
      fail("acquireLock", error)
      return (data ?? []).length === 1
    },

    async finish(userId, update) {
      const { error } = await db
        .from("moodle_connection")
        .update({ ...update, sync_started_at: null })
        .eq("user_id", userId)
      fail("finish", error)
    },

    async listSubjects(userId) {
      const rows = await selectAll("listSubjects", (from, to) =>
        db
          .from("subjects")
          .select("id,moodle_course_id,name,moodle_name,teacher,moodle_url,color")
          .eq("user_id", userId)
          .order("id")
          .range(from, to),
      )
      return rows as ExistingSubject[]
    },

    async insertSubjects(userId, rows) {
      const { data, error } = await db
        .from("subjects")
        .upsert(
          rows.map((r) => ({ ...r, user_id: userId })),
          { onConflict: "user_id,moodle_course_id", ignoreDuplicates: true },
        )
        .select("id,moodle_course_id,name,moodle_name,teacher,moodle_url,color")
      fail("insertSubjects", error)
      return (data ?? []) as ExistingSubject[]
    },

    async updateSubject(userId, id, patch) {
      const { error } = await db.from("subjects").update(patch).eq("user_id", userId).eq("id", id)
      fail("updateSubject", error)
    },

    async listMoodleItems(userId) {
      const rows = await selectAll("listMoodleItems", (from, to) =>
        db
          .from("items")
          .select("id,external_id,title,type,subject_id,start_at,end_at,all_day,description,url,status,user_edited")
          .eq("user_id", userId)
          .eq("source", "moodle")
          .order("id")
          .range(from, to),
      )
      // Which of them have study blocks hanging from them?
      const parents = new Set<string>()
      if (rows.length) {
        const children = await selectAll("listMoodleItems children", (from, to) =>
          db
            .from("items")
            .select("id,parent_item_id")
            .eq("user_id", userId)
            .not("parent_item_id", "is", null)
            .order("id")
            .range(from, to),
        )
        for (const c of children) if (c.parent_item_id) parents.add(c.parent_item_id)
      }
      return rows.map(
        (r): ExistingMoodleItem => ({
          id: r.id,
          external_id: r.external_id ?? "",
          title: r.title,
          type: r.type as ItemType,
          subject_id: r.subject_id,
          start_at: r.start_at,
          end_at: r.end_at,
          all_day: r.all_day,
          description: r.description,
          url: r.url,
          status: r.status as ItemStatus,
          user_edited: r.user_edited,
          has_children: parents.has(r.id),
        }),
      )
    },

    async upsertItems(userId, rows) {
      for (const part of chunks(rows)) {
        const { error } = await db
          .from("items")
          .upsert(
            part.map((r) => ({ ...r, user_id: userId })),
            { onConflict: "user_id,source,external_id" },
          )
        fail("upsertItems", error)
      }
    },

    async deleteItems(userId, ids) {
      for (const part of chunks(ids)) {
        const { error } = await db.from("items").delete().eq("user_id", userId).eq("source", "moodle").in("id", part)
        fail("deleteItems", error)
      }
    },

    async listMoodleGrades(userId) {
      const rows = await selectAll("listMoodleGrades", (from, to) =>
        db
          .from("grades")
          .select("id,external_id,subject_id,title,score,max_score,weight,graded_at")
          .eq("user_id", userId)
          .eq("source", "moodle")
          .order("id")
          .range(from, to),
      )
      return rows.map((g) => ({ ...g, external_id: g.external_id ?? "" })) as ExistingMoodleGrade[]
    },

    async upsertGrades(userId, rows) {
      for (const part of chunks(rows)) {
        const { error } = await db
          .from("grades")
          .upsert(
            part.map((r) => ({ ...r, user_id: userId })),
            { onConflict: "user_id,source,external_id" },
          )
        fail("upsertGrades", error)
      }
    },

    async deleteGrades(userId, ids) {
      for (const part of chunks(ids)) {
        const { error } = await db.from("grades").delete().eq("user_id", userId).eq("source", "moodle").in("id", part)
        fail("deleteGrades", error)
      }
    },
  }
}
