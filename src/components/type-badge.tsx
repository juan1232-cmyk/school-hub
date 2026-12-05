import { es } from "@/lib/i18n/es"
import type { ItemType } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Small uppercase pill. Exams get the brand orange so they stand out everywhere. */
export function TypeBadge({ type, className }: { type: ItemType; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-medium tracking-[0.08em] uppercase",
        type === "exam" ? "bg-brand/10 text-brand ring-1 ring-brand/25 ring-inset" : "bg-secondary text-muted-foreground",
        className,
      )}
    >
      {es.itemType[type]}
    </span>
  )
}
