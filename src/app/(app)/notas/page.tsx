import { AskCard } from "@/components/grades/ask-card"
import { AddGradeButton } from "@/components/grades/grade-dialog"
import { GradeFeed } from "@/components/grades/grade-feed"
import { EmptyState, PageHeader } from "@/components/page-header"
import { requireUser } from "@/lib/auth"
import { getGrades, getItems, getSubjects } from "@/lib/data"
import { formatShortDay, madridDateKey } from "@/lib/dates"
import { buildFeed, formatDelta, weekChange, type AskSubject } from "@/lib/grade-feed"
import { formatAverage, overallAverage, weightedAverage } from "@/lib/grades"
import { es } from "@/lib/i18n/es"

export const metadata = { title: es.notas.title }

export default async function NotasPage() {
  const user = await requireUser()
  const now = new Date()
  const [subjects, grades, upcoming] = await Promise.all([
    getSubjects(user.supabase),
    getGrades(user.supabase),
    getItems(user.supabase, { from: now }),
  ])

  const exams = upcoming
    .filter((i) => i.type === "exam" && i.start_at)
    .sort((a, b) => Date.parse(a.start_at!) - Date.parse(b.start_at!))

  const askSubjects: AskSubject[] = subjects.map((s) => {
    const own = grades.filter((g) => g.subject_id === s.id)
    const exam = exams.find((e) => e.subject_id === s.id)
    return {
      id: s.id,
      name: s.name,
      average: weightedAverage(own),
      weightSum: own.reduce((sum, g) => sum + (g.weight > 0 && g.max_score > 0 ? g.weight : 0), 0),
      nextExam: exam ? { title: exam.title, when: formatShortDay(exam.start_at!) } : null,
    }
  })
  const overall = overallAverage(askSubjects.map((s) => s.average))
  const week = weekChange(grades, now)
  const feed = buildFeed(grades)
  const subjectInfo = Object.fromEntries(subjects.map((s) => [s.id, { name: s.name, color: s.color }]))

  return (
    <div>
      <PageHeader title={es.notas.title} actions={subjects.length ? <AddGradeButton /> : null} />

      {!subjects.length ? (
        <EmptyState>{es.notas.errors.needSubjects}</EmptyState>
      ) : (
        <div className="grid gap-8">
          <div className="grid gap-1">
            <span className="text-sm text-muted-foreground">{es.notas.overall}</span>
            {overall === null ? (
              <span className="text-muted-foreground">{es.asignaturas.noGrades}</span>
            ) : (
              <span className="chrome-text text-[64px] leading-none font-semibold tracking-tight tabular">{formatAverage(overall)}</span>
            )}
            {week !== null && Math.round(week * 100) !== 0 ? (
              <span className="text-sm text-muted-foreground tabular">{formatDelta(week)} esta semana</span>
            ) : null}
          </div>

          {grades.length ? <AskCard subjects={askSubjects} /> : null}

          {feed.length === 0 ? (
            <EmptyState>{es.notas.empty}</EmptyState>
          ) : (
            <GradeFeed entries={feed} subjects={subjectInfo} todayKey={madridDateKey(now)} />
          )}
        </div>
      )}
    </div>
  )
}
