import "server-only"

import { redirect } from "next/navigation"

import { createClient } from "@/lib/supabase/server"

export type ServerSupabase = Awaited<ReturnType<typeof createClient>>

export interface SessionUser {
  id: string
  email: string | null
  supabase: ServerSupabase
}

/** Verified user for the current request, or null. getClaims() validates the JWT. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const sub = data?.claims?.sub
  if (error || typeof sub !== "string") return null
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null
  return { id: sub, email, supabase }
}

/** For pages: the user, or a redirect to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) redirect("/login")
  return user
}
