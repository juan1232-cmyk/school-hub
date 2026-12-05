"use client"

import { useId, useState, useTransition } from "react"
import { toast } from "sonner"

import { saveStudyPrefs } from "@/app/actions/settings"
import { describedBy, Field } from "@/components/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { es } from "@/lib/i18n/es"
import type { StudyPrefs } from "@/lib/study-prefs"

const s = es.ajustes.study

type NumberKey = "blocksPerExam" | "blockMinutes" | "daysBefore" | "maxPerDay" | "breakMinutes"

const NUMBER_FIELDS: { key: NumberKey; label: string; min: number; max: number; step: number }[] = [
  { key: "blocksPerExam", label: s.blocksPerExam, min: 1, max: 12, step: 1 },
  { key: "blockMinutes", label: s.blockMinutes, min: 15, max: 180, step: 5 },
  { key: "daysBefore", label: s.daysBefore, min: 1, max: 21, step: 1 },
  { key: "maxPerDay", label: s.maxPerDay, min: 1, max: 6, step: 1 },
  { key: "breakMinutes", label: s.breakMinutes, min: 0, max: 120, step: 5 },
]

export function StudyPrefsForm({ initial }: { initial: StudyPrefs }) {
  const uid = useId()
  const [values, setValues] = useState<StudyPrefs>(initial)
  const [numbers, setNumbers] = useState<Record<NumberKey, string>>(() => ({
    blocksPerExam: String(initial.blocksPerExam),
    blockMinutes: String(initial.blockMinutes),
    daysBefore: String(initial.daysBefore),
    maxPerDay: String(initial.maxPerDay),
    breakMinutes: String(initial.breakMinutes),
  }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, startTransition] = useTransition()
  const f = (name: string) => `${uid}-${name}`

  function setWindow(which: "weekday" | "weekend", edge: "start" | "end", value: string) {
    setValues((v) => ({ ...v, [which]: { ...v[which], [edge]: value } }))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const payload: StudyPrefs = {
      ...values,
      blocksPerExam: Number(numbers.blocksPerExam),
      blockMinutes: Number(numbers.blockMinutes),
      daysBefore: Number(numbers.daysBefore),
      maxPerDay: Number(numbers.maxPerDay),
      breakMinutes: Number(numbers.breakMinutes),
    }
    startTransition(async () => {
      const result = await saveStudyPrefs(payload)
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        toast.error(result.error)
        return
      }
      setErrors({})
      toast.success(s.saved)
    })
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {NUMBER_FIELDS.map(({ key, label, min, max, step }) => (
          <Field key={key} id={f(key)} label={label} error={errors[key]}>
            <Input
              id={f(key)}
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              step={step}
              value={numbers[key]}
              onChange={(e) => setNumbers((n) => ({ ...n, [key]: e.target.value }))}
              className="tabular"
              {...describedBy(f(key), errors[key])}
            />
          </Field>
        ))}
      </div>

      {(["weekday", "weekend"] as const).map((which) => (
        <fieldset key={which} className="grid gap-2">
          <legend className="mb-2 text-sm">{which === "weekday" ? s.weekdays : s.weekends}</legend>
          <div className="grid grid-cols-2 gap-4">
            <Field id={f(`${which}-start`)} label={s.from} error={errors[`${which}.start`]}>
              <Input
                id={f(`${which}-start`)}
                type="time"
                step={900}
                value={values[which].start}
                onChange={(e) => setWindow(which, "start", e.target.value)}
                {...describedBy(f(`${which}-start`), errors[`${which}.start`])}
              />
            </Field>
            <Field id={f(`${which}-end`)} label={s.to} error={errors[`${which}.end`]}>
              <Input
                id={f(`${which}-end`)}
                type="time"
                step={900}
                value={values[which].end}
                onChange={(e) => setWindow(which, "end", e.target.value)}
                {...describedBy(f(`${which}-end`), errors[`${which}.end`])}
              />
            </Field>
          </div>
        </fieldset>
      ))}

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? es.common.saving : es.common.save}
        </Button>
      </div>
    </form>
  )
}
