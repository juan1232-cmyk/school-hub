import { ChevronLeft } from "lucide-react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"

import { AddGradeButton } from "@/components/grades/grade-dialog"
import { GradeRing } from "@/components/grades/grade-ring"
import { GradeRows } from "@/components/grades/grade-rows"
import { requireUser } from "@/lib/auth"
import { getGrades, getItems, getSubject } from "@/lib/data"
import { formatShortDay } from "@/lib/dates"
import { GRADE_TARGET, averageHistory, neededGrade } from "@/lib/grade-overview"
import { formatAverage, formatNumber, weightedAverage } from "@/lib/grades"
import { es } from "@/lib/i18n/es"

type Params = Promise<{ id: string }>

const card = "rounded-3xl bg-card shadow-[0_1px_2px_rgba(20,22,27,.05),0_8px_24px_-12px_rgba(20,22,27,.12)] border border-hairline"

export async function generateMetadata({ params }: { params: Params }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) return { title: es.notas.title }
  const user = await requireUser()
  const subject = await getSubject(user.supabase, id)
  return { title: subject?.name ?? es.notas.title }
}

export default async function NotaAsignaturaPage({ params }: { params: Params }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const user = await requireUser()
  const now = new Date()
  const subject = await getSubject(user.supabase, id)
  if (!subject) notFound()

  const [grades, items] = await Promise.all([getGrades(user.supabase, id), getItems(user.supabase, { subjectId: id, from: now })])
  const average = weightedAverage(grades)
  const nextExam = items
    .filter((i) => i.type === "exam" && i.start_at && i.status !== "hecha")
    .sort((a, b) => Date.parse(a.start_at!) - Date.parse(b.start_at!))[0]
  const history = averageHistory(grades)
  const goals = [5, 6, GRADE_TARGET].filter((v, i, a) => a.indexOf(v) === i)

  return (
    <div className="mx-auto grid max-w-xl gap-3">
      <Link href="/notas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        {es.notas.backToGrades}
      </Link>

      <div className={`${card} flex items-center justify-between gap-4 p-5`}>
        <span className="grid min-w-0 gap-1">
          <h1 className="truncate text-2xl font-semibold">{subject.name}</h1>
          <span className="text-5xl leading-none font-bold tracking-tight tabular">{average === null ? "-" : formatAverage(average)}</span>
          <span className="text-sm text-muted-foreground">
            {es.notas.target(GRADE_TARGET)} · {es.notas.gradeCount(grades.length)}
          </span>
        </span>
        <GradeRing average={average} color={subject.color} size={100} stroke={12} />
      </div>

      {grades.length ? (
        <div className={`${card} grid gap-3 p-4`}>
          <span className="text-sm text-muted-foreground">
            {nextExam ? `${es.notas.nextExam} · ${nextExam.title} · ${formatShortDay(nextExam.start_at!)}` : es.notas.noNextExam}
          </span>
          <div className="grid grid-cols-3 gap-2">
            {goals.map((goal) => {
              const need = neededGrade(grades, goal)
              return (
                <div key={goal} className="grid gap-0.5 rounded-2xl bg-muted px-2 py-3 text-center">
                  <span className="text-xs text-muted-foreground">{es.notas.needFor(goal)}</span>
                  <span className="text-xl font-semibold tabular">
                    {need === "done" ? es.notas.needDone : need === "impossible" ? es.notas.needImpossible : formatNumber(need)}
                  </span>
                </div>
              )
            })}
          </div>
          <span className="text-xs text-muted-foreground">{es.notas.needHelp}</span>
        </div>
      ) : null}

      <div className={`${card} px-4 py-1`}>
        {grades.length ? <GradeRows grades={grades} /> : <p className="py-3 text-sm text-muted-foreground">{es.notas.emptySubject}</p>}
      </div>

      {history.length > 1 ? (
        <div className={`${card} grid gap-2 p-4`}>
          <span className="text-sm text-muted-foreground">{es.notas.history}</span>
          <AverageLine points={history.map((p) => p.average)} color={subject.color} />
        </div>
      ) : null}

      <div className="flex justify-end">
        <AddGradeButton defaultSubjectId={subject.id} variant="outline" size="sm" />
      </div>
    </div>
  )
}

function AverageLine({ points, color }: { points: number[]; color: string | null }) {
  const w = 300
  const h = 80
  const lo = Math.min(4, ...points)
  const hi = Math.max(10, ...points)
  const x = (i: number) => 8 + (i * (w - 16)) / (points.length - 1)
  const y = (v: number) => h - 8 - ((v - lo) / (hi - lo)) * (h - 16)
  const d = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ")
  const stroke = color ?? "currentColor"
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={es.notas.history}>
      <line x1="0" x2={w} y1={y(GRADE_TARGET)} y2={y(GRADE_TARGET)} className="stroke-faint" strokeDasharray="3 4" />
      <text x={w} y={y(GRADE_TARGET) - 4} textAnchor="end" fontSize="10" className="fill-muted-foreground">
        {GRADE_TARGET}
      </text>
      <path d={d} fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={i === points.length - 1 ? 4.5 : 3} fill={stroke} />
      ))}
    </svg>
  )
}
