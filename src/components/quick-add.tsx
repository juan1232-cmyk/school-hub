"use client"

import { CornerDownLeft, Plus, SlidersHorizontal } from "lucide-react"
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, useTransition } from "react"
import { toast } from "sonner"

import { createItem } from "@/app/actions/items"
import { useHub } from "@/components/hub-context"
import { useItemDrawer } from "@/components/items/item-drawer"
import { SubjectDot } from "@/components/subject-chip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatShortDay, fromMadridWallTime } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { parseQuickAdd, type QuickAddResult } from "@/lib/quick-add/parse"
import { ITEM_TYPES, type ItemType } from "@/lib/types"
import { cn } from "@/lib/utils"

interface QuickAddApi {
  open: () => void
}

const QuickAddContext = createContext<QuickAddApi | null>(null)

export function useQuickAdd(): QuickAddApi {
  const api = useContext(QuickAddContext)
  if (!api) throw new Error("useQuickAdd must be used inside QuickAddProvider")
  return api
}

const NONE = "none"

export function QuickAddProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const api = useMemo(() => ({ open: () => setOpen(true) }), [])

  // Ctrl+K / Cmd+K anywhere opens quick add.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <QuickAddContext.Provider value={api}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-[12dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-[560px]"
          aria-describedby={undefined}
        >
          {open ? <QuickAddPanel onClose={() => setOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </QuickAddContext.Provider>
  )
}

type Overrides = Partial<Pick<QuickAddResult, "title" | "type" | "subjectId" | "date" | "time">>

function QuickAddPanel({ onClose }: { onClose: () => void }) {
  const { subjects } = useHub()
  const { openNew } = useItemDrawer()
  const uid = useId()
  const [text, setText] = useState("")
  const [overrides, setOverrides] = useState<Overrides>({})
  const [pending, startTransition] = useTransition()

  const parsed = useMemo(() => parseQuickAdd(text, subjects, new Date()), [text, subjects])
  const value: QuickAddResult = { ...parsed, ...overrides }
  const title = (overrides.title ?? parsed.title).trim()
  const canSave = text.trim().length > 0 && title.length > 0

  const save = useCallback(() => {
    if (!canSave || pending) return
    startTransition(async () => {
      const result = await createItem({
        title,
        type: value.type,
        subjectId: value.subjectId,
        date: value.date,
        allDay: !value.time,
        startTime: value.time,
        endTime: value.time ? value.endTime : null,
        description: "",
        url: "",
        status: "pendiente",
      })
      if (!result.ok) {
        toast.error(result.fieldErrors ? Object.values(result.fieldErrors)[0] : result.error)
        return
      }
      toast.success(es.quickAdd.saved(title))
      onClose()
    })
  }, [canSave, pending, title, value.type, value.subjectId, value.date, value.time, value.endTime, onClose])

  function moreOptions() {
    onClose()
    openNew({
      title,
      type: value.type,
      subjectId: value.subjectId,
      date: value.date,
      allDay: !value.time,
      startTime: value.time,
      endTime: value.time ? value.endTime : null,
    })
  }

  const whenLabel = value.date
    ? `${formatShortDay(fromMadridWallTime(value.date, "12:00"))}${value.time ? `, ${value.time}${value.endTime ? `-${value.endTime}` : ""}` : ""}`
    : es.quickAdd.noDate

  return (
    <div>
      <DialogTitle className="sr-only">{es.quickAdd.title}</DialogTitle>
      <DialogDescription className="sr-only">{es.quickAdd.hint}</DialogDescription>
      <div className="flex items-center gap-3 border-b border-hairline px-4">
        <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setOverrides((o) => ({ ...o, title: undefined }))
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault()
              save()
            }
          }}
          placeholder={es.quickAdd.placeholder}
          aria-label={es.quickAdd.title}
          className="h-14 w-full bg-transparent text-base outline-none placeholder:text-faint"
          maxLength={300}
        />
      </div>

      {text.trim() ? (
        <div className="grid gap-3 px-4 py-4">
          <div className="grid grid-cols-[88px_1fr] items-center gap-x-3 gap-y-2.5 text-sm">
            <label htmlFor={`${uid}-title`} className="type-label">
              {es.quickAdd.title_}
            </label>
            <Input
              id={`${uid}-title`}
              value={overrides.title ?? parsed.title}
              onChange={(e) => setOverrides((o) => ({ ...o, title: e.target.value }))}
              className="h-9"
            />

            <span className="type-label">{es.quickAdd.type}</span>
            <Select value={value.type} onValueChange={(v) => setOverrides((o) => ({ ...o, type: v as ItemType }))}>
              <SelectTrigger size="sm" className="w-full" aria-label={es.quickAdd.type}>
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

            <span className="type-label">{es.quickAdd.subject}</span>
            <Select
              value={value.subjectId ?? NONE}
              onValueChange={(v) => setOverrides((o) => ({ ...o, subjectId: v === NONE ? null : v }))}
            >
              <SelectTrigger size="sm" className="w-full" aria-label={es.quickAdd.subject}>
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

            <label htmlFor={`${uid}-date`} className="type-label">
              {es.quickAdd.when}
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${uid}-date`}
                type="date"
                value={value.date ?? ""}
                onChange={(e) => setOverrides((o) => ({ ...o, date: e.target.value || null }))}
                className="h-9 flex-1"
              />
              <Input
                type="time"
                aria-label={es.item.fields.start}
                value={value.time ?? ""}
                onChange={(e) => setOverrides((o) => ({ ...o, time: e.target.value || null }))}
                className="h-9 w-[7.5rem]"
                disabled={!value.date}
              />
            </div>
          </div>
          <p className={cn("font-mono text-xs", value.date ? "text-muted-foreground" : "text-faint")}>{whenLabel}</p>
        </div>
      ) : (
        <div className="grid gap-2 px-4 py-4">
          <p className="text-sm text-muted-foreground">{es.quickAdd.hint}</p>
          <div className="flex flex-wrap gap-2">
            {es.quickAdd.examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setText(example)}
                className="rounded-full border border-border px-3 py-1 font-mono text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-hairline bg-muted/50 px-4 py-2.5">
        <Button type="button" variant="ghost" size="sm" onClick={moreOptions}>
          <SlidersHorizontal />
          {es.quickAdd.detailed}
        </Button>
        <Button type="button" size="sm" onClick={save} disabled={!canSave || pending}>
          {pending ? es.common.saving : es.quickAdd.save}
          <CornerDownLeft className="opacity-60" />
        </Button>
      </div>
    </div>
  )
}
