import { SubjectDot } from "@/components/subject-chip"
import { madridDateKey } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { formatMinutes, type StudyDay } from "@/lib/study"
import type { Subject } from "@/lib/types"
import { cn } from "@/lib/utils"

const HEIGHT = 88

/** Time studied this week: one bar per day, split by subject, with the exact totals below. */
export function StudyWeek({ days, subjects, now }: { days: StudyDay[]; subjects: Subject[]; now: Date }) {
  const byId = new Map(subjects.map((s) => [s.id, s]))
  const max = Math.max(60, ...days.map((d) => d.minutes))
  const total = days.reduce((sum, d) => sum + d.minutes, 0)
  const todayKey = madridDateKey(now)
  const totals = new Map<string | null, number>()
  for (const s of days.flatMap((d) => d.bySubject)) totals.set(s.subjectId, (totals.get(s.subjectId) ?? 0) + s.minutes)
  const name = (id: string | null) => (id && byId.get(id)?.name) || es.common.noSubject
  const color = (id: string | null) => (id ? byId.get(id)?.color : null)

  return (
    <div className="grid gap-4 rounded-3xl bg-card p-5">
      <span className="text-3xl leading-none font-semibold tracking-tight tabular">{formatMinutes(total)}</span>
      <ul className="grid grid-cols-7 gap-2">
        {days.map((day, i) => (
          <li
            key={day.key}
            className="group relative grid justify-items-center gap-2 outline-none"
            tabIndex={day.minutes ? 0 : undefined}
            aria-label={`${es.study.weekdays[i]}: ${formatMinutes(day.minutes)}`}
          >
            <span className="flex w-full flex-col justify-end gap-0.5" style={{ height: HEIGHT }}>
              {day.minutes ? (
                day.bySubject.map((s) => (
                  <span
                    key={s.subjectId ?? "none"}
                    className="mx-auto w-full max-w-6 bg-muted-foreground first:rounded-t"
                    style={{ height: Math.max(3, (s.minutes / max) * HEIGHT), backgroundColor: color(s.subjectId) ?? undefined }}
                  />
                ))
              ) : (
                <span className="mx-auto h-0.5 w-full max-w-6 bg-border" />
              )}
            </span>
            <span className={cn("text-xs text-muted-foreground", day.key === todayKey && "font-semibold text-foreground")}>
              {es.study.weekdays[i].charAt(0)}
            </span>
            {day.minutes ? (
              <span className="pointer-events-none absolute -top-5 z-10 hidden rounded-lg bg-primary px-2 py-1 text-xs whitespace-nowrap text-primary-foreground tabular group-hover:block group-focus:block">
                {formatMinutes(day.minutes)}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {totals.size ? (
        <ul className="grid gap-1.5 text-sm">
          {[...totals]
            .sort((a, b) => b[1] - a[1])
            .map(([id, minutes]) => (
              <li key={id ?? "none"} className="flex items-center gap-2">
                <SubjectDot color={color(id)} />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{name(id)}</span>
                <span className="tabular">{formatMinutes(minutes)}</span>
              </li>
            ))}
        </ul>
      ) : null}
    </div>
  )
}
