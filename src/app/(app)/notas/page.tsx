import Link from "next/link"

import { AddGradeButton } from "@/components/grades/grade-dialog"
import { GradesTable, GradeValue } from "@/components/grades/grades-table"
import { EmptyState, PageHeader } from "@/components/page-header"
import { SubjectDot } from "@/components/subject-chip"
import { requireUser } from "@/lib/auth"
import { getGrades, getSubjects } from "@/lib/data"
import { overallAverage, weightedAverage } from "@/lib/grades"
import { es } from "@/lib/i18n/es"

export const metadata = { title: es.notas.title }

export default async function NotasPage() {
  const user = await requireUser()
  const [subjects, grades] = await Promise.all([getSubjects(user.supabase), getGrades(user.supabase)])

  const sections = subjects.map((subject) => {
    const own = grades.filter((g) => g.subject_id === subject.id)
    return { subject, grades: own, average: weightedAverage(own) }
  })
  const withGrades = sections.filter((s) => s.grades.length > 0)
  const overall = overallAverage(sections.map((s) => s.average))

  return (
    <div>
      <PageHeader title={es.notas.title} actions={subjects.length ? <AddGradeButton /> : null} />

      {!subjects.length ? (
        <EmptyState>{es.notas.errors.needSubjects}</EmptyState>
      ) : (
        <div className="grid gap-10">
          <div className="flex flex-col gap-1 rounded-xl border border-hairline bg-card px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="grid gap-1">
              <span className="type-label">{es.notas.overall}</span>
              <span className="text-xs text-muted-foreground">{es.notas.overallHelp}</span>
            </div>
            <span className="type-display text-[44px]">
              {overall === null ? <span className="text-base text-muted-foreground">{es.asignaturas.noGrades}</span> : <GradeValue value={overall} />}
              {overall === null ? null : <span className="ml-2 text-sm text-muted-foreground">{es.notas.outOfTen}</span>}
            </span>
          </div>

          {withGrades.length === 0 ? (
            <EmptyState>{es.notas.empty}</EmptyState>
          ) : (
            withGrades.map(({ subject, grades: own, average }) => (
              <section key={subject.id} className="min-w-0">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <Link href={`/asignaturas/${subject.id}`} className="flex min-w-0 items-center gap-2 text-[15px] hover:underline">
                    <SubjectDot color={subject.color} className="size-2.5" />
                    <span className="truncate">{subject.name}</span>
                  </Link>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <span className="type-label">{es.asignaturas.weightedAverage}</span>
                    <GradeValue value={average} className="font-mono text-[15px]" />
                  </span>
                </div>
                <GradesTable grades={own} />
              </section>
            ))
          )}
        </div>
      )}
    </div>
  )
}
