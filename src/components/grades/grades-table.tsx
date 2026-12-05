"use client"

import { useState } from "react"

import { GradeDialog } from "@/components/grades/grade-dialog"
import { formatDayWithYear } from "@/lib/dates"
import { formatAverage, formatNumber, gradeBand, toTen } from "@/lib/grades"
import { es } from "@/lib/i18n/es"
import type { Grade } from "@/lib/types"
import { cn } from "@/lib/utils"

const BAND_CLASS = {
  fail: "text-destructive",
  pass: "text-foreground",
  good: "text-success",
} as const

export function GradeValue({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return <span className={cn("text-muted-foreground", className)}>{"-"}</span>
  return <span className={cn("tabular", BAND_CLASS[gradeBand(value)], className)}>{formatAverage(value)}</span>
}

export function GradesTable({ grades }: { grades: Grade[] }) {
  const [editing, setEditing] = useState<Grade | null>(null)

  if (!grades.length) {
    return <p className="py-2 text-sm text-muted-foreground">{es.notas.emptySubject}</p>
  }

  return (
    <>
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr className="text-left">
              <th scope="col" className="type-label px-2 pb-2 font-medium">{es.notas.columns.title}</th>
              <th scope="col" className="type-label px-2 pb-2 text-right font-medium">{es.notas.columns.score}</th>
              <th scope="col" className="type-label px-2 pb-2 text-right font-medium">{es.notas.columns.weight}</th>
              <th scope="col" className="type-label px-2 pb-2 font-medium">{es.notas.columns.date}</th>
              <th scope="col" className="type-label px-2 pb-2 font-medium">{es.notas.columns.source}</th>
            </tr>
          </thead>
          <tbody>
            {grades.map((g) => {
              const ten = toTen(g)
              return (
                <tr
                  key={g.id}
                  onClick={() => setEditing(g)}
                  className="cursor-pointer border-t border-hairline transition-colors hover:bg-accent/60"
                >
                  <td className="max-w-[16rem] px-2 py-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setEditing(g)
                      }}
                      className="block max-w-full truncate text-left outline-none focus-visible:underline"
                    >
                      {g.title}
                    </button>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-[13px] whitespace-nowrap">
                    <span className={cn("tabular", BAND_CLASS[gradeBand(ten)])}>{formatNumber(g.score)}</span>
                    <span className="text-muted-foreground"> / {formatNumber(g.max_score)}</span>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-[13px] text-muted-foreground tabular">{formatNumber(g.weight)}</td>
                  <td className="px-2 py-2.5 font-mono text-[12.5px] whitespace-nowrap text-muted-foreground">
                    {g.graded_at ? formatDayWithYear(g.graded_at) : "-"}
                  </td>
                  <td className="px-2 py-2.5 text-[12.5px] whitespace-nowrap text-muted-foreground">{es.itemSource[g.source]}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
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
