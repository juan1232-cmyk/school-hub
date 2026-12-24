import { ArrowRight, Play } from "lucide-react"
import Link from "next/link"

import { ExamStack } from "@/components/exam-stack"
import { ItemList } from "@/components/item-list"
import { AddExamButton } from "@/components/add-buttons"
import { PendingGrades } from "@/components/grades/pending-grades"
import { Card, EmptyState, Section } from "@/components/page-header"
import { SubjectChip } from "@/components/subject-chip"
import { StudyWeek } from "@/components/study/study-week"
import { Button } from "@/components/ui/button"
import { groupByDay, isOverdue, isTask, itemsOnDay, nextExams, OVERDUE_WINDOW_DAYS, weekWindow } from "@/lib/agenda"
import { requireUser } from "@/lib/auth"
import { getConnectionStatus, getItems, getPractice, getSubjects } from "@/lib/data"
import { addMadridDays, formatLongDay, greeting, madridDateKey, startOfMadridDay } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { formatNumber } from "@/lib/grades"
import { dueMistakes, mockGrade } from "@/lib/practice"
import { examProgress, examsWithoutGrade, studyWeek } from "@/lib/study"

export const metadata = { title: es.inicio.title }

export default async function InicioPage() {
  const user = await requireUser()
  const now = new Date()
  const today = startOfMadridDay(now)
  const [items, connection, subjects, practice] = await Promise.all([
    getItems(user.supabase, { from: addMadridDays(today, -OVERDUE_WINDOW_DAYS), to: addMadridDays(today, 400) }),
    getConnectionStatus(user.supabase),
    getSubjects(user.supabase),
    getPractice(user.supabase),
  ])

  const exams = nextExams(items, now, 5)
  const progress = Object.fromEntries(exams.map((e) => [e.id, examProgress(items, e.id, now)]))
  const mockGrades = Object.fromEntries(
    exams.flatMap((e) => {
      const last = practice?.mocks.find((m) => m.exam_id === e.id)
      return last ? [[e.id, formatNumber(mockGrade(last))]] : []
    }),
  )
  const due = dueMistakes(practice?.mistakes ?? [], now)
  const dueSubjects = subjects.map((subject) => ({ subject, count: due.filter((m) => m.subject_id === subject.id).length })).filter((s) => s.count)
  const withoutGrade = examsWithoutGrade(items, now)

  const todayItems = itemsOnDay(items, madridDateKey(now))
  const week = weekWindow(now)
  const weekGroups = groupByDay(items, week.start, week.end)
  const overdue = items.filter((i) => isOverdue(i, now))
  const next7 = items.filter((i) => {
    if (!i.start_at) return false
    const t = new Date(i.start_at).getTime()
    return t >= today.getTime() && t < addMadridDays(today, 7).getTime()
  })
  const examsNext7 = next7.filter((i) => i.type === "exam").length
  const tasksNext7 = next7.filter((i) => isTask(i) && i.status === "pendiente").length

  return (
    <div className="grid gap-10">
      <header className="grid gap-2">
        <p className="text-sm text-muted-foreground">{formatLongDay(now)}</p>
        <h1 className="text-[34px] font-semibold tracking-tight md:text-[44px]">{greeting(now)}</h1>
        <p className="text-sm text-muted-foreground">{es.inicio.summary(examsNext7, tasksNext7)}</p>
      </header>

      {!connection ? (
        <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-sm text-muted-foreground">{es.inicio.connectCta}</p>
          <Button asChild>
            <Link href="/ajustes">
              {es.inicio.connectButton}
              <ArrowRight />
            </Link>
          </Button>
        </Card>
      ) : null}

      <Section
        title={es.inicio.nextExams}
        action={
          <Link href="/calendario" className="text-xs text-muted-foreground hover:text-foreground">
            {es.inicio.seeCalendar}
          </Link>
        }
      >
        {exams.length ? (
          <div className="max-w-2xl">
            <ExamStack exams={exams} progress={progress} mockGrades={mockGrades} />
          </div>
        ) : (
          <EmptyState action={<AddExamButton />}>{es.inicio.noExams}</EmptyState>
        )}
      </Section>

      {practice?.mistakes.length ? (
        <Section
          title={es.practice.today}
          className="max-w-2xl"
          action={
            <Link href="/errores" className="text-xs text-muted-foreground hover:text-foreground">
              {es.practice.seeAll}
            </Link>
          }
        >
          {dueSubjects.length ? (
            <ul className="grid gap-2">
              {dueSubjects.map(({ subject, count }) => (
                <li key={subject.id} className="flex items-center justify-between gap-3 rounded-3xl bg-card py-3 pr-3 pl-5">
                  <SubjectChip subject={subject} className="text-foreground" />
                  <Button asChild>
                    <Link href={`/estudiar?asignatura=${subject.id}`}>
                      <Play />
                      {es.practice.redo(count)}
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>{es.practice.reviewDone}</EmptyState>
          )}
        </Section>
      ) : null}

      {withoutGrade.length ? (
        <Section title={es.notas.pendingTitle} className="max-w-2xl">
          <PendingGrades exams={withoutGrade} />
        </Section>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-12">
        <div className="grid content-start gap-10">
          <Section title={es.inicio.today}>
            {todayItems.length ? <ItemList items={todayItems} showDate={false} showRelative={false} /> : <EmptyState>{es.inicio.nothingToday}</EmptyState>}
          </Section>

          {overdue.length ? (
            <Section
              title={`${es.inicio.overdue} · ${overdue.length}`}
              action={
                <Link href="/tareas?fecha=atrasadas" className="text-xs text-muted-foreground hover:text-foreground">
                  {es.inicio.seeTasks}
                </Link>
              }
            >
              <ItemList items={overdue} />
            </Section>
          ) : null}
        </div>

        <Section
          title={es.study.weekTitle}
          className="lg:row-span-2"
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/estudiar">
                <Play />
                {es.study.title}
              </Link>
            </Button>
          }
        >
          <StudyWeek days={studyWeek(items, now)} subjects={subjects} now={now} />
        </Section>

        <Section title={week.extended ? es.inicio.nextWeek : es.inicio.thisWeek}>
          {weekGroups.length ? (
            <div className="grid gap-5">
              {weekGroups.map((group) => (
                <div key={group.key}>
                  <h3 className="mb-1 text-[13px] text-muted-foreground">{formatLongDay(group.date)}</h3>
                  <ItemList items={group.items} showDate={false} showRelative={false} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>{es.inicio.quietWeek}</EmptyState>
          )}
        </Section>
      </div>
    </div>
  )
}
