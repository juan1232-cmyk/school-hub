import { ArrowRight } from "lucide-react"
import Link from "next/link"

import { CountdownCard } from "@/components/countdown-card"
import { ItemList } from "@/components/item-list"
import { AddExamButton } from "@/components/add-buttons"
import { Card, EmptyState, Section } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { groupByDay, isOverdue, isTask, itemsOnDay, nextExams, OVERDUE_WINDOW_DAYS, weekWindow } from "@/lib/agenda"
import { requireUser } from "@/lib/auth"
import { getConnectionStatus, getItems } from "@/lib/data"
import { addMadridDays, formatLongDay, greeting, madridDateKey, startOfMadridDay } from "@/lib/dates"
import { es } from "@/lib/i18n/es"

export const metadata = { title: es.inicio.title }

export default async function InicioPage() {
  const user = await requireUser()
  const now = new Date()
  const today = startOfMadridDay(now)
  const [items, connection] = await Promise.all([
    getItems(user.supabase, { from: addMadridDays(today, -OVERDUE_WINDOW_DAYS), to: addMadridDays(today, 400) }),
    getConnectionStatus(user.supabase),
  ])

  const exams = nextExams(items, now, 3)
  const blocksByExam = new Map<string, number>()
  for (const item of items) {
    if (item.parent_item_id && item.type === "study_block") {
      blocksByExam.set(item.parent_item_id, (blocksByExam.get(item.parent_item_id) ?? 0) + 1)
    }
  }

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
        <p className="font-mono text-xs text-muted-foreground">{formatLongDay(now)}</p>
        <h1 className="type-display text-[34px] md:text-[44px]">{greeting(now)}</h1>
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {exams.map((exam) => (
              <CountdownCard key={exam.id} exam={exam} studyBlocks={blocksByExam.get(exam.id) ?? 0} />
            ))}
          </div>
        ) : (
          <EmptyState action={<AddExamButton />}>{es.inicio.noExams}</EmptyState>
        )}
      </Section>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-12">
        <Section
          title={week.extended ? es.inicio.nextWeek : es.inicio.thisWeek}
        >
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

        <div className="grid content-start gap-10">
          <Section title={es.inicio.today}>
            {todayItems.length ? <ItemList items={todayItems} showDate={false} showRelative={false} /> : <EmptyState>{es.inicio.nothingToday}</EmptyState>}
          </Section>

          <Section
            title={`${es.inicio.overdue}${overdue.length ? ` · ${overdue.length}` : ""}`}
            action={
              overdue.length ? (
                <Link href="/tareas?fecha=atrasadas" className="text-xs text-muted-foreground hover:text-foreground">
                  {es.inicio.seeTasks}
                </Link>
              ) : null
            }
          >
            {overdue.length ? <ItemList items={overdue} /> : <EmptyState>{es.inicio.nothingOverdue}</EmptyState>}
          </Section>
        </div>
      </div>
    </div>
  )
}
