import "server-only"

import { createClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/database.types"
import { getSupabaseUrl } from "@/lib/supabase/env"

export class AdminConfigError extends Error {
  constructor() {
    super("Falta SUPABASE_SERVICE_ROLE_KEY")
    this.name = "AdminConfigError"
  }
}

/**
 * Service-role client: bypasses Row Level Security. Server-only.
 * Every query made with it MUST filter by user_id explicitly.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new AdminConfigError()
  return createClient<Database>(getSupabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export type AdminClient = ReturnType<typeof createAdminClient>
