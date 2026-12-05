import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

import { GradeValue } from "@/components/grades/grades-table"
import { EmptyState, PageHeader } from "@/components/page-header"
import { SubjectDot } from "@/components/subject-chip"
import { NewSubjectButton } from "@/components/subjects/subject-dialog"
import { TypeBadge } from "@/components/type-badge"
import { byStart, isOverdue, isTask, isUpcoming } from "@/lib/agenda"
import { requireUser } from "@/lib/auth"
import { getGrades, getItems, getSubjects } from "@/lib/data"
import { addMadridDays, formatWhen } from "@/lib/dates"
import { weightedAverage } from "@/lib/grades"
import { es } from "@/lib/i18n/es"

export const metadata = { title: es.asignaturas.title }

export default async function AsignaturasPage() {
  const user = await requireUser()
  const now = new Date()
  const [subjects, items, grades] = await Promise.all([
    getSubjects(user.supabase),
    getItems(user.supabase, { from: addMadridDays(now, -60), includeUndated: true }),
    getGrades(user.supabase),
  ])

  const cards = subjects.map((subject) => {
    const own = items.filter((i) => i.subject_id === subject.id)
    const pending = own.filter(
      (i) => isTask(i) && i.status === "pendiente" && (!i.start_at || isUpcoming(i, now) || isOverdue(i, now)),
    ).length
    const next = own.filter((i) => i.type !== "study_block" && i.status !== "hecha" && isUpcoming(i, now)).sort(byStart)[0] ?? null
    const average = weightedAverage(grades.filter((g) => g.subject_id === subject.id))
    return { subject, pending, next, average }
  })

  return (
    <div>
      <PageHeader
        title={es.asignaturas.title}
        actions={<NewSubjectButton usedColors={subjects.map((s) => s.color)} />}
      />
      {cards.length === 0 ? (
        <EmptyState>{es.asignaturas.empty}</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ subject, pending, next, average }) => (
            <li key={subject.id}>
              <Link
                href={`/asignaturas/${subject.id}`}
                className="group flex h-full flex-col gap-5 rounded-xl border border-hairline bg-card p-5 transition-colors hover:border-border focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="grid min-w-0 gap-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <SubjectDot color={subject.color} className="size-2.5" />
                      <span className="truncate text-[15px]">{subject.name}</span>
                    </span>
                    {subject.teacher ? <span className="truncate pl-4.5 text-xs text-muted-foreground">{subject.teacher}</span> : null}
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 text-faint transition-colors group-hover:text-foreground" />
                </div>

                <dl className="grid grid-cols-2 gap-3">
                  <div className="grid gap-0.5">
                    <dt className="type-label">{es.asignaturas.average}</dt>
                    <dd className="type-display text-[26px]">
                      {average === null ? <span className="text-base text-muted-foreground">{es.asignaturas.noGrades}</span> : <GradeValue value={average} />}
                    </dd>
                  </div>
                  <div className="grid gap-0.5">
                    <dt className="type-label">{es.tareas.filters.statusOptions.pendientes}</dt>
                    <dd className="type-display text-[26px] tabular">
                      {pending}
                    </dd>
                  </div>
                </dl>

                <div className="mt-auto border-t border-hairline pt-3 text-xs">
                  <span className="type-label mb-1 block">{es.asignaturas.upcoming}</span>
                  {next ? (
                    <span className="flex min-w-0 items-center gap-2">
                      {next.type === "exam" ? <TypeBadge type="exam" /> : null}
                      <span className="truncate">{next.title}</span>
                      {next.start_at ? (
                        <span className="ml-auto shrink-0 font-mono text-[11.5px] text-muted-foreground">{formatWhen(next.start_at, next.all_day)}</span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{es.asignaturas.nothingUpcoming}</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
