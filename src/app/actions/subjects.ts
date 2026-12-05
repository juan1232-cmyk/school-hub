"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { fail, ok, okEmpty, type ActionResult } from "@/lib/action-result"
import { getSessionUser } from "@/lib/auth"
import { isHexColor } from "@/lib/colors"
import { es } from "@/lib/i18n/es"
import { fieldErrors, subjectInputSchema } from "@/lib/validation"

function refresh() {
  revalidatePath("/", "layout")
}

export async function createSubject(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = subjectInputSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, fieldErrors(parsed.error))
  const input = parsed.data
  const { data, error } = await user.supabase
    .from("subjects")
    .insert({ user_id: user.id, name: input.name, short_name: input.shortName, color: input.color, teacher: input.teacher })
    .select("id")
    .single()
  if (error || !data) {
    console.error("[createSubject]", error?.message)
    return fail(es.common.genericError)
  }
  refresh()
  return ok({ id: data.id })
}

export async function updateSubject(id: string, raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const parsed = subjectInputSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, fieldErrors(parsed.error))
  const input = parsed.data
  const { data, error } = await user.supabase
    .from("subjects")
    .update({ name: input.name, short_name: input.shortName, color: input.color, teacher: input.teacher })
    .eq("id", id)
    .select("id")
  if (error) {
    console.error("[updateSubject]", error.message)
    return fail(es.common.genericError)
  }
  if (!data?.length) return fail(es.common.notFound)
  refresh()
  return okEmpty()
}

export async function setSubjectColor(id: string, color: string): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success || !isHexColor(color)) return fail(es.common.invalidData)
  const { error } = await user.supabase.from("subjects").update({ color }).eq("id", id)
  if (error) {
    console.error("[setSubjectColor]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}

export async function deleteSubject(id: string): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const { data: subject, error: readError } = await user.supabase
    .from("subjects")
    .select("id,moodle_course_id")
    .eq("id", id)
    .maybeSingle()
  if (readError) return fail(es.common.genericError)
  if (!subject) return fail(es.common.notFound)
  if (subject.moodle_course_id !== null) return fail(es.asignaturas.moodleCannotDelete)

  // Items keep existing without a subject (ON DELETE SET NULL); grades are removed (CASCADE).
  const { error } = await user.supabase.from("subjects").delete().eq("id", id)
  if (error) {
    console.error("[deleteSubject]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}
