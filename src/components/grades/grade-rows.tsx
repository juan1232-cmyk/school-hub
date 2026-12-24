"use client"

import { useState } from "react"

import { GradeDialog } from "@/components/grades/grade-dialog"
import { formatDayWithYear } from "@/lib/dates"
import { formatNumber, toTen } from "@/lib/grades"
import { es } from "@/lib/i18n/es"
import type { Grade } from "@/lib/types"

/** Each grade of a subject with date and weight. Tap to edit. */
export function GradeRows({ grades }: { grades: Grade[] }) {
  const [editing, setEditing] = useState<Grade | null>(null)
  return (
    <>
      <ul className="divide-y divide-hairline">
        {grades.map((g) => (
          <li key={g.id}>
            <button type="button" onClick={() => setEditing(g)} className="flex w-full items-center justify-between gap-3 py-3 text-left">
              <span className="grid min-w-0">
                <span className="truncate font-medium">{g.title}</span>
                <span className="text-xs text-muted-foreground">
                  {g.graded_at ? formatDayWithYear(g.graded_at) : es.common.noDate} · {es.notas.weight(formatNumber(g.weight))}
                </span>
              </span>
              <span className="text-xl font-semibold tabular">{(Math.round(toTen(g) * 10) / 10).toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
            </button>
          </li>
        ))}
      </ul>
      <GradeDialog grade={editing ?? undefined} open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} />
    </>
  )
}
