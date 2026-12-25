"use client"

import { ArrowUpRight, CalendarClock, CheckCircle2, Circle, Pencil, Play, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition } from "react"
import { toast } from "sonner"

import { deleteItem, setItemStatus } from "@/app/actions/items"
import { useHub, useNow } from "@/components/hub-context"
import { emptyItemValues, ItemForm, itemToValues, type ItemFormValues } from "@/components/items/item-form"
import { SubjectChip } from "@/components/subject-chip"
import { TypeBadge } from "@/components/type-badge"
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useIsDesktop } from "@/hooks/use-media-query"
import { calendarDaysUntil, formatLongDay, formatRelativeDays, formatTime } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { createClient } from "@/lib/supabase/client"
import type { Item } from "@/lib/types"
import { cn } from "@/lib/utils"

type DrawerState =
  | { mode: "closed" }
  | { mode: "view"; item: Item }
  | { mode: "edit"; item: Item }
  | { mode: "create"; initial: ItemFormValues }

interface ItemDrawerApi {
  openItem: (item: Item) => void
  openNew: (defaults?: Partial<ItemFormValues>) => void
}

const ItemDrawerContext = createContext<ItemDrawerApi | null>(null)

export function useItemDrawer(): ItemDrawerApi {
  const api = useContext(ItemDrawerContext)
  if (!api) throw new Error("useItemDrawer must be used inside ItemDrawerProvider")
  return api
}

export function ItemDrawerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DrawerState>({ mode: "closed" })
  const [open, setOpen] = useState(false)
  const isDesktop = useIsDesktop()

  const api = useMemo<ItemDrawerApi>(
    () => ({
      openItem: (item) => {
        setState({ mode: "view", item })
        setOpen(true)
      },
      openNew: (defaults) => {
        setState({ mode: "create", initial: emptyItemValues(defaults) })
        setOpen(true)
      },
    }),
    [],
  )

  const close = useCallback(() => setOpen(false), [])

  const title =
    state.mode === "create" ? es.item.newTitle : state.mode === "edit" ? es.item.editTitle : es.item.detailsTitle

  return (
    <ItemDrawerContext.Provider value={api}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={isDesktop ? "right" : "bottom"}
          className={cn(
            "gap-0 border-hairline bg-popover p-0",
            isDesktop ? "w-full sm:max-w-[440px]" : "max-h-[92dvh] rounded-t-2xl",
          )}
        >
          <SheetHeader className="border-b border-hairline px-5 py-4">
            <SheetTitle className="type-label">{title}</SheetTitle>
            <SheetDescription className="sr-only">{title}</SheetDescription>
          </SheetHeader>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 py-5 pb-safe">
            {state.mode === "view" ? (
              <ItemDetail item={state.item} onEdit={() => setState({ mode: "edit", item: state.item })} onClose={close} />
            ) : state.mode === "edit" ? (
              <ItemForm
                key={`edit-${state.item.id}`}
                item={state.item}
                initial={itemToValues(state.item)}
                onDone={close}
                onCancel={() => setState({ mode: "view", item: state.item })}
              />
            ) : state.mode === "create" ? (
              <ItemForm key="create" initial={state.initial} onDone={close} onCancel={close} />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </ItemDrawerContext.Provider>
  )
}

function ItemDetail({ item, onEdit, onClose }: { item: Item; onEdit: () => void; onClose: () => void }) {
  const router = useRouter()
  const { subjectById } = useHub()
  const now = useNow()
  const [pending, startTransition] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const [childCount, setChildCount] = useState(0)
  const [parentTitle, setParentTitle] = useState<string | null>(null)
  const subject = item.subject_id ? subjectById.get(item.subject_id) : null
  const isTask = item.type !== "event"
  const isMoodle = item.source === "moodle"

  // Exams: how many study blocks hang from them. Study blocks: their exam's title.
  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    if (item.type === "exam") {
      supabase
        .from("items")
        .select("id", { count: "exact", head: true })
        .eq("parent_item_id", item.id)
        .then(({ count }) => {
          if (!cancelled) setChildCount(count ?? 0)
        })
    }
    if (item.parent_item_id) {
      supabase
        .from("items")
        .select("title")
        .eq("id", item.parent_item_id)
        .maybeSingle()
        .then(({ data }) => {
          if (!cancelled) setParentTitle(data?.title ?? null)
        })
    }
    return () => {
      cancelled = true
    }
  }, [item.id, item.type, item.parent_item_id])

  const days = item.start_at ? calendarDaysUntil(item.start_at, now) : null
  const examUpcoming = item.type === "exam" && item.start_at && new Date(item.start_at).getTime() > now.getTime()

  function toggleStatus() {
    const next = item.status === "hecha" ? "pendiente" : "hecha"
    startTransition(async () => {
      const result = await setItemStatus(item.id, next)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(next === "hecha" ? es.itemStatus.hecha : es.itemStatus.pendiente)
      onClose()
    })
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteItem(item.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(es.item.deleted)
      setConfirming(false)
      onClose()
    })
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <TypeBadge type={item.type} />
          <span className="text-xs text-muted-foreground">{es.itemSource[item.source]}</span>
          {item.status !== "pendiente" ? (
            <span className="inline-flex items-center gap-1 text-xs text-success">
              <CheckCircle2 className="size-3.5" />
              {es.itemStatus[item.status]}
            </span>
          ) : null}
        </div>
        <h2 className={cn("type-title text-[22px] break-words", item.status !== "pendiente" && "text-muted-foreground")}>
          {item.title}
        </h2>
        {item.parent_item_id && parentTitle ? (
          <p className="text-sm text-muted-foreground">{es.item.studyBlockOf(parentTitle)}</p>
        ) : null}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
        <dt className="text-muted-foreground">{es.item.fields.subject}</dt>
        <dd className="min-w-0">
          <SubjectChip subject={subject} className="text-foreground" />
        </dd>
        <dt className="text-muted-foreground">{es.item.fields.date}</dt>
        <dd>
          {item.start_at ? (
            <span className="grid gap-0.5">
              <span>{formatLongDay(item.start_at)}</span>
              <span className="font-mono text-[12.5px] text-muted-foreground">
                {item.all_day
                  ? es.common.allDay
                  : `${formatTime(item.start_at)}${item.end_at ? ` - ${formatTime(item.end_at)}` : ""}`}
                {days !== null ? ` · ${formatRelativeDays(days)}` : ""}
              </span>
            </span>
          ) : (
            <span className="text-muted-foreground">{es.common.noDate}</span>
          )}
        </dd>
      </dl>

      {item.description ? (
        <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{item.description}</p>
      ) : null}

      {isMoodle ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-foreground">
          {item.user_edited ? es.item.fromMoodleEdited : es.item.fromMoodle}
        </p>
      ) : null}

      <div className="grid gap-2">
        {item.type === "study_block" && item.status === "pendiente" ? (
          <Button
            size="lg"
            onClick={() => {
              onClose()
              router.push(`/estudiar?bloque=${item.id}`)
            }}
          >
            <Play />
            {es.study.title}
          </Button>
        ) : null}
        {isTask && item.status !== "entregada" ? (
          <Button onClick={toggleStatus} disabled={pending} variant={item.status === "hecha" || item.type === "study_block" ? "outline" : "default"} size="lg">
            {item.status === "hecha" ? <Circle /> : <CheckCircle2 />}
            {item.status === "hecha" ? es.item.markPending : es.item.markDone}
          </Button>
        ) : null}
        {item.status === "entregada" ? (
          <p className="flex items-center gap-2 text-sm text-success">
            <CheckCircle2 className="size-4" />
            {es.item.submittedInMoodle}
          </p>
        ) : null}
        {examUpcoming ? (
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              onClose()
              router.push(`/calendario?plan=${item.id}`)
            }}
          >
            <CalendarClock />
            {es.inicio.planStudy}
            {childCount > 0 ? <span className="text-muted-foreground">· {es.inicio.studyPlanned(childCount)}</span> : null}
          </Button>
        ) : null}
        {item.url ? (
          <Button asChild variant="outline" size="lg">
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              <ArrowUpRight />
              {es.common.openInMoodle}
            </a>
          </Button>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-hairline pt-4">
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil />
          {es.common.edit}
        </Button>
        {isMoodle ? null : (
          <Button variant="destructive" size="sm" onClick={() => setConfirming(true)} disabled={pending}>
            <Trash2 />
            {es.common.delete}
          </Button>
        )}
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{es.item.deleteConfirmTitle(item.title)}</AlertDialogTitle>
            <AlertDialogDescription>
              {childCount > 0 ? es.item.deleteConfirmBodyWithBlocks(childCount) : es.item.deleteConfirmBody}
            </AlertDialogDescription>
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
    </div>
  )
}
