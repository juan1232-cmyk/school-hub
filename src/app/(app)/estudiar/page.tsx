import { StudyTimer, type StudyChoice } from "@/components/study/study-timer"
import { nextExams } from "@/lib/agenda"
import { requireUser } from "@/lib/auth"
import { getItems, getStudyPrefs, getSubjects } from "@/lib/data"
import { addMadridDays, madridDateKey, startOfMadridDay } from "@/lib/dates"
import { OVERDUE_WINDOW_DAYS } from "@/lib/agenda"
import { es } from "@/lib/i18n/es"
import { blockMinutes, examProgress } from "@/lib/study"
import type { Item } from "@/lib/types"

export const metadata = { title: es.study.title }

export default async function EstudiarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const user = await requireUser()
  const params = await searchParams
  const now = new Date()
  const today = startOfMadridDay(now)
  const [items, subjects, prefs] = await Promise.all([
    getItems(user.supabase, { from: addMadridDays(today, -OVERDUE_WINDOW_DAYS), to: addMadridDays(today, 400) }),
    getSubjects(user.supabase),
    getStudyPrefs(user.supabase),
  ])

  const exams = nextExams(items, now, 5)
  const pendingBlock = (id: string | null | undefined): Item | undefined =>
    items.find((i) => i.id === id && i.type === "study_block" && i.status === "pendiente")

  const forExam = (exam: Item): StudyChoice => {
    const progress = examProgress(items, exam.id, now)
    const block = pendingBlock(progress.nextBlockId)
    return {
      key: exam.id,
      examId: exam.id,
      blockId: block?.id ?? null,
      subjectId: exam.subject_id,
      title: exam.title,
      minutes: (block && blockMinutes(block)) || prefs.blockMinutes,
      done: progress.done,
      total: progress.total,
    }
  }

  const choices: StudyChoice[] = [
    ...exams.map(forExam),
    ...subjects.map((s) => ({
      key: s.id,
      examId: null,
      blockId: null,
      subjectId: s.id,
      title: s.name,
      minutes: prefs.blockMinutes,
      done: 0,
      total: 0,
    })),
  ]

  // Opened from one session: that exact one, else today's next session, else the closest exam.
  const requested = pendingBlock(typeof params.bloque === "string" ? params.bloque : null)
  const todayKey = madridDateKey(now)
  const todays = items.find(
    (i) => i.type === "study_block" && i.status === "pendiente" && i.start_at && madridDateKey(i.start_at) === todayKey,
  )
  const block = requested ?? (params.examen ? undefined : todays)
  let initial = choices[0]?.key ?? ""
  if (block) {
    const index = choices.findIndex((c) => c.examId !== null && c.examId === block.parent_item_id)
    const minutes = blockMinutes(block) || prefs.blockMinutes
    if (index >= 0) {
      choices[index] = { ...choices[index], blockId: block.id, minutes }
      initial = choices[index].key
    } else {
      choices.unshift({
        key: block.id,
        examId: block.parent_item_id,
        blockId: block.id,
        subjectId: block.subject_id,
        title: block.title,
        minutes,
        done: 0,
        total: 0,
      })
      initial = block.id
    }
  } else if (typeof params.examen === "string" && choices.some((c) => c.key === params.examen)) {
    initial = params.examen
  }

  return <StudyTimer key={initial} choices={choices} initialKey={initial} />
}
