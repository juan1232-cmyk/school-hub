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

export function CountdownCard({ exam, studyBlocks }: { exam: Item; studyBlocks: number }) {
  const { subjectById } = useHub()
  const { openItem } = useItemDrawer()
  const now = useNow()
  const subject = exam.subject_id ? subjectById.get(exam.subject_id) : null
  const days = exam.start_at ? calendarDaysUntil(exam.start_at, now) : 0
  const urgent = days <= 2

  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-hairline bg-card transition-colors hover:border-border">
      <button type="button" onClick={() => openItem(exam)} className="flex flex-1 flex-col gap-4 p-5 text-left outline-none">
        <SubjectChip subject={subject} short className="text-xs" />
        <div className="flex items-baseline gap-2" aria-label={days === 0 ? es.inicio.today : days === 1 ? es.inicio.tomorrow : `${es.inicio.left} ${days} ${es.inicio.days(days)}`}>
          {days <= 1 ? (
            <span className={cn("type-display text-[34px]", urgent && "text-brand")}>{days === 0 ? es.inicio.today : es.inicio.tomorrow}</span>
          ) : (
            <>
              <span className="type-label self-center">{es.inicio.left}</span>
              <span className={cn("type-display tabular text-[44px]", urgent && "text-brand")}>{days}</span>
              <span className="text-sm text-muted-foreground">{es.inicio.days(days)}</span>
            </>
          )}
        </div>
        <div className="grid gap-1">
          <h3 className="line-clamp-2 text-[15px] leading-snug">{exam.title}</h3>
          {exam.start_at ? (
            <p className="font-mono text-xs text-muted-foreground">
              {formatShortDay(exam.start_at)}
              {exam.all_day ? "" : `, ${formatTime(exam.start_at)}`}
            </p>
          ) : null}
        </div>
      </button>
      <div className="border-t border-hairline px-5 py-3">
        {studyBlocks > 0 ? (
          <Link href={`/calendario?plan=${exam.id}`} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
            <Check className="size-3.5 text-success" />
            {es.inicio.studyPlanned(studyBlocks)}
          </Link>
        ) : (
          <Link href={`/calendario?plan=${exam.id}`} className="flex items-center gap-2 text-xs text-foreground hover:underline">
            <CalendarClock className="size-3.5" />
            {es.inicio.planStudy}
          </Link>
        )}
      </div>
    </article>
  )
}
