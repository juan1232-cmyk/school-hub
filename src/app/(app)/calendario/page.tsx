import { z } from "zod"

import { requireUser } from "@/lib/auth"
import { getItem, getItems, getStudyPrefs } from "@/lib/data"
import { addMadridDays } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { planStudyBlocks } from "@/lib/planner"

import { CalendarClient, type StudyProposal } from "./calendar-client"

export const metadata = { title: es.calendar.title }

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const user = await requireUser()
  const params = await searchParams
  const now = new Date()
  const items = await getItems(user.supabase, { from: addMadridDays(now, -365), includeUndated: false })

  let proposal: StudyProposal | null = null
  const planId = typeof params.plan === "string" && z.uuid().safeParse(params.plan).success ? params.plan : null
  if (planId) {
    const exam = items.find((i) => i.id === planId) ?? (await getItem(user.supabase, planId))
    if (exam) {
      if (exam.type !== "exam" || !exam.start_at) {
        proposal = { examId: exam.id, examTitle: exam.title, blocks: [], wanted: 0, existing: 0, examPast: false, notExam: true }
      } else {
        const prefs = await getStudyPrefs(user.supabase)
        const plan = planStudyBlocks({ id: exam.id, start_at: exam.start_at, all_day: exam.all_day }, items, prefs, now)
        proposal = { examId: exam.id, examTitle: exam.title, ...plan, notExam: false }
      }
    }
  }

  return (
    <div className="grid gap-5">
      <h1 className="type-title text-[26px] md:text-[32px]">{es.calendar.title}</h1>
      <CalendarClient items={items} proposal={proposal} />
    </div>
  )
}
