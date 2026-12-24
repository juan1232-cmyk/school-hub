import type { CSSProperties } from "react"

import { ringFraction } from "@/lib/grade-overview"

/** Ring that closes when the average reaches the target. Draws itself in on load. */
export function GradeRing({
  average,
  color,
  size = 44,
  stroke = 6,
}: {
  average: number | null
  color: string | null | undefined
  size?: number
  stroke?: number
}) {
  const r = (size - stroke) / 2
  const length = 2 * Math.PI * r
  const filled = length * ringFraction(average)
  const c = size / 2
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0">
      <circle cx={c} cy={c} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
      {filled > 0 ? (
        <circle
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke={color ?? "currentColor"}
          strokeWidth={stroke}
          strokeDasharray={`${filled} ${length}`}
          transform={`rotate(-90 ${c} ${c})`}
          className="grade-ring"
          style={{ "--ring-len": filled } as CSSProperties}
        />
      ) : null}
    </svg>
  )
}
