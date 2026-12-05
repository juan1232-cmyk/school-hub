"use client"

import { Check } from "lucide-react"

import { isHexColor, SUBJECT_PALETTE } from "@/lib/colors"
import { es } from "@/lib/i18n/es"
import { cn } from "@/lib/utils"

/** Palette swatches plus a native colour input for any other colour. */
export function ColorSwatches({
  value,
  onChange,
  className,
  label = es.asignaturas.fields.color,
}: {
  value: string
  onChange: (hex: string) => void
  className?: string
  label?: string
}) {
  const current = value.toLowerCase()
  const custom = isHexColor(value) && !SUBJECT_PALETTE.some((c) => c === current)

  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap items-center gap-2", className)}>
      {SUBJECT_PALETTE.map((color) => {
        const active = current === color
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={color}
            title={color}
            onClick={() => onChange(color)}
            className={cn(
              "grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-background transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active && "ring-2 ring-foreground",
            )}
            style={{ backgroundColor: color }}
          >
            {active ? <Check className="size-3.5 text-[#26251e]" strokeWidth={3} /> : null}
          </button>
        )
      })}
      <label
        className={cn(
          "relative grid size-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-input ring-offset-2 ring-offset-background focus-within:ring-2 focus-within:ring-ring",
          custom && "border-solid ring-2 ring-foreground",
        )}
        style={custom ? { backgroundColor: value } : undefined}
        title={es.asignaturas.fields.color}
      >
        <span className="sr-only">{es.asignaturas.fields.color}</span>
        {custom ? null : <span aria-hidden="true" className="text-xs text-muted-foreground">+</span>}
        <input
          type="color"
          value={isHexColor(value) ? value : "#9fbbe0"}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  )
}
