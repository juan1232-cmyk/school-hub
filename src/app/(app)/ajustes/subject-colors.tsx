"use client"

import { useOptimistic, useTransition } from "react"
import { toast } from "sonner"

import { setSubjectColor } from "@/app/actions/subjects"
import { SubjectDot } from "@/components/subject-chip"
import { ColorSwatches } from "@/components/subjects/color-swatches"
import { es } from "@/lib/i18n/es"
import type { Subject } from "@/lib/types"

function SubjectColorRow({ subject }: { subject: Subject }) {
  const [color, setOptimistic] = useOptimistic<string, string>(subject.color, (_, next) => next)
  const [, startTransition] = useTransition()

  function change(next: string) {
    if (next.toLowerCase() === color.toLowerCase()) return
    startTransition(async () => {
      setOptimistic(next)
      const result = await setSubjectColor(subject.id, next)
      if (!result.ok) toast.error(result.error)
    })
  }

  return (
    <li className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center">
      <span className="flex min-w-0 items-center gap-2 text-sm">
        <SubjectDot color={color} className="size-2.5" />
        <span className="truncate">{subject.name}</span>
      </span>
      <ColorSwatches value={color} onChange={change} label={`${es.asignaturas.fields.color}: ${subject.name}`} />
    </li>
  )
}

export function SubjectColors({ subjects }: { subjects: Subject[] }) {
  if (!subjects.length) return <p className="text-sm text-muted-foreground">{es.ajustes.subjects.empty}</p>
  return (
    <ul className="divide-y divide-hairline">
      {subjects.map((s) => (
        <SubjectColorRow key={s.id} subject={s} />
      ))}
    </ul>
  )
}
