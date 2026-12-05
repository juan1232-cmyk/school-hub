"use client"

import { useId, useState, useTransition } from "react"
import { toast } from "sonner"

import { createItem, updateItem } from "@/app/actions/items"
import { describedBy, Field } from "@/components/form-field"
import { useHub } from "@/components/hub-context"
import { SubjectDot } from "@/components/subject-chip"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { es } from "@/lib/i18n/es"
import { timesToWallTime } from "@/lib/item-times"
import { ITEM_TYPES, type Item, type ItemStatus, type ItemType } from "@/lib/types"

export interface ItemFormValues {
  title: string
  type: ItemType
  subjectId: string | null
  date: string | null
  allDay: boolean
  startTime: string | null
  endTime: string | null
  description: string
  url: string
  status: ItemStatus
}

export function emptyItemValues(defaults: Partial<ItemFormValues> = {}): ItemFormValues {
  return {
    title: "",
    type: "event",
    subjectId: null,
    date: null,
    allDay: true,
    startTime: null,
    endTime: null,
    description: "",
    url: "",
    status: "pendiente",
    ...defaults,
  }
}

export function itemToValues(item: Item): ItemFormValues {
  const wall = timesToWallTime(item)
  return {
    title: item.title,
    type: item.type,
    subjectId: item.subject_id,
    date: wall.date,
    allDay: wall.date ? wall.allDay : true,
    startTime: wall.startTime,
    endTime: wall.endTime,
    description: item.description ?? "",
    url: item.url ?? "",
    status: item.status,
  }
}

const NONE = "none"

export function ItemForm({
  item,
  initial,
  onDone,
  onCancel,
}: {
  item?: Item
  initial: ItemFormValues
  onDone: (id: string | null) => void
  onCancel: () => void
}) {
  const { subjects } = useHub()
  const uid = useId()
  const [values, setValues] = useState<ItemFormValues>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, startTransition] = useTransition()
  const isMoodle = item?.source === "moodle"
  const set = <K extends keyof ItemFormValues>(key: K, value: ItemFormValues[K]) => setValues((v) => ({ ...v, [key]: value }))
  const f = (name: string) => `${uid}-${name}`

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const payload = {
      title: values.title,
      type: values.type,
      subjectId: values.subjectId,
      date: values.date || null,
      allDay: values.date ? values.allDay : false,
      startTime: values.date && !values.allDay ? values.startTime || null : null,
      endTime: values.date && !values.allDay ? values.endTime || null : null,
      description: values.description,
      url: values.url,
      status: values.status,
    }
    startTransition(async () => {
      const result = item ? await updateItem(item.id, payload) : await createItem(payload)
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        toast.error(result.error)
        return
      }
      setErrors({})
      toast.success(item ? es.item.updated : es.item.created(values.title.trim()))
      onDone(item ? item.id : (result.data as { id: string }).id)
    })
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {isMoodle ? <p className="rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-foreground">{es.item.fromMoodleEditWarning}</p> : null}

      <Field id={f("title")} label={es.item.fields.title} error={errors.title}>
        <Input
          id={f("title")}
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder={es.item.placeholders.title}
          maxLength={300}
          autoFocus={!item}
          required
          {...describedBy(f("title"), errors.title)}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id={f("type")} label={es.item.fields.type}>
          <Select value={values.type} onValueChange={(v) => set("type", v as ItemType)}>
            <SelectTrigger id={f("type")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ITEM_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {es.itemType[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field id={f("status")} label={es.item.fields.status}>
          <Select value={values.status} onValueChange={(v) => set("status", v as ItemStatus)} disabled={values.status === "entregada"}>
            <SelectTrigger id={f("status")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pendiente">{es.itemStatus.pendiente}</SelectItem>
              <SelectItem value="hecha">{es.itemStatus.hecha}</SelectItem>
              {values.status === "entregada" ? <SelectItem value="entregada">{es.itemStatus.entregada}</SelectItem> : null}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Field id={f("subject")} label={es.item.fields.subject}>
        <Select value={values.subjectId ?? NONE} onValueChange={(v) => set("subjectId", v === NONE ? null : v)}>
          <SelectTrigger id={f("subject")} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{es.common.noSubject}</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                <SubjectDot color={s.color} />
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <div className="grid gap-3">
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field id={f("date")} label={es.item.fields.date} error={errors.date}>
            <Input
              id={f("date")}
              type="date"
              value={values.date ?? ""}
              onChange={(e) => set("date", e.target.value || null)}
              {...describedBy(f("date"), errors.date)}
            />
          </Field>
          <label htmlFor={f("allday")} className="flex h-10 items-center gap-2 text-[13px] text-muted-foreground">
            <Switch
              id={f("allday")}
              checked={values.allDay}
              disabled={!values.date}
              onCheckedChange={(checked) =>
                setValues((v) => ({
                  ...v,
                  allDay: checked,
                  startTime: checked ? null : (v.startTime ?? "17:00"),
                }))
              }
            />
            {es.item.fields.allDay}
          </label>
        </div>
        {values.date && !values.allDay ? (
          <div className="grid grid-cols-2 gap-3">
            <Field id={f("start")} label={es.item.fields.start} error={errors.startTime}>
              <Input
                id={f("start")}
                type="time"
                step={300}
                value={values.startTime ?? ""}
                onChange={(e) => set("startTime", e.target.value || null)}
                {...describedBy(f("start"), errors.startTime)}
              />
            </Field>
            <Field id={f("end")} label={`${es.item.fields.end} (${es.common.optional})`} error={errors.endTime}>
              <Input
                id={f("end")}
                type="time"
                step={300}
                value={values.endTime ?? ""}
                onChange={(e) => set("endTime", e.target.value || null)}
                {...describedBy(f("end"), errors.endTime)}
              />
            </Field>
          </div>
        ) : null}
      </div>

      {isMoodle ? null : (
        <>
          <Field id={f("description")} label={es.item.fields.description} error={errors.description}>
            <Textarea
              id={f("description")}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder={es.item.placeholders.description}
              maxLength={5000}
              rows={3}
            />
          </Field>
          <Field id={f("url")} label={`${es.item.fields.url} (${es.common.optional})`} error={errors.url}>
            <Input
              id={f("url")}
              type="url"
              inputMode="url"
              value={values.url}
              onChange={(e) => set("url", e.target.value)}
              placeholder={es.item.placeholders.url}
              {...describedBy(f("url"), errors.url)}
            />
          </Field>
        </>
      )}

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
