"use client"

import { Pencil, Plus, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useId, useState, useTransition } from "react"
import { toast } from "sonner"

import { createSubject, deleteSubject, updateSubject } from "@/app/actions/subjects"
import { describedBy, Field } from "@/components/form-field"
import { ColorSwatches } from "@/components/subjects/color-swatches"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { DEFAULT_SUBJECT_COLOR, nextPaletteColor } from "@/lib/colors"
import { es } from "@/lib/i18n/es"
import type { Subject } from "@/lib/types"

interface Values {
  name: string
  shortName: string
  color: string
  teacher: string
}

function SubjectForm({
  subject,
  defaultColor,
  onDone,
  onCancel,
}: {
  subject?: Subject
  defaultColor: string
  onDone: (id: string) => void
  onCancel: () => void
}) {
  const uid = useId()
  const [values, setValues] = useState<Values>({
    name: subject?.name ?? "",
    shortName: subject?.short_name ?? "",
    color: subject?.color ?? defaultColor,
    teacher: subject?.teacher ?? "",
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, startTransition] = useTransition()
  const f = (name: string) => `${uid}-${name}`
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((v) => ({ ...v, [key]: value }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const payload = { name: values.name, shortName: values.shortName, color: values.color, teacher: values.teacher }
    startTransition(async () => {
      const result = subject ? await updateSubject(subject.id, payload) : await createSubject(payload)
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        toast.error(result.error)
        return
      }
      setErrors({})
      toast.success(subject ? es.asignaturas.updated : es.asignaturas.created)
      onDone(subject ? subject.id : (result.data as { id: string }).id)
    })
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {subject?.moodle_course_id != null ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-foreground">{es.asignaturas.fromMoodleNote}</p>
      ) : null}
      <Field id={f("name")} label={es.asignaturas.fields.name} error={errors.name}>
        <Input
          id={f("name")}
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          maxLength={120}
          autoFocus={!subject}
          required
          {...describedBy(f("name"), errors.name)}
        />
      </Field>
      <Field id={f("short")} label={es.asignaturas.fields.shortName} error={errors.shortName} hint={es.asignaturas.fields.shortNameHelp}>
        <Input
          id={f("short")}
          value={values.shortName}
          onChange={(e) => set("shortName", e.target.value)}
          maxLength={24}
          {...describedBy(f("short"), errors.shortName, true)}
        />
      </Field>
      <div className="grid gap-1.5">
        <span className="text-[13px] text-muted-foreground">{es.asignaturas.fields.color}</span>
        <ColorSwatches value={values.color} onChange={(hex) => set("color", hex)} />
        {errors.color ? (
          <p role="alert" className="text-[12.5px] text-destructive">
            {errors.color}
          </p>
        ) : null}
      </div>
      <Field id={f("teacher")} label={`${es.asignaturas.fields.teacher} (${es.common.optional})`} error={errors.teacher}>
        <Input
          id={f("teacher")}
          value={values.teacher}
          onChange={(e) => set("teacher", e.target.value)}
          maxLength={200}
          {...describedBy(f("teacher"), errors.teacher)}
        />
      </Field>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          {es.common.cancel}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? es.common.saving : es.common.save}
        </Button>
      </div>
    </form>
  )
}

/** Controlled dialog to create (no subject) or edit a subject. */
export function SubjectDialog({
  subject,
  usedColors = [],
  open,
  onOpenChange,
  onCreated,
}: {
  subject?: Subject
  usedColors?: string[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (id: string) => void
}) {
  const title = subject ? es.asignaturas.editTitle : es.asignaturas.newTitle
  const defaultColor = usedColors.length ? nextPaletteColor(usedColors) : DEFAULT_SUBJECT_COLOR
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="type-title text-xl">{title}</DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </DialogHeader>
        {open ? (
          <SubjectForm
            subject={subject}
            defaultColor={defaultColor}
            onCancel={() => onOpenChange(false)}
            onDone={(id) => {
              onOpenChange(false)
              if (!subject) onCreated?.(id)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function NewSubjectButton({ usedColors, variant = "default" }: { usedColors: string[]; variant?: "default" | "outline" }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <Plus />
        {es.asignaturas.new}
      </Button>
      <SubjectDialog usedColors={usedColors} open={open} onOpenChange={setOpen} />
    </>
  )
}

export function EditSubjectButton({ subject }: { subject: Subject }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil />
        {es.common.edit}
      </Button>
      <SubjectDialog subject={subject} open={open} onOpenChange={setOpen} />
    </>
  )
}

export function DeleteSubjectButton({ subject }: { subject: Subject }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function remove() {
    startTransition(async () => {
      const result = await deleteSubject(subject.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(es.asignaturas.deleted)
      setOpen(false)
      router.push("/asignaturas")
    })
  }

  return (
    <>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        <Trash2 />
        {es.asignaturas.deleteTitle}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{es.asignaturas.deleteConfirm(subject.name)}</AlertDialogTitle>
            <AlertDialogDescription>{es.asignaturas.deleteBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{es.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                remove()
              }}
              disabled={pending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {pending ? es.common.deleting : es.common.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
