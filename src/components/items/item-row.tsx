"use client"

import { Check, Play } from "lucide-react"
import Link from "next/link"
import { useOptimistic, useTransition } from "react"
import { toast } from "sonner"

import { setItemStatus } from "@/app/actions/items"
import { useHub, useNow } from "@/components/hub-context"
import { useItemDrawer } from "@/components/items/item-drawer"
import { SubjectChip } from "@/components/subject-chip"
import { TypeBadge } from "@/components/type-badge"
import { calendarDaysUntil, formatRelativeDays, formatShortDay, formatTime } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import type { Item, ItemStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Round checkbox that marks an item hecha / pendiente. "Entregada" comes from Moodle and is read-only. */
export function StatusToggle({ item, className }: { item: Item; className?: string }) {
  const [status, setOptimistic] = useOptimistic<ItemStatus, ItemStatus>(item.status, (_, next) => next)
  const [, startTransition] = useTransition()
  const done = status !== "pendiente"
  const locked = item.status === "entregada"
  const label = locked
    ? es.item.submittedInMoodle
    : done
      ? es.tareas.toggleUndone(item.title)
      : es.tareas.toggleDone(item.title)

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      title={label}
      disabled={locked}
      onClick={() => {
        const next: ItemStatus = done ? "pendiente" : "hecha"
        startTransition(async () => {
          setOptimistic(next)
          const result = await setItemStatus(item.id, next)
          if (!result.ok) toast.error(result.error)
        })
      }}
      className={cn(
        "relative grid size-5 shrink-0 place-items-center rounded-full border transition-colors after:absolute after:-inset-2.5",
        done ? "border-success bg-success text-white" : "border-input hover:border-foreground/40",
        locked && "cursor-default opacity-90",
        className,
      )}
    >
      {done ? <Check className="size-3" strokeWidth={3} /> : null}
    </button>
  )
}

export function ItemRow({
  item,
  showDate = true,
  showRelative = true,
  className,
}: {
  item: Item
  showDate?: boolean
  showRelative?: boolean
  className?: string
}) {
  const { subjectById } = useHub()
  const { openItem } = useItemDrawer()
  const now = useNow()
  const subject = item.subject_id ? subjectById.get(item.subject_id) : null
  const done = item.status !== "pendiente"
  const days = item.start_at ? calendarDaysUntil(item.start_at, now) : null
  const overdue = !done && item.type !== "event" && item.start_at !== null && new Date(item.start_at) < now && item.type !== "exam"
  const withToggle = item.type !== "event"

  return (
    <li className={cn("group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-accent/60", className)}>
      {withToggle ? <StatusToggle item={item} /> : <span className="size-5 shrink-0" aria-hidden="true" />}
      <button type="button" onClick={() => openItem(item)} className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none">
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className={cn("truncate text-sm", done && "text-muted-foreground line-through decoration-faint")}>
            {item.title}
          </span>
          <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <SubjectChip subject={subject} short className="max-w-[55%]" />
            {showDate && item.start_at ? (
              <span className="shrink-0 font-mono text-[11.5px]">
                {item.all_day ? formatShortDay(item.start_at) : `${formatShortDay(item.start_at)} ${formatTime(item.start_at)}`}
              </span>
            ) : null}
            {!showDate && item.start_at && !item.all_day ? (
              <span className="shrink-0 font-mono text-[11.5px]">{formatTime(item.start_at)}</span>
            ) : null}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {item.type === "exam" ? <TypeBadge type="exam" /> : null}
          {showRelative && days !== null && !done ? (
            <span className={cn("font-mono text-[11.5px] tabular", overdue ? "text-destructive" : "text-muted-foreground")}>
              {formatRelativeDays(days)}
            </span>
          ) : null}
        </span>
      </button>
      {item.type === "study_block" && !done && days === 0 ? (
        <Link
          href={`/estudiar?bloque=${item.id}`}
          aria-label={`${es.study.title}: ${item.title}`}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
        >
          <Play className="size-4" />
        </Link>
      ) : null}
    </li>
  )
}
