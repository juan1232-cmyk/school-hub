"use client"

import { useState } from "react"

import { GradeDialog } from "@/components/grades/grade-dialog"
import { SubjectDot } from "@/components/subject-chip"
import { formatCountdown, formatLongDay } from "@/lib/dates"
import { formatDelta, type FeedEntry } from "@/lib/grade-feed"
import { formatAverage } from "@/lib/grades"
import type { Grade } from "@/lib/types"

interface Day {
  key: string
  label: string
  entries: FeedEntry<Grade>[]
}

/** "Movimientos": each grade like a bank transaction, grouped by day, newest first. */
export function GradeFeed({
  entries,
  subjects,
  todayKey,
}: {
  entries: FeedEntry<Grade>[]
  subjects: Record<string, { name: string; color: string | null }>
  todayKey: string
}) {
  const [editing, setEditing] = useState<Grade | null>(null)

  const days: Day[] = []
  for (const e of entries) {
    const last = days[days.length - 1]
    if (last?.key === e.dayKey) last.entries.push(e)
    else days.push({ key: e.dayKey, label: dayLabel(e.dayKey, todayKey), entries: [e] })
  }

  return (
    <>
      <div className="grid gap-6">
        {days.map((day) => (
          <section key={day.key} className="grid gap-2">
            <h2 className="text-sm text-muted-foreground">{day.label}</h2>
            <ul className="grid gap-2">
              {day.entries.map(({ grade, ten, delta }) => {
                const subject = subjects[grade.subject_id]
                return (
                  <li key={grade.id}>
                    <button
                      type="button"
                      onClick={() => setEditing(grade)}
                      className="flex w-full items-center justify-between gap-4 rounded-2xl bg-muted px-4 py-3 text-left transition-colors hover:bg-accent"
                    >
                      <span className="grid min-w-0 gap-0.5">
                        <span className="flex min-w-0 items-center gap-2 font-medium">
                          <SubjectDot color={subject?.color} />
                          <span className="truncate">{subject?.name ?? "-"}</span>
                        </span>
                        <span className="truncate text-sm text-muted-foreground">{grade.title}</span>
                      </span>
                      <span className="grid shrink-0 justify-items-end gap-0.5">
                        <span className="text-lg font-semibold tabular">{formatAverage(ten)}</span>
                        <span className="text-sm text-muted-foreground tabular">
                          {delta === null ? "primera nota" : formatDelta(delta)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      <GradeDialog
        grade={editing ?? undefined}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
    </>
  )
}

function dayLabel(key: string, todayKey: string): string {
  const diff = Math.round((Date.parse(todayKey) - Date.parse(key)) / 86_400_000)
  if (diff === 0 || diff === 1) return formatCountdown(-diff)
  return formatLongDay(new Date(`${key}T12:00:00Z`))
}
