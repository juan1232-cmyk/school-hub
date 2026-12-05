import { z } from "zod"

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

function minutesOf(t: string): number {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + m
}

const windowSchema = z.object({ start: time, end: time })

export const studyPrefsSchema = z
  .object({
    blocksPerExam: z.number().int().min(1).max(12),
    blockMinutes: z.number().int().min(15).max(180),
    daysBefore: z.number().int().min(1).max(21),
    maxPerDay: z.number().int().min(1).max(6),
    breakMinutes: z.number().int().min(0).max(120),
    weekday: windowSchema,
    weekend: windowSchema,
  })
  .superRefine((p, ctx) => {
    for (const key of ["weekday", "weekend"] as const) {
      const w = p[key]
      const length = minutesOf(w.end) - minutesOf(w.start)
      if (length <= 0) {
        ctx.addIssue({ code: "custom", path: [key, "end"], message: "windowOrder" })
      } else if (length < p.blockMinutes) {
        ctx.addIssue({ code: "custom", path: [key, "end"], message: "windowTooShort" })
      }
    }
  })

export type StudyPrefs = z.infer<typeof studyPrefsSchema>

export const DEFAULT_STUDY_PREFS: StudyPrefs = {
  blocksPerExam: 4,
  blockMinutes: 45,
  daysBefore: 6,
  maxPerDay: 2,
  breakMinutes: 15,
  weekday: { start: "17:00", end: "20:00" },
  weekend: { start: "10:00", end: "13:00" },
}

/** Reads stored preferences, falling back to the defaults for anything missing or invalid. */
export function resolveStudyPrefs(stored: unknown): StudyPrefs {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return DEFAULT_STUDY_PREFS
  const merged = { ...DEFAULT_STUDY_PREFS, ...(stored as Record<string, unknown>) }
  const parsed = studyPrefsSchema.safeParse(merged)
  return parsed.success ? parsed.data : DEFAULT_STUDY_PREFS
}
