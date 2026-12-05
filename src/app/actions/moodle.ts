"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { fail, ok, okEmpty, type ActionResult } from "@/lib/action-result"
import { getSessionUser, type SessionUser } from "@/lib/auth"
import { encryptSecret } from "@/lib/crypto"
import { es } from "@/lib/i18n/es"
import { callMoodle, isValidTokenFormat, requestToken } from "@/lib/moodle/client"
import { moodleErrorMessage } from "@/lib/moodle/errors"
import { cleanName } from "@/lib/moodle/text"
import type { SiteInfo } from "@/lib/moodle/types"
import { normalizeBaseUrl } from "@/lib/moodle/url"
import { createAdminClient } from "@/lib/supabase/admin"

// The Moodle password is only ever held in memory for the duration of the
// login/token.php request. It is never stored, returned or logged.

const passwordSchema = z.object({
  baseUrl: z.string().max(500),
  username: z.string().trim().min(1, { error: es.ajustes.moodle.errors.usernameRequired }).max(200),
  password: z.string().min(1, { error: es.ajustes.moodle.errors.passwordRequired }).max(500),
})

const tokenSchema = z.object({
  baseUrl: z.string().max(500),
  token: z
    .string()
    .trim()
    .refine(isValidTokenFormat, { error: es.ajustes.moodle.errors.tokenInvalidFormat }),
})

const disconnectSchema = z.object({ deleteData: z.boolean() })

function refresh() {
  revalidatePath("/", "layout")
}

function firstErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_")
    if (!out[key]) out[key] = issue.message
  }
  return out
}

/** Verifies the token against Moodle and stores it encrypted. */
async function saveConnection(user: SessionUser, baseUrl: string, token: string): Promise<ActionResult<{ siteName: string }>> {
  let site: SiteInfo
  try {
    site = await callMoodle<SiteInfo>(baseUrl, token, "core_webservice_get_site_info")
  } catch (error) {
    return fail(moodleErrorMessage(error))
  }
  if (!site || typeof site.userid !== "number") return fail(es.ajustes.moodle.errors.invalidResponse)

  let encrypted: string
  let admin: ReturnType<typeof createAdminClient>
  try {
    encrypted = encryptSecret(token)
    admin = createAdminClient()
  } catch {
    return fail(es.ajustes.moodle.errors.serverMisconfigured)
  }

  // Connecting a different aula virtual or account: keep the old imported data,
  // but turn it into manual data so it can never be confused with the new site's ids.
  const { data: previous } = await admin
    .from("moodle_connection")
    .select("base_url,moodle_user_id")
    .eq("user_id", user.id)
    .maybeSingle()
  const { count: moodleItems } = await user.supabase
    .from("items")
    .select("id", { count: "exact", head: true })
    .eq("source", "moodle")
  const siteChanged = previous
    ? previous.base_url !== baseUrl || (previous.moodle_user_id !== null && Number(previous.moodle_user_id) !== site.userid)
    : (moodleItems ?? 0) > 0
  if (siteChanged) {
    const results = await Promise.all([
      user.supabase.from("items").update({ source: "manual", external_id: null }).eq("source", "moodle"),
      user.supabase.from("grades").update({ source: "manual", external_id: null }).eq("source", "moodle"),
      user.supabase.from("subjects").update({ moodle_course_id: null, moodle_name: null }).not("moodle_course_id", "is", null),
    ])
    const failed = results.find((r) => r.error)
    if (failed?.error) {
      console.error("[connectMoodle] detaching old data:", failed.error.message)
      return fail(es.common.genericError)
    }
  }

  const siteName = cleanName(site.sitename) || baseUrl
  const { error } = await admin.from("moodle_connection").upsert(
    {
      user_id: user.id,
      base_url: baseUrl,
      token_encrypted: encrypted,
      moodle_user_id: site.userid,
      site_name: siteName,
      needs_reconnect: false,
      last_error: null,
      sync_started_at: null,
      ...(siteChanged ? { last_sync_at: null } : {}),
    },
    { onConflict: "user_id" },
  )
  if (error) {
    console.error("[connectMoodle] saving connection:", error.message)
    return fail(es.common.genericError)
  }
  refresh()
  return ok({ siteName })
}

export async function connectMoodle(raw: unknown): Promise<ActionResult<{ siteName: string }>> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = passwordSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, firstErrors(parsed.error))
  const normalized = normalizeBaseUrl(parsed.data.baseUrl)
  if (!normalized.ok) return fail(es.ajustes.moodle.errors.invalidUrl, { baseUrl: es.ajustes.moodle.errors.invalidUrl })

  let token: string
  try {
    token = await requestToken(normalized.url, parsed.data.username, parsed.data.password)
  } catch (error) {
    return fail(moodleErrorMessage(error))
  }
  return saveConnection(user, normalized.url, token)
}

export async function connectMoodleWithToken(raw: unknown): Promise<ActionResult<{ siteName: string }>> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = tokenSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData, firstErrors(parsed.error))
  const normalized = normalizeBaseUrl(parsed.data.baseUrl)
  if (!normalized.ok) return fail(es.ajustes.moodle.errors.invalidUrl, { baseUrl: es.ajustes.moodle.errors.invalidUrl })
  return saveConnection(user, normalized.url, parsed.data.token)
}

export async function disconnectMoodle(raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = disconnectSchema.safeParse(raw)
  if (!parsed.success) return fail(es.common.invalidData)

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return fail(es.ajustes.moodle.errors.serverMisconfigured)
  }
  const { error } = await admin.from("moodle_connection").delete().eq("user_id", user.id)
  if (error) {
    console.error("[disconnectMoodle]", error.message)
    return fail(es.common.genericError)
  }

  if (parsed.data.deleteData) {
    const results = await Promise.all([
      user.supabase.from("items").delete().eq("source", "moodle"),
      user.supabase.from("grades").delete().eq("source", "moodle"),
    ])
    const failed = results.find((r) => r.error)
    if (failed?.error) {
      console.error("[disconnectMoodle] deleting data:", failed.error.message)
      return fail(es.common.genericError)
    }
  }
  refresh()
  return okEmpty()
}
