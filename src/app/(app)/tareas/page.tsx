import { AddItemButton } from "@/components/add-buttons"
import { ItemList } from "@/components/item-list"
import { EmptyState, PageHeader, Section } from "@/components/page-header"
import { byStart, isOverdue, isTask, isUpcoming, weekWindow } from "@/lib/agenda"
import { requireUser } from "@/lib/auth"
import { getItems, getSubjects } from "@/lib/data"
import { calendarDaysUntil } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import type { Item } from "@/lib/types"

import { TareasFilters, type EstadoFilter, type FechaFilter } from "./tareas-filters"

export const metadata = { title: es.tareas.title }

const ESTADOS: readonly EstadoFilter[] = ["pendientes", "entregadas", "hechas", "todas"]
const FECHAS: readonly FechaFilter[] = ["proximas", "atrasadas", "semana", "sinFecha", "todas"]

type GroupKey = keyof typeof es.tareas.groups
const GROUP_ORDER: GroupKey[] = ["overdue", "today", "tomorrow", "thisWeek", "later", "noDate", "past"]

function param(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined
}

/** Pending, and its due moment has passed (any age). */
function isPastDue(item: Item, now: Date): boolean {
  if (!item.start_at || item.status !== "pendiente") return false
  return !isUpcoming(item, now)
}

function groupOf(item: Item, now: Date, weekEnd: Date): GroupKey {
  if (!item.start_at) return "noDate"
  if (isOverdue(item, now)) return "overdue"
  if (!isUpcoming(item, now)) return "past"
  const days = calendarDaysUntil(item.start_at, now)
  if (days === 0) return "today"
  if (days === 1) return "tomorrow"
  if (new Date(item.start_at).getTime() < weekEnd.getTime()) return "thisWeek"
  return "later"
}

export default async function TareasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const user = await requireUser()
  const now = new Date()
  const [allItems, subjects] = await Promise.all([getItems(user.supabase), getSubjects(user.supabase)])

  const subjectParam = param(params.asignatura)
  const asignatura = subjectParam && subjects.some((s) => s.id === subjectParam) ? subjectParam : "todas"
  const estadoParam = param(params.estado)
  const estado: EstadoFilter = ESTADOS.find((e) => e === estadoParam) ?? "pendientes"
  const fechaParam = param(params.fecha)
  const fecha: FechaFilter = FECHAS.find((f) => f === fechaParam) ?? "proximas"

  const tasks = allItems.filter(isTask)
  const week = weekWindow(now)

  const filtered = tasks.filter((item) => {
    if (asignatura !== "todas" && item.subject_id !== asignatura) return false
    if (estado === "pendientes" && item.status !== "pendiente") return false
    if (estado === "entregadas" && item.status !== "entregada") return false
    if (estado === "hechas" && item.status !== "hecha") return false
    switch (fecha) {
      case "proximas":
        return !item.start_at || isUpcoming(item, now) || isOverdue(item, now)
      case "atrasadas":
        return isPastDue(item, now)
      case "semana": {
        if (!item.start_at) return false
        const days = calendarDaysUntil(item.start_at, now)
        return days >= 0 && new Date(item.start_at).getTime() < week.end.getTime()
      }
      case "sinFecha":
        return !item.start_at
      default:
        return true
    }
  })

  const groups = new Map<GroupKey, Item[]>()
  for (const item of filtered) {
    const key = groupOf(item, now, week.end)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  for (const [key, list] of groups) {
    list.sort(byStart)
    if (key === "past") list.reverse()
  }

  return (
    <div>
      <PageHeader
        title={es.tareas.title}
        description={`${es.tareas.subtitle} · ${es.tareas.count(filtered.length)}`}
        actions={<AddItemButton defaults={{ type: "assignment" }} label={es.common.add} />}
      />
      <TareasFilters asignatura={asignatura} estado={estado} fecha={fecha} />

      {filtered.length === 0 ? (
        <EmptyState>{tasks.length === 0 ? es.tareas.emptyAll : es.tareas.empty}</EmptyState>
      ) : (
        <div className="grid gap-8">
          {GROUP_ORDER.filter((key) => groups.has(key)).map((key) => {
            const list = groups.get(key) ?? []
            return (
              <Section key={key} title={`${es.tareas.groups[key]} · ${list.length}`}>
                <ItemList items={list} />
              </Section>
            )
          })}
        </div>
      )}
    </div>
  )
}
