"use server"

import { revalidatePath } from "next/cache"

import { fail, okEmpty, type ActionResult } from "@/lib/action-result"
import { getSessionUser } from "@/lib/auth"
import { es } from "@/lib/i18n/es"
import { studyPrefsSchema } from "@/lib/study-prefs"

export async function saveStudyPrefs(raw: unknown): Promise<ActionResult> {
  const user = await getSessionUser()
  if (!user) return fail(es.common.notSignedIn)
  const parsed = studyPrefsSchema.safeParse(raw)
  if (!parsed.success) {
    const errors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path.map(String).join(".")
      const message =
        issue.message === "windowOrder"
          ? es.ajustes.study.errors.windowOrder
          : issue.message === "windowTooShort"
            ? es.ajustes.study.errors.windowTooShort
            : es.ajustes.study.errors.range
      if (!errors[key]) errors[key] = message
    }
    return fail(es.common.invalidData, errors)
  }
  const { error } = await user.supabase
    .from("settings")
    .upsert({ user_id: user.id, study_prefs: parsed.data }, { onConflict: "user_id" })
  if (error) {
    console.error("[saveStudyPrefs]", error.message)
    return fail(es.common.genericError)
  }
  revalidatePath("/", "layout")
  return okEmpty()
}
