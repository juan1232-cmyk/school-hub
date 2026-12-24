"use client"

import { Check, Plus } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { setItemStatus } from "@/app/actions/items"
import { GradeDialog } from "@/components/grades/grade-dialog"
import { useHub } from "@/components/hub-context"
import { SubjectChip } from "@/components/subject-chip"
import { Button } from "@/components/ui/button"
import { formatShortDay } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import type { Item } from "@/lib/types"

/** Exams already taken, one tap away from entering their grade (the form comes filled in). */
export function PendingGrades({ exams }: { exams: Item[] }) {
  const { subjectById } = useHub()
  const [exam, setExam] = useState<Item | null>(null)
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function dismiss(item: Item) {
    startTransition(async () => {
      const result = await setItemStatus(item.id, "hecha")
      if (!result.ok) toast.error(result.error)
    })
  }

  return (
    <>
      <ul className="grid gap-2">
        {exams.map((e) => (
          <li key={e.id} className="flex items-center gap-2 rounded-3xl bg-card py-3 pr-3 pl-5">
            <span className="grid min-w-0 flex-1">
              <SubjectChip subject={e.subject_id ? subjectById.get(e.subject_id) : null} short className="text-xs" />
              <span className="truncate">{e.title}</span>
              <span className="text-xs text-muted-foreground">{formatShortDay(e.start_at!)}</span>
            </span>
            <Button
              variant="ghost"
              size="icon"
              disabled={pending}
              aria-label={es.notas.skipGrade(e.title)}
              title={es.notas.skipGrade(e.title)}
              onClick={() => dismiss(e)}
            >
              <Check />
            </Button>
            <Button
              onClick={() => {
                setExam(e)
                setOpen(true)
              }}
            >
              <Plus />
              {es.notas.grade}
            </Button>
          </li>
        ))}
      </ul>
      <GradeDialog exam={exam ?? undefined} open={open} onOpenChange={setOpen} />
    </>
  )
}
