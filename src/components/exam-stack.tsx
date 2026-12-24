"use client"

import { CalendarClock, Check } from "lucide-react"
import Link from "next/link"

import { useHub, useNow } from "@/components/hub-context"
import { useItemDrawer } from "@/components/items/item-drawer"
import { SubjectChip } from "@/components/subject-chip"
import { calendarDaysUntil, formatShortDay, formatTime } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import type { Item } from "@/lib/types"
import { cn } from "@/lib/utils"

/**
 * Inicio layout A: upcoming exams as a stack of cards. The closest exam is the
 * front card with the countdown in chrome; exams on the same or next day share
 * the front. The cards peeking behind are the exams that come after.
 * (Layouts B timeline / C grid would replace this component only.)
 */
export function ExamStack({ exams, blocksByExam }: { exams: Item[]; blocksByExam: Record<string, number> }) {
  const now = useNow()
  if (!exams.length) return null
  const daysOf = (e: Item) => (e.start_at ? calendarDaysUntil(e.start_at, now) : 0)
  const firstDays = daysOf(exams[0])
  const front = exams.filter((e, i) => i === 0 || (i < 2 && daysOf(e) - firstDays <= 1))
  const behind = exams.slice(front.length)

  return (
    <div className="grid gap-2">
      <div className="relative pb-5">
        {behind.slice(0, 2).map((e, i) => (
          <div
            key={e.id}
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-full rounded-[28px] bg-card"
            style={{ transform: `translateY(${(i + 1) * 10}px) scale(${1 - (i + 1) * 0.05})`, opacity: 1 - (i + 1) * 0.35, zIndex: -1 - i }}
          />
        ))}
        <div className={cn("relative grid gap-3 rounded-[28px] bg-card p-3", front.length > 1 && "sm:grid-cols-2")}>
          {front.length > 1 ? <span className="px-2 pt-1 text-xs text-muted-foreground sm:col-span-2">{es.inicio.sameTime}</span> : null}
          {front.map((e) => (
            <FrontExam key={e.id} exam={e} days={daysOf(e)} studyBlocks={blocksByExam[e.id] ?? 0} compact={front.length > 1} />
          ))}
        </div>
      </div>
      {behind.length ? (
        <ul className="grid gap-1">
          {behind.map((e) => (
            <LaterExam key={e.id} exam={e} days={daysOf(e)} />
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function Countdown({ days, compact }: { days: number; compact: boolean }) {
  if (days <= 1) {
    return <span className={cn("chrome-text font-bold tracking-tight", compact ? "text-4xl" : "text-5xl")}>{days === 0 ? es.inicio.today : es.inicio.tomorrow}</span>
  }
  return (
    <span className="flex items-baseline gap-2">
      <span className={cn("chrome-text leading-none font-bold tracking-tight tabular", compact ? "text-5xl" : "text-7xl")}>{days}</span>
      <span className="text-muted-foreground">{es.inicio.days(days)}</span>
    </span>
  )
}

function FrontExam({ exam, days, studyBlocks, compact }: { exam: Item; days: number; studyBlocks: number; compact: boolean }) {
  const { subjectById } = useHub()
  const { openItem } = useItemDrawer()
  const subject = exam.subject_id ? subjectById.get(exam.subject_id) : null
  return (
    <article className="flex min-w-0 flex-col rounded-3xl bg-background shadow-[0_1px_2px_rgba(20,22,27,.05)]">
      <button type="button" onClick={() => openItem(exam)} className="flex flex-col gap-3 p-5 text-left outline-none">
        <SubjectChip subject={subject} className="text-sm" />
        <Countdown days={days} compact={compact} />
        <span className="grid gap-0.5">
          <span className="line-clamp-2 font-medium">{exam.title}</span>
          {exam.start_at ? (
            <span className="text-sm text-muted-foreground">
              {formatShortDay(exam.start_at)}
              {exam.all_day ? "" : `, ${formatTime(exam.start_at)}`}
            </span>
          ) : null}
        </span>
      </button>
      <div className="px-5 pb-4">
        <Link
          href={`/calendario?plan=${exam.id}`}
          className={cn(
            "inline-flex min-h-9 items-center gap-2 rounded-full px-4 text-sm",
            studyBlocks > 0 ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground",
          )}
        >
          {studyBlocks > 0 ? <Check className="size-4" /> : <CalendarClock className="size-4" />}
          {studyBlocks > 0 ? es.inicio.studyPlanned(studyBlocks) : es.inicio.planStudy}
        </Link>
      </div>
    </article>
  )
}

function LaterExam({ exam, days }: { exam: Item; days: number }) {
  const { subjectById } = useHub()
  const { openItem } = useItemDrawer()
  const subject = exam.subject_id ? subjectById.get(exam.subject_id) : null
  return (
    <li>
      <button type="button" onClick={() => openItem(exam)} className="flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-card">
        <span className="grid min-w-0">
          <SubjectChip subject={subject} short className="text-xs" />
          <span className="truncate">{exam.title}</span>
        </span>
        <span className="shrink-0 text-sm text-muted-foreground tabular">{days <= 1 ? (days === 0 ? es.inicio.today : es.inicio.tomorrow) : `${days} ${es.inicio.days(days)}`}</span>
      </button>
    </li>
  )
}
