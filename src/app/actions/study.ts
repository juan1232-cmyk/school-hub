"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { fail, ok, okEmpty, type ActionResult } from "@/lib/action-result"
import { getSessionUser } from "@/lib/auth"
import { getItem, getItems, getStudyPrefs } from "@/lib/data"
import { addMadridDays } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { countsAsDone, replanExam } from "@/lib/study"
import { studySessionSchema } from "@/lib/validation"

/** Saves a finished timer: ticks off its planned session, or adds a new one, with the time really studied. */
export async function saveStudySession(raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = studySessionSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData)
  const s = parsed.data
  const times = {
    start_at: new Date(s.startedAt).toISOString(),
    end_at: new Date(s.startedAt + s.minutes * 60_000).toISOString(),
    all_day: false,
    status: "hecha",
  }
  const complete = s.completed || countsAsDone(s.plannedMinutes, s.minutes)

  if (s.blockId && complete) {
    const { data, error } = await user.supabase
      .from("items")
      .update(times)
      .eq("id", s.blockId)
      .eq("type", "study_block")
      .select("id")
    if (error) {
      console.error("[saveStudySession]", error.message)
      return fail(es.common.genericError)
    }
    if (data.length) {
      revalidatePath("/", "layout")
      return okEmpty()
    }
    // The planned session was deleted meanwhile: keep the time as a new one.
  }

  const exam = s.examId ? await getItem(user.supabase, s.examId) : null
  const { error } = await user.supabase.from("items").insert({
    ...times,
    id: s.id,
    user_id: user.id,
    source: "manual",
    type: "study_block",
    title: exam ? es.item.studyBlockTitle(exam.title).slice(0, 300) : es.itemType.study_block,
    subject_id: exam ? exam.subject_id : s.subjectId,
    // A session cut short adds its minutes but does not count towards the exam's plan.
    parent_item_id: exam && complete ? exam.id : null,
  })
  // 23505: this same session was already saved (double tap or retry).
  if (error && error.code !== "23505") {
    console.error("[saveStudySession]", error.message)
    return fail(es.common.genericError)
  }
  revalidatePath("/", "layout")
  return okEmpty()
}

/** One tap: plans an exam's sessions, moving the missed ones to free slots. */
export async function planExam(examId: string): Promise<ActionResult<{ created: number; moved: number }>> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(examId).success) return fail(es.common.notFound)
  const now = new Date()
  const [exam, items, prefs] = await Promise.all([
    getItem(user.supabase, examId),
    getItems(user.supabase, { from: addMadridDays(now, -60), includeUndated: false }),
    getStudyPrefs(user.supabase),
  ])
  if (!exam || exam.type !== "exam" || !exam.start_at) return fail(es.common.notFound)

  const { moves, creates } = replanExam({ ...exam, start_at: exam.start_at }, items, prefs, now)
  if (!moves.length && !creates.length) return fail(es.study.noRoom)

  const results = await Promise.all([
    ...moves.map((m) => user.supabase.from("items").update({ start_at: m.start, end_at: m.end }).eq("id", m.id)),
    ...(creates.length
      ? [
          user.supabase.from("items").insert(
            creates.map((b) => ({
              user_id: user.id,
              source: "planner",
              type: "study_block",
              title: es.item.studyBlockTitle(exam.title).slice(0, 300),
              subject_id: exam.subject_id,
              start_at: b.start,
              end_at: b.end,
              parent_item_id: exam.id,
            })),
          ),
        ]
      : []),
  ])
  revalidatePath("/", "layout")
  const failed = results.find((r) => r.error)
  if (failed?.error) {
    console.error("[planExam]", failed.error.message)
    return fail(es.common.genericError)
  }
  return ok({ created: creates.length, moved: moves.length })
}
