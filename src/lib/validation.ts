// Input validation shared by Server Actions. Messages come from the strings file.

import { z } from "zod"

import { isHexColor } from "@/lib/colors"
import { isDateKey, isTimeKey } from "@/lib/dates"
import { parseDecimal } from "@/lib/grades"
import { es } from "@/lib/i18n/es"
import { MISTAKE_REASONS } from "@/lib/practice"
import { ITEM_STATUSES, ITEM_TYPES } from "@/lib/types"

const s = es

const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.trim())
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null)

const dateKey = z.string().refine(isDateKey, { error: s.item.errors.invalidDate })
const timeKey = z.string().refine(isTimeKey, { error: s.item.errors.invalidTime })

const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), { error: s.item.errors.invalidUrl })
  .transform((v) => (v === "" ? null : v))

export const itemInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: s.item.errors.titleRequired })
      .max(300, { error: s.item.errors.titleTooLong }),
    type: z.enum(ITEM_TYPES),
    subjectId: z.uuid().nullable(),
    date: dateKey.nullable(),
    allDay: z.boolean(),
    startTime: timeKey.nullable(),
    endTime: timeKey.nullable(),
    description: optionalText(5000),
    url: httpUrl.nullable().optional().transform((v) => v ?? null),
    status: z.enum(ITEM_STATUSES),
  })
  .superRefine((v, ctx) => {
    if (v.date && !v.allDay && !v.startTime) {
      ctx.addIssue({ code: "custom", path: ["startTime"], message: s.item.errors.invalidTime })
    }
    if (!v.allDay && v.startTime && v.endTime && v.endTime <= v.startTime) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: s.item.errors.endBeforeStart })
    }
  })

export type ItemInput = z.infer<typeof itemInputSchema>

/** A calendar drag/resize: date keys for all-day events, ISO datetimes otherwise. */
export const moveItemSchema = z
  .object({
    id: z.uuid(),
    allDay: z.boolean(),
    start: z.string().max(40),
    end: z.string().max(40).nullable(),
  })
  .superRefine((v, ctx) => {
    const valid = (value: string) =>
      v.allDay ? isDateKey(value) : z.iso.datetime({ offset: true }).safeParse(value).success
    if (!valid(v.start)) ctx.addIssue({ code: "custom", path: ["start"], message: s.item.errors.invalidDate })
    if (v.end !== null && !valid(v.end)) ctx.addIssue({ code: "custom", path: ["end"], message: s.item.errors.invalidDate })
  })

export const studyBlocksSchema = z.object({
  examId: z.uuid(),
  blocks: z
    .array(
      z
        .object({ start: z.iso.datetime({ offset: true }), end: z.iso.datetime({ offset: true }) })
        .refine((b) => {
          const minutes = (new Date(b.end).getTime() - new Date(b.start).getTime()) / 60_000
          return minutes >= 5 && minutes <= 240
        }),
    )
    .min(1)
    .max(12),
})

export const mistakeSchema = z.object({
  id: z.uuid(),
  subjectId: z.uuid(),
  title: z.string().trim().min(1).max(300),
  reason: z.enum(MISTAKE_REASONS),
  photo: z.string().max(400_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).nullable(),
})

export const mockSchema = z
  .object({
    id: z.uuid(),
    subjectId: z.uuid(),
    examId: z.uuid().nullable(),
    problems: z.number().int().min(1).max(30),
    correct: z.number().int().min(0),
  })
  .refine((m) => m.correct <= m.problems)

/** A finished study timer. Starts are accepted up to a week back, in case it was saved later. */
export const studySessionSchema = z
  .object({
    id: z.uuid(),
    blockId: z.uuid().nullable(),
    examId: z.uuid().nullable(),
    subjectId: z.uuid().nullable(),
    plannedMinutes: z.number().int().min(1).max(240),
    startedAt: z.number().int(),
    minutes: z.number().int().min(1).max(240),
    /** The work itself was finished (mock corrected, every mistake redone), however long it took. */
    completed: z.boolean(),
  })
  .refine((s) => {
    const now = Date.now()
    return s.startedAt > now - 7 * 86_400_000 && s.startedAt + s.minutes * 60_000 <= now + 5 * 60_000
  })

export const subjectInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: s.asignaturas.errors.nameRequired })
    .max(120, { error: s.asignaturas.errors.nameTooLong }),
  shortName: z
    .string()
    .trim()
    .max(24, { error: s.asignaturas.errors.shortNameTooLong })
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  color: z.string().refine(isHexColor, { error: s.asignaturas.errors.invalidColor }),
  teacher: optionalText(200),
})

export type SubjectInput = z.infer<typeof subjectInputSchema>

const decimal = (message: string) =>
  z.union([z.number(), z.string()]).transform((v, ctx) => {
    const n = typeof v === "number" ? v : parseDecimal(v)
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: "custom", message })
      return z.NEVER
    }
    return n
  })

export const gradeInputSchema = z
  .object({
    subjectId: z.uuid({ error: s.notas.errors.subjectRequired }),
    title: z.string().trim().min(1, { error: s.notas.errors.titleRequired }).max(300),
    score: decimal(s.notas.errors.scoreInvalid).pipe(z.number().min(0, { error: s.notas.errors.scoreInvalid }).max(100000)),
    maxScore: decimal(s.notas.errors.maxInvalid).pipe(z.number().gt(0, { error: s.notas.errors.maxInvalid }).max(100000)),
    weight: decimal(s.notas.errors.weightInvalid).pipe(z.number().min(0, { error: s.notas.errors.weightInvalid }).max(10000)),
    date: dateKey.nullable(),
    /** The exam this grade belongs to; it is ticked off when the grade is saved. */
    examId: z.uuid().nullable().optional(),
  })

export type GradeInput = z.infer<typeof gradeInputSchema>

export const gradeWeightSchema = z.object({
  id: z.uuid(),
  weight: decimal(s.notas.errors.weightInvalid).pipe(z.number().min(0, { error: s.notas.errors.weightInvalid }).max(10000)),
})

/** Field errors keyed by the first path segment, first message wins. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_"
    if (!out[key]) out[key] = issue.message
  }
  return out
}
