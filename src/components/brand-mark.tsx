import { cn } from "@/lib/utils"

/** App mark: a calendar page with a folded corner and a single orange accent. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-6", className)}>
      <rect x="3" y="5" width="26" height="24" rx="6" className="fill-foreground" />
      <rect x="3" y="5" width="26" height="7" rx="3" className="fill-foreground" />
      <path d="M8 3v5M24 3v5" strokeWidth="2.4" strokeLinecap="round" className="stroke-foreground" />
      <rect x="8.5" y="15.5" width="5" height="4" rx="1.2" className="fill-background" />
      <rect x="15.5" y="15.5" width="5" height="4" rx="1.2" className="fill-background opacity-60" />
      <rect x="8.5" y="21.5" width="5" height="4" rx="1.2" className="fill-background opacity-60" />
      <rect x="15.5" y="21.5" width="5" height="4" rx="1.2" fill="#f54e00" />
    </svg>
  )
}

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-[15px] tracking-[-0.01em]">Mi Hub Escolar</span>
    </span>
  )
}
