import { StudyTimer, type StudyChoice } from "@/components/study/study-timer"
import { nextExams, OVERDUE_WINDOW_DAYS } from "@/lib/agenda"
import { requireUser } from "@/lib/auth"
import { getItems, getMistakePhotos, getPractice, getStudyPrefs, getSubjects } from "@/lib/data"
import { addMadridDays, madridDateKey, startOfMadridDay } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { dueMistakes, suggestMode, type StudyMode } from "@/lib/practice"
import { blockMinutes, examProgress } from "@/lib/study"
import type { Item } from "@/lib/types"

type PlainChoice = Omit<StudyChoice, "mode">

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
  const [items, subjects, prefs, practice] = await Promise.all([
    getItems(user.supabase, { from: addMadridDays(today, -OVERDUE_WINDOW_DAYS), to: addMadridDays(today, 400) }),
    getSubjects(user.supabase),
    getStudyPrefs(user.supabase),
    getPractice(user.supabase),
  ])

  const exams = nextExams(items, now, 5)
  const pendingBlock = (id: string | null | undefined): Item | undefined =>
    items.find((i) => i.id === id && i.type === "study_block" && i.status === "pendiente")

  const forExam = (exam: Item): PlainChoice => {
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

  const choices: PlainChoice[] = [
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

  if (typeof params.asignatura === "string" && choices.some((c) => c.key === params.asignatura)) initial = params.asignatura

  const due = dueMistakes(practice?.mistakes ?? [], now)
  const photos = await getMistakePhotos(user.supabase, due.map((m) => m.id))
  const modeFor = (c: PlainChoice): StudyMode =>
    practice && c.subjectId
      ? suggestMode({ dueCount: due.filter((m) => m.subject_id === c.subjectId).length, sessionsDone: c.examId ? c.done : 0 })
      : "ejercicios"

  return (
    <StudyTimer
      choices={choices.map((c) => ({ ...c, mode: modeFor(c) }))}
      initialKey={initial}
      practice={practice !== null}
      due={due.map((m) => ({ ...m, photo: photos[m.id] ?? null }))}
    />
  )
}
