"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"

import { fail, ok, okEmpty, type ActionResult } from "@/lib/action-result"
import { es } from "@/lib/i18n/es"
import { safeNextPath } from "@/lib/safe-next"
import { createClient } from "@/lib/supabase/server"

const emailSchema = z.object({
  email: z.email({ error: es.login.errors.invalidEmail }).max(320),
  next: z.string().max(500).optional(),
})

const codeSchema = z.object({
  email: z.email({ error: es.login.errors.invalidEmail }).max(320),
  code: z.string().trim().regex(/^\d{6,10}$/, { error: es.login.errors.invalidCode }),
  next: z.string().max(500).optional(),
})

/** Optional single-user lock: only this address may receive login links. */
function isAllowedEmail(email: string): boolean {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase()
  return !owner || owner === email.trim().toLowerCase()
}

async function requestOrigin(): Promise<string> {
  const h = await headers()
  const origin = h.get("origin")
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
  return `${proto}://${host}`
}

export async function sendMagicLink(raw: unknown): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(raw)
  if (!parsed.success) return fail(es.login.errors.invalidEmail)
  const { email } = parsed.data
  // Same answer for allowed and other addresses, so the page does not reveal who has access.
  if (!isAllowedEmail(email)) return okEmpty()

  const next = safeNextPath(parsed.data.next)
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${await requestOrigin()}/auth/confirm?next=${encodeURIComponent(next)}`,
      shouldCreateUser: true,
    },
  })
  if (error) {
    console.error("[sendMagicLink]", error.code ?? error.status, error.message)
    if (error.status === 429 || error.code === "over_email_send_rate_limit") return fail(es.login.errors.rateLimited)
    return fail(es.login.errors.sendFailed)
  }
  return okEmpty()
}

export async function verifyEmailCode(raw: unknown): Promise<ActionResult<{ next: string }>> {
  const parsed = codeSchema.safeParse(raw)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? es.login.errors.invalidCode)
  if (!isAllowedEmail(parsed.data.email)) return fail(es.login.errors.invalidCode)
  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.code, type: "email" })
  if (error) return fail(es.login.errors.invalidCode)
  return ok({ next: safeNextPath(parsed.data.next) })
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login")
}
