import { es } from "@/lib/i18n/es"
import { cn } from "@/lib/utils"

export interface SubjectLike {
  name: string
  short_name?: string | null
  color: string
}

export function SubjectDot({ color, className }: { color: string | null | undefined; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 rounded-full", !color && "border border-faint", className)}
      style={color ? { backgroundColor: color } : undefined}
    />
  )
}

/** Subject name with its colour dot. Uses the short name when `short` is set. */
export function SubjectChip({
  subject,
  short = false,
  className,
}: {
  subject: SubjectLike | null | undefined
  short?: boolean
  className?: string
}) {
  const label = subject ? (short && subject.short_name ? subject.short_name : subject.name) : es.common.noSubject
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-muted-foreground", className)}>
      <SubjectDot color={subject?.color} />
      <span className="truncate">{label}</span>
    </span>
  )
}
