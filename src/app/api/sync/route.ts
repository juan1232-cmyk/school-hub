import { NextResponse, type NextRequest } from "next/server"

import { getSessionUser } from "@/lib/auth"
import { es } from "@/lib/i18n/es"
import { syncUser } from "@/lib/moodle/run"
import { AdminConfigError } from "@/lib/supabase/admin"
import { CryptoConfigError } from "@/lib/crypto"

export const dynamic = "force-dynamic"
export const maxDuration = 60
export const preferredRegion = "cdg1"

const AUTO_INTERVAL_MS = 15 * 60 * 1000

/**
 * POST /api/sync - sync the signed-in user's aula virtual.
 * Body { force: true } (the "Sincronizar" button) always runs; without it
 * (app open) it only runs when the last sync is older than 15 minutes.
 */
export async function POST(request: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ status: "unauthorized", message: es.common.notSignedIn }, { status: 401 })

  let force = false
  try {
    const body = (await request.json()) as { force?: unknown }
    force = body?.force === true
  } catch {
    // Empty body: automatic sync.
  }

  try {
    const result = await syncUser(user.id, { minIntervalMs: force ? 0 : AUTO_INTERVAL_MS })
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    if (error instanceof AdminConfigError || error instanceof CryptoConfigError) {
      return NextResponse.json({ status: "failed", message: es.ajustes.moodle.errors.serverMisconfigured, needsReconnect: false }, { status: 500 })
    }
    console.error("[api/sync]", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ status: "failed", message: es.sync.failed, needsReconnect: false }, { status: 500 })
  }
}
