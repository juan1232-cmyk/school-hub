"use server"

import { revalidatePath } from "next/cache"

import { fail, ok, okEmpty, type ActionResult } from "@/lib/action-result"
import { getSessionUser } from "@/lib/auth"
import { es } from "@/lib/i18n/es"
import { moveToTimes, sameInstant, wallTimeToTimes } from "@/lib/item-times"
import { ITEM_COLUMNS, asItem, type Item, type ItemStatus } from "@/lib/types"
import { fieldErrors, itemInputSchema, moveItemSchema, studyBlocksSchema } from "@/lib/validation"
import { z } from "zod"

function refresh() {
  revalidatePath("/", "layout")
}

async function loadOwnItem(supabase: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>["supabase"], id: string): Promise<Item | null> {
  const { data, error } = await supabase.from("items").select(ITEM_COLUMNS).eq("id", id).maybeSingle()
  if (error) throw new Error(error.message)
  return data ? asItem(data) : null
}

export async function createItem(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = itemInputSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, fieldErrors(parsed.error))
  const input = parsed.data
  const times = wallTimeToTimes(input)

  const { data, error } = await user.supabase
    .from("items")
    .insert({
      user_id: user.id,
      source: "manual",
      title: input.title,
      type: input.type,
      subject_id: input.subjectId,
      ...times,
      description: input.description,
      url: input.url,
      status: input.status,
    })
    .select("id")
    .single()
  if (error || !data) {
    console.error("[createItem]", error?.message)
    return fail(es.common.genericError)
  }
  refresh()
  return ok({ id: data.id })
}

export async function updateItem(id: string, raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const parsed = itemInputSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, fieldErrors(parsed.error))
  const input = parsed.data

  const existing = await loadOwnItem(user.supabase, id)
  if (!existing) return fail(es.common.notFound)
  const times = wallTimeToTimes(input)

  const protectedChanged =
    input.title !== existing.title ||
    input.type !== existing.type ||
    input.subjectId !== existing.subject_id ||
    times.all_day !== existing.all_day ||
    !sameInstant(times.start_at, existing.start_at) ||
    !sameInstant(times.end_at, existing.end_at)

  const isMoodle = existing.source === "moodle"
  const update = {
    title: input.title,
    type: input.type,
    subject_id: input.subjectId,
    ...times,
    status: input.status,
    // Description and link of Moodle items always follow Moodle.
    ...(isMoodle ? {} : { description: input.description, url: input.url }),
    user_edited: existing.user_edited || (isMoodle && protectedChanged),
  }

  const { error } = await user.supabase.from("items").update(update).eq("id", id)
  if (error) {
    console.error("[updateItem]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}

export async function setItemStatus(id: string, status: ItemStatus): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success || !["pendiente", "hecha"].includes(status)) return fail(es.common.invalidData)
  // "entregada" only ever comes from Moodle.
  const { error } = await user.supabase.from("items").update({ status }).eq("id", id).neq("status", "entregada")
  if (error) {
    console.error("[setItemStatus]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}

export async function moveItem(raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = moveItemSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData)
  const move = parsed.data

  const existing = await loadOwnItem(user.supabase, move.id)
  if (!existing) return fail(es.common.notFound)
  let times
  try {
    times = moveToTimes(move, existing)
  } catch {
    return fail(es.item.errors.invalidDate)
  }

  const { error } = await user.supabase
    .from("items")
    .update({ ...times, user_edited: existing.user_edited || existing.source === "moodle" })
    .eq("id", move.id)
  if (error) {
    console.error("[moveItem]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}

export async function deleteItem(id: string): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  if (!z.uuid().safeParse(id).success) return fail(es.common.notFound)
  const existing = await loadOwnItem(user.supabase, id)
  if (!existing) return fail(es.common.notFound)
  if (existing.source === "moodle") return fail(es.item.moodleCannotDelete)

  // Study blocks hanging from this item are removed by ON DELETE CASCADE.
  const { error } = await user.supabase.from("items").delete().eq("id", id)
  if (error) {
    console.error("[deleteItem]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return okEmpty()
}

export async function acceptStudyPlan(raw: unknown): Promise<ActionResult<{ created: number }>> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = studyBlocksSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData)
  const { examId, blocks } = parsed.data

  const exam = await loadOwnItem(user.supabase, examId)
  if (!exam) return fail(es.common.notFound)
  if (exam.type !== "exam") return fail(es.calendar.proposal.notExam)
  const cutoff = Date.now() - 10 * 60_000
  if (blocks.some((b) => new Date(b.start).getTime() < cutoff)) return fail(es.common.invalidData)

  const title = es.item.studyBlockTitle(exam.title).slice(0, 300)
  const { error } = await user.supabase.from("items").insert(
    blocks.map((b) => ({
      user_id: user.id,
      source: "planner",
      type: "study_block",
      title,
      subject_id: exam.subject_id,
      start_at: new Date(b.start).toISOString(),
      end_at: new Date(b.end).toISOString(),
      all_day: false,
      status: "pendiente",
      parent_item_id: exam.id,
    })),
  )
  if (error) {
    console.error("[acceptStudyPlan]", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return ok({ created: blocks.length })
}
