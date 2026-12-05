import "server-only"

import { decryptSecret } from "@/lib/crypto"
import { createMoodleClient } from "@/lib/moodle/client"
import { createSupabaseSyncStore } from "@/lib/moodle/store"
import { runSync, type SyncOptions, type SyncResult } from "@/lib/moodle/sync"
import { createAdminClient } from "@/lib/supabase/admin"

/** Runs one sync for a user against the real Moodle and Supabase. Server-only. */
export async function syncUser(userId: string, options: SyncOptions = {}): Promise<SyncResult> {
  const db = createAdminClient()
  return runSync(
    userId,
    {
      store: createSupabaseSyncStore(db),
      createClient: (baseUrl, token) => createMoodleClient(baseUrl, token),
      decryptToken: (encrypted) => decryptSecret(encrypted),
    },
    options,
  )
}
