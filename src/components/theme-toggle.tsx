"use client"

import { Monitor, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

import { es } from "@/lib/i18n/es"
import { cn } from "@/lib/utils"

const OPTIONS = [
  { value: "system", label: es.ajustes.appearance.system, icon: Monitor },
  { value: "light", label: es.ajustes.appearance.light, icon: Sun },
  { value: "dark", label: es.ajustes.appearance.dark, icon: Moon },
] as const

/** Segmented control: Sistema / Claro / Oscuro. */
export function ThemeSegmented({ showLabels = false, className }: { showLabels?: boolean; className?: string }) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const current = mounted ? (theme ?? "system") : "system"

  return (
    <div role="radiogroup" aria-label={es.ajustes.appearance.theme} className={cn("inline-flex rounded-full border border-border p-0.5", className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = current === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors",
              active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {showLabels ? label : null}
          </button>
        )
      })}
    </div>
  )
}
