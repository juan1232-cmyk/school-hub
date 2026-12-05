import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import type { Database } from "@/lib/database.types"
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env"

/** Paths reachable without a session. */
const PUBLIC_PATHS = ["/login", "/auth/"]
/** Machine endpoints that authenticate themselves (CRON_SECRET or session check inside). */
const SELF_AUTH_PATHS = ["/api/cron/", "/api/sync"]

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p))
}

function isSelfAuthenticated(pathname: string): boolean {
  return SELF_AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p))
}

/**
 * Refreshes the Supabase session cookie on every request and sends visitors
 * without a session to /login.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database>(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options)
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value)
      },
    },
  })

  // Do not add code between createServerClient and getClaims: it validates
  // (and if needed refreshes) the session for this request.
  const { data } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims?.sub)
  const { pathname, searchParams } = request.nextUrl

  // If Supabase sent the login link to the site root (redirect URL not allow-listed),
  // forward its code to the confirm handler instead of losing it.
  if (!pathname.startsWith("/auth/") && !pathname.startsWith("/api/") && (searchParams.has("code") || searchParams.has("token_hash"))) {
    const url = request.nextUrl.clone()
    url.pathname = "/auth/confirm"
    return NextResponse.redirect(url)
  }

  if (!signedIn && !isPublic(pathname) && !isSelfAuthenticated(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = ""
    if (pathname !== "/") url.searchParams.set("next", pathname)
    const redirect = NextResponse.redirect(url)
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    return redirect
  }

  if (signedIn && pathname === "/login") {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    url.search = ""
    const redirect = NextResponse.redirect(url)
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    return redirect
  }

  return response
}
