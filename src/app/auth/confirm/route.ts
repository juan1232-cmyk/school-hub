import type { EmailOtpType } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"

import { safeNextPath } from "@/lib/safe-next"
import { createClient } from "@/lib/supabase/server"

const OTP_TYPES: EmailOtpType[] = ["email", "magiclink", "signup", "invite", "recovery", "email_change"]

/**
 * Landing point of the login email. Supports both link formats:
 * - token_hash + type (works when the link is opened on another device),
 * - code (PKCE, same browser that asked for the link).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const next = safeNextPath(searchParams.get("next"))
  const tokenHash = searchParams.get("token_hash")
  const type = searchParams.get("type") as EmailOtpType | null
  const code = searchParams.get("code")

  const supabase = await createClient()
  let ok = false
  let email: string | null = null
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (error) console.error("[auth/confirm] verifyOtp:", error.code ?? error.status, error.message)
    ok = !error
    email = data.user?.email ?? null
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) console.error("[auth/confirm] exchangeCode:", error.code ?? error.status, error.message)
    ok = !error
    email = data.user?.email ?? null
  }

  // Single-user lock: any other account that somehow signs in is signed out again.
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase()
  if (ok && owner && email?.toLowerCase() !== owner) {
    console.error("[auth/confirm] rejected a sign-in that is not OWNER_EMAIL")
    await supabase.auth.signOut()
    ok = false
  }

  const target = request.nextUrl.clone()
  target.search = ""
  if (ok) {
    const [pathname, query] = next.split("?")
    target.pathname = pathname
    if (query) target.search = `?${query}`
  } else {
    target.pathname = "/login"
    target.searchParams.set("error", "link")
  }
  return NextResponse.redirect(target)
}
