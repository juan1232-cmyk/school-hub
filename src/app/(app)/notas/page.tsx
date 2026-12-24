import Link from "next/link"

import { AddGradeButton } from "@/components/grades/grade-dialog"
import { GradeRing } from "@/components/grades/grade-ring"
import { EmptyState, PageHeader } from "@/components/page-header"
import { requireUser } from "@/lib/auth"
import { getGrades, getSubjects } from "@/lib/data"
import { pickFocus } from "@/lib/grade-overview"
import { formatAverage, overallAverage, weightedAverage } from "@/lib/grades"
import { es } from "@/lib/i18n/es"

export const metadata = { title: es.notas.title }

const card = "rounded-3xl bg-card shadow-[0_1px_2px_rgba(20,22,27,.05),0_8px_24px_-12px_rgba(20,22,27,.12)] border border-hairline"

export default async function NotasPage() {
  const user = await requireUser()
  const [subjects, grades] = await Promise.all([getSubjects(user.supabase), getGrades(user.supabase)])

  const summaries = subjects.map((s) => ({ ...s, average: weightedAverage(grades.filter((g) => g.subject_id === s.id)) }))
  const graded = summaries.filter((s) => s.average !== null)
  const focus = pickFocus(graded)
  const rest = graded.filter((s) => s.id !== focus?.id)
  const overall = overallAverage(graded.map((s) => s.average))

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={es.notas.title} actions={subjects.length ? <AddGradeButton /> : null} />

      {!subjects.length ? (
        <EmptyState>{es.notas.errors.needSubjects}</EmptyState>
      ) : !focus ? (
        <EmptyState>{es.notas.empty}</EmptyState>
      ) : (
        <div className="grid gap-3">
          <Link href={`/notas/${focus.id}`} className={`${card} flex items-center justify-between gap-4 p-5 transition-transform active:scale-[.99]`}>
            <span className="grid min-w-0 gap-1">
              <span className="text-sm text-muted-foreground">{es.notas.focus}</span>
              <span className="truncate text-lg font-semibold">{focus.name}</span>
              <span className="text-5xl leading-none font-bold tracking-tight tabular">{formatAverage(focus.average as number)}</span>
            </span>
            <GradeRing average={focus.average} color={focus.color} size={112} stroke={13} />
          </Link>

          <div className="grid grid-cols-2 gap-3">
            <div className={`${card} flex flex-col justify-between gap-2 p-4`}>
              <span className="text-sm text-muted-foreground">{es.notas.overallShort}</span>
              <span className="chrome-text text-4xl leading-none font-bold tracking-tight tabular">
                {overall === null ? "-" : formatAverage(overall)}
              </span>
            </div>
            {rest.map((s) => (
              <Link key={s.id} href={`/notas/${s.id}`} className={`${card} flex items-center justify-between gap-2 p-4 transition-transform active:scale-[.98]`}>
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate font-semibold">{s.name}</span>
                  <span className="text-2xl font-semibold tracking-tight tabular">{formatAverage(s.average as number)}</span>
                </span>
                <GradeRing average={s.average} color={s.color} />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
