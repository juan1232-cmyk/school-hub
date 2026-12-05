import { Skeleton } from "@/components/ui/skeleton"
import { es } from "@/lib/i18n/es"

export default function Loading() {
  return (
    <div className="grid gap-8" aria-busy="true">
      <span className="sr-only">{es.common.loading}</span>
      <div className="grid gap-3">
        <Skeleton className="h-3 w-32 bg-muted" />
        <Skeleton className="h-9 w-64 bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-40 rounded-xl bg-muted" />
        <Skeleton className="h-40 rounded-xl bg-muted" />
        <Skeleton className="h-40 rounded-xl bg-muted" />
      </div>
      <div className="grid gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-11 rounded-lg bg-muted" />
        ))}
      </div>
    </div>
  )
}
