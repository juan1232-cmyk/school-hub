"use client"

import { usePathname, useRouter } from "next/navigation"
import { useTransition } from "react"

import { useHub } from "@/components/hub-context"
import { SubjectDot } from "@/components/subject-chip"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { es } from "@/lib/i18n/es"
import { cn } from "@/lib/utils"

export type EstadoFilter = "pendientes" | "entregadas" | "hechas" | "todas"
export type FechaFilter = "proximas" | "atrasadas" | "semana" | "sinFecha" | "todas"

const ESTADOS: EstadoFilter[] = ["pendientes", "entregadas", "hechas", "todas"]
const FECHAS: FechaFilter[] = ["proximas", "atrasadas", "semana", "sinFecha", "todas"]
const ALL = "todas"

export function TareasFilters({ asignatura, estado, fecha }: { asignatura: string; estado: EstadoFilter; fecha: FechaFilter }) {
  const router = useRouter()
  const pathname = usePathname()
  const { subjects } = useHub()
  const [pending, startTransition] = useTransition()

  function update(key: string, value: string, defaultValue: string) {
    const current: Record<string, [string, string]> = {
      asignatura: [asignatura, ALL],
      estado: [estado, "pendientes"],
      fecha: [fecha, "proximas"],
    }
    current[key] = [value, defaultValue]
    const params = new URLSearchParams()
    for (const [name, [v, d]] of Object.entries(current)) if (v !== d) params.set(name, v)
    const query = params.toString()
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }))
  }

  return (
    <div className={cn("mb-8 grid gap-3 sm:grid-cols-3", pending && "opacity-70")}>
      <label className="grid gap-1.5">
        <span className="type-label">{es.tareas.filters.subject}</span>
        <Select value={asignatura} onValueChange={(v) => update("asignatura", v, ALL)}>
          <SelectTrigger className="w-full" aria-label={es.tareas.filters.subject}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{es.tareas.filters.allSubjects}</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                <SubjectDot color={s.color} />
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="grid gap-1.5">
        <span className="type-label">{es.tareas.filters.status}</span>
        <Select value={estado} onValueChange={(v) => update("estado", v, "pendientes")}>
          <SelectTrigger className="w-full" aria-label={es.tareas.filters.status}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ESTADOS.map((e) => (
              <SelectItem key={e} value={e}>
                {es.tareas.filters.statusOptions[e]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="grid gap-1.5">
        <span className="type-label">{es.tareas.filters.when}</span>
        <Select value={fecha} onValueChange={(v) => update("fecha", v, "proximas")}>
          <SelectTrigger className="w-full" aria-label={es.tareas.filters.when}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FECHAS.map((f) => (
              <SelectItem key={f} value={f}>
                {es.tareas.filters.whenOptions[f]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    </div>
  )
}
