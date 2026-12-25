"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { fail, okEmpty, type ActionResult } from "@/lib/action-result"
import { getSessionUser, type ServerSupabase } from "@/lib/auth"
import { es } from "@/lib/i18n/es"
import { afterReview, firstReview } from "@/lib/practice"
import { mistakeSchema, mockSchema } from "@/lib/validation"

const DUPLICATE = "23505"

/** When the subject's next exam is, so reviews land before it. */
async function nextExamAt(supabase: ServerSupabase, subjectId: string, now: Date): Promise<string | null> {
  const { data } = await supabase
    .from("items")
    .select("start_at")
    .eq("subject_id", subjectId)
    .eq("type", "exam")
    .gte("start_at", now.toISOString())
    .order("start_at")
    .limit(1)
    .maybeSingle()
  return data?.start_at ?? null
}

/** The id comes from the browser, so retrying never saves the same mistake twice. */
export async function addMistake(raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = mistakeSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData)
  const m = parsed.data
  const now = new Date()
  const { error } = await user.supabase.from("mistakes").insert({
    id: m.id,
    user_id: user.id,
    subject_id: m.subjectId,
    title: m.title,
    reason: m.reason,
    photo: m.photo,
    due_on: firstReview(now, await nextExamAt(user.supabase, m.subjectId, now)),
  })
  if (error && error.code !== DUPLICATE) {
    console.error("[addMistake]", error.message)
    return fail(es.common.genericError)
  }
  revalidatePath("/", "layout")
  return okEmpty()
}

export async function reviewMistake(id: string, solved: boolean): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const { data, error } = await user.supabase.from("mistakes").select("subject_id,streak").eq("id", id).maybeSingle()
  if (error) return fail(es.common.genericError)
  if (!data) return fail(es.common.notFound)
  const now = new Date()
  const next = afterReview(data.streak, solved === true, now, await nextExamAt(user.supabase, data.subject_id, now))
  const { error: updateError } = await user.supabase.from("mistakes").update(next).eq("id", id)
  if (updateError) {
    console.error("[reviewMistake]", updateError.message)
    return fail(es.common.genericError)
  }
  revalidatePath("/", "layout")
  return okEmpty()
}

export async function deleteMistake(id: string): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const { error } = await user.supabase.from("mistakes").delete().eq("id", id)
  if (error) {
    console.error("[deleteMistake]", error.message)
    return fail(es.common.genericError)
  }
  revalidatePath("/", "layout")
  return okEmpty()
}

export async function saveMock(raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = mockSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData)
  const m = parsed.data
  const { error } = await user.supabase.from("mock_exams").insert({
    id: m.id,
    user_id: user.id,
    subject_id: m.subjectId,
    exam_id: m.examId,
    problems: m.problems,
    correct: m.correct,
  })
  if (error && error.code !== DUPLICATE) {
    console.error("[saveMock]", error.message)
    return fail(es.common.genericError)
  }
  revalidatePath("/", "layout")
  return okEmpty()
}
