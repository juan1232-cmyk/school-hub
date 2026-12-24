"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { fail, ok, okEmpty, type ActionResult } from "@/lib/action-result"
import { getSessionUser } from "@/lib/auth"
import { fromMadridWallTime, toIso } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { fieldErrors, gradeInputSchema, gradeWeightSchema } from "@/lib/validation"

function refresh() {
  revalidatePath("/", "layout")
}

export async function createGrade(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = gradeInputSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, fieldErrors(parsed.error))
  const g = parsed.data
  const { data, error } = await user.supabase
    .from("grades")
    .insert({
      user_id: user.id,
      subject_id: g.subjectId,
      title: g.title,
      score: g.score,
      max_score: g.maxScore,
      weight: g.weight,
      graded_at: g.date ? toIso(fromMadridWallTime(g.date, "12:00")) : null,
      source: "manual",
    })
    .select("id")
    .single()
  if (error || !data) {
    console.error("[createGrade]", error?.message)
    return fail(es.common.genericError)
  }
  if (g.examId) {
    const { error: examError } = await user.supabase.from("items").update({ status: "hecha" }).eq("id", g.examId).eq("type", "exam")
    if (examError) console.error("[createGrade] exam", examError.message)
  }
  refresh()
  return ok({ id: data.id })
}

export async function updateGrade(id: string, raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const { data: existing, error: readError } = await user.supabase.from("grades").select("id,source").eq("id", id).maybeSingle()
  if (readError) return fail(es.common.genericError)
  if (!existing) return fail(es.common.notFound)

  if (existing.source === "moodle") {
    // Moodle grades: only the weight belongs to the student.
    const parsed = gradeWeightSchema.safeParse({ ...(raw as object), id })
    if (!parsed.success) return fail(es.common.invalidData, fieldErrors(parsed.error))
    const { error } = await user.supabase.from("grades").update({ weight: parsed.data.weight }).eq("id", id)
    if (error) return fail(es.common.genericError)
    refresh()
    return okEmpty()
  }

  const parsed = gradeInputSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, fieldErrors(parsed.error))
  const g = parsed.data
  const { error } = await user.supabase
    .from("grades")
    .update({
      subject_id: g.subjectId,
      title: g.title,
      score: g.score,
      max_score: g.maxScore,
      weight: g.weight,
      graded_at: g.date ? toIso(fromMadridWallTime(g.date, "12:00")) : null,
    })
    .eq("id", id)
  if (error) {
    console.error("[updateGrade]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}

export async function deleteGrade(id: string): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const { error } = await user.supabase.from("grades").delete().eq("id", id).eq("source", "manual")
  if (error) {
    console.error("[deleteGrade]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}
