import { ArrowLeft, ArrowUpRight } from "lucide-react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"

import { AddExamButton } from "@/components/add-buttons"
import { AddGradeButton } from "@/components/grades/grade-dialog"
import { GradeRows } from "@/components/grades/grade-rows"
import { GradesTable, GradeValue } from "@/components/grades/grades-table"
import { ItemList } from "@/components/item-list"
import { EmptyState, Section } from "@/components/page-header"
import { SubjectDot } from "@/components/subject-chip"
import { DeleteSubjectButton, EditSubjectButton } from "@/components/subjects/subject-dialog"
import { Button } from "@/components/ui/button"
import { byStart, isOverdue, isUpcoming } from "@/lib/agenda"
import { requireUser } from "@/lib/auth"
import { getGrades, getItems, getSubject } from "@/lib/data"
import { addMadridDays } from "@/lib/dates"
import { weightedAverage } from "@/lib/grades"
import { es } from "@/lib/i18n/es"

type Params = Promise<{ id: string }>

export async function generateMetadata({ params }: { params: Params }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) return { title: es.asignaturas.title }
  const user = await requireUser()
  const subject = await getSubject(user.supabase, id)
  return { title: subject?.name ?? es.asignaturas.title }
}

export default async function AsignaturaPage({ params }: { params: Params }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const user = await requireUser()
  const now = new Date()
  const subject = await getSubject(user.supabase, id)
  if (!subject) notFound()

  const [items, grades] = await Promise.all([
    getItems(user.supabase, { subjectId: id, from: addMadridDays(now, -60), includeUndated: true }),
    getGrades(user.supabase, id),
  ])
  const upcoming = items
    .filter((i) => i.type !== "study_block" && (!i.start_at ? i.status === "pendiente" : isUpcoming(i, now) || isOverdue(i, now)))
    .sort(byStart)
  const average = weightedAverage(grades)
  const isMoodle = subject.moodle_course_id !== null

  return (
    <div>
      <Link href="/asignaturas" className="mb-6 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" />
        {es.asignaturas.back}
      </Link>

      <header className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid min-w-0 gap-2">
          <h1 className="type-title flex min-w-0 items-center gap-3 text-[26px] md:text-[32px]">
            <SubjectDot color={subject.color} className="size-3.5" />
            <span className="min-w-0 break-words">{subject.name}</span>
          </h1>
          {subject.teacher ? (
            <p className="text-sm text-muted-foreground">
              {es.asignaturas.teacher}: {subject.teacher}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {subject.moodle_url ? (
            <Button asChild variant="outline" size="sm">
              <a href={subject.moodle_url} target="_blank" rel="noopener noreferrer">
                <ArrowUpRight />
                {es.asignaturas.openCourse}
              </a>
            </Button>
          ) : null}
          <EditSubjectButton subject={subject} />
          {isMoodle ? null : <DeleteSubjectButton subject={subject} />}
        </div>
      </header>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section title={es.asignaturas.upcoming} action={<AddExamButton subjectId={subject.id} />}>
          {upcoming.length ? <ItemList items={upcoming} /> : <EmptyState>{es.asignaturas.nothingUpcoming}</EmptyState>}
        </Section>

        <Section title={es.asignaturas.grades} action={<AddGradeButton defaultSubjectId={subject.id} variant="outline" size="sm" />}>
          <div className="mb-4 flex items-baseline gap-3 rounded-xl border border-hairline bg-card px-5 py-4">
            <span className="type-label">{es.asignaturas.weightedAverage}</span>
            <span className="type-display ml-auto text-[34px]">
              {average === null ? <span className="text-base text-muted-foreground">{es.asignaturas.noGrades}</span> : <GradeValue value={average} />}
            </span>
          </div>
          <div className="hidden sm:block">
            <GradesTable grades={grades} />
          </div>
          <div className="sm:hidden">
            {grades.length ? <GradeRows grades={grades} /> : <p className="py-2 text-sm text-muted-foreground">{es.notas.emptySubject}</p>}
          </div>
        </Section>
      </div>
    </div>
  )
}
