import { timingSafeEqual } from "node:crypto"

import { NextResponse, type NextRequest } from "next/server"

import { syncUser } from "@/lib/moodle/run"
import { createAdminClient } from "@/lib/supabase/admin"

export const dynamic = "force-dynamic"
export const maxDuration = 60
export const preferredRegion = "cdg1"

/** Stop starting new users after this long, to finish inside maxDuration. */
const TIME_BUDGET_MS = 45_000
/** Skip users synced very recently (e.g. by the app being opened). */
const MIN_INTERVAL_MS = 10 * 60 * 1000

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const header = request.headers.get("authorization") ?? ""
  const expected = Buffer.from(`Bearer ${secret}`)
  const received = Buffer.from(header)
  return received.length === expected.length && timingSafeEqual(received, expected)
}

/**
 * GET /api/cron/sync - called every 30 minutes by Supabase pg_cron + pg_net
 * with "Authorization: Bearer <CRON_SECRET>". Syncs every connected user.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const started = Date.now()
  const admin = createAdminClient()
  const { data, error } = await admin.from("moodle_connection").select("user_id").eq("needs_reconnect", false)
  if (error) {
    console.error("[cron/sync]", error.message)
    return NextResponse.json({ error: "database" }, { status: 500 })
  }

  const summary = { users: data?.length ?? 0, ok: 0, partial: 0, skipped: 0, failed: 0, deferred: 0 }
  for (const row of data ?? []) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      summary.deferred++
      continue
    }
    try {
      const result = await syncUser(row.user_id, { minIntervalMs: MIN_INTERVAL_MS })
      summary[result.status]++
    } catch (e) {
      summary.failed++
      console.error("[cron/sync] user failed:", e instanceof Error ? e.message : "unknown")
    }
  }
  return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } })
}
