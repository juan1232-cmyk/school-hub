"use client"

import { Plus, Trash2 } from "lucide-react"
import { useId, useState, useTransition } from "react"
import { toast } from "sonner"

import { createGrade, deleteGrade, updateGrade } from "@/app/actions/grades"
import { describedBy, Field } from "@/components/form-field"
import { useHub } from "@/components/hub-context"
import { SubjectDot } from "@/components/subject-chip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { madridDateKey } from "@/lib/dates"
import { formatNumber } from "@/lib/grades"
import { es } from "@/lib/i18n/es"
import type { Grade, Item } from "@/lib/types"

interface Values {
  subjectId: string
  title: string
  score: string
  maxScore: string
  weight: string
  date: string
}

function GradeForm({
  grade,
  exam,
  defaultSubjectId,
  onDone,
  onCancel,
}: {
  grade?: Grade
  exam?: Item
  defaultSubjectId?: string
  onDone: () => void
  onCancel: () => void
}) {
  const { subjects } = useHub()
  const uid = useId()
  const isMoodle = grade?.source === "moodle"
  const [values, setValues] = useState<Values>({
    subjectId: grade?.subject_id ?? exam?.subject_id ?? defaultSubjectId ?? subjects[0]?.id ?? "",
    title: grade?.title ?? exam?.title ?? "",
    score: grade ? formatNumber(grade.score) : "",
    maxScore: grade ? formatNumber(grade.max_score) : "10",
    weight: grade ? formatNumber(grade.weight) : "1",
    date: grade?.graded_at ? madridDateKey(grade.graded_at) : exam?.start_at ? madridDateKey(exam.start_at) : "",
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, startTransition] = useTransition()
  const f = (name: string) => `${uid}-${name}`
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((v) => ({ ...v, [key]: value }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const payload = isMoodle
      ? { weight: values.weight }
      : {
          subjectId: values.subjectId,
          title: values.title,
          score: values.score,
          maxScore: values.maxScore,
          weight: values.weight,
          date: values.date || null,
          examId: exam?.id ?? null,
        }
    startTransition(async () => {
      const result = grade ? await updateGrade(grade.id, payload) : await createGrade(payload)
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        toast.error(result.error)
        return
      }
      setErrors({})
      toast.success(grade ? es.notas.updated : es.notas.created)
      onDone()
    })
  }

  function remove() {
    if (!grade) return
    startTransition(async () => {
      const result = await deleteGrade(grade.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(es.notas.deleted)
      onDone()
    })
  }

  if (!subjects.length) {
    return <p className="text-sm text-muted-foreground">{es.notas.errors.needSubjects}</p>
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {isMoodle ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-foreground">{es.notas.moodleWeightOnly}</p>
      ) : null}

      <Field id={f("subject")} label={es.notas.fields.subject} error={errors.subjectId}>
        <Select value={values.subjectId} onValueChange={(v) => set("subjectId", v)} disabled={isMoodle}>
          <SelectTrigger id={f("subject")} className="w-full" {...describedBy(f("subject"), errors.subjectId)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {subjects.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                <SubjectDot color={s.color} />
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field id={f("title")} label={es.notas.fields.title} error={errors.title}>
        <Input
          id={f("title")}
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder={es.notas.placeholders.title}
          maxLength={300}
          disabled={isMoodle}
          autoFocus={!grade && !exam}
          {...describedBy(f("title"), errors.title)}
        />
      </Field>

      <div className="grid grid-cols-3 gap-3">
        <Field id={f("score")} label={es.notas.fields.score} error={errors.score}>
          <Input
            id={f("score")}
            type="text"
            inputMode="decimal"
            value={values.score}
            onChange={(e) => set("score", e.target.value)}
            disabled={isMoodle}
            autoFocus={Boolean(exam)}
            className="font-mono"
            {...describedBy(f("score"), errors.score)}
          />
        </Field>
        <Field id={f("max")} label={es.notas.fields.maxScore} error={errors.maxScore}>
          <Input
            id={f("max")}
            type="text"
            inputMode="decimal"
            value={values.maxScore}
            onChange={(e) => set("maxScore", e.target.value)}
            disabled={isMoodle}
            className="font-mono"
            {...describedBy(f("max"), errors.maxScore)}
          />
        </Field>
        <Field id={f("weight")} label={es.notas.fields.weight} error={errors.weight}>
          <Input
            id={f("weight")}
            type="text"
            inputMode="decimal"
            value={values.weight}
            onChange={(e) => set("weight", e.target.value)}
            className="font-mono"
            {...describedBy(f("weight"), errors.weight, true)}
          />
        </Field>
      </div>
      <p className="-mt-2 text-[12.5px] text-muted-foreground">{es.notas.fields.weightHelp}</p>

      <Field id={f("date")} label={`${es.notas.fields.date} (${es.common.optional})`} error={errors.date}>
        <Input
          id={f("date")}
          type="date"
          value={values.date}
          onChange={(e) => set("date", e.target.value)}
          disabled={isMoodle}
          {...describedBy(f("date"), errors.date)}
        />
      </Field>

      <div className="flex items-center justify-between gap-2 pt-1">
        <div>
          {grade && !isMoodle ? (
            <Button type="button" variant="destructive" size="sm" onClick={remove} disabled={pending}>
              <Trash2 />
              {es.common.delete}
            </Button>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
            {es.common.cancel}
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? es.common.saving : es.common.save}
          </Button>
        </div>
      </div>
    </form>
  )
}

export function GradeDialog({
  grade,
  exam,
  defaultSubjectId,
  open,
  onOpenChange,
}: {
  grade?: Grade
  /** Fills in the form for the grade of this exam and ticks it off when saved. */
  exam?: Item
  defaultSubjectId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const title = grade ? es.notas.editTitle : es.notas.newTitle
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="type-title text-xl">{title}</DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </DialogHeader>
        {open ? (
          <GradeForm
            key={grade?.id ?? exam?.id ?? "new"}
            grade={grade}
            exam={exam}
            defaultSubjectId={defaultSubjectId}
            onDone={() => onOpenChange(false)}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function AddGradeButton({
  defaultSubjectId,
  variant = "default",
  size = "default",
}: {
  defaultSubjectId?: string
  variant?: "default" | "outline"
  size?: "default" | "sm"
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        <Plus />
        {es.notas.add}
      </Button>
      <GradeDialog defaultSubjectId={defaultSubjectId} open={open} onOpenChange={setOpen} />
    </>
  )
}
