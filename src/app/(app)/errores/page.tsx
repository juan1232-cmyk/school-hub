import { Play } from "lucide-react"
import Link from "next/link"

import { EmptyState, PageHeader } from "@/components/page-header"
import { DeleteMistakeButton } from "@/components/study/delete-mistake"
import { SubjectChip } from "@/components/subject-chip"
import { Button } from "@/components/ui/button"
import { requireUser } from "@/lib/auth"
import { getPractice, getSubjects } from "@/lib/data"
import { calendarDaysUntil, formatRelativeDays, fromMadridWallTime } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { dueMistakes, isOpen, reasonCounts } from "@/lib/practice"

export const metadata = { title: es.practice.mistakes }

export default async function ErroresPage() {
  const user = await requireUser()
  const now = new Date()
  const [practice, subjects] = await Promise.all([getPractice(user.supabase), getSubjects(user.supabase)])
  const mistakes = practice?.mistakes ?? []
  const groups = subjects
    .map((subject) => ({ subject, all: mistakes.filter((m) => m.subject_id === subject.id) }))
    .filter((g) => g.all.length)

  return (
    <div className="max-w-2xl">
      <PageHeader title={es.practice.mistakes} />
      {groups.length ? (
        <div className="grid gap-4">
          {groups.map(({ subject, all }) => {
            const open = all.filter(isOpen).sort((a, b) => a.due_on.localeCompare(b.due_on))
            const due = dueMistakes(all, now)
            const counts = reasonCounts(all)
            const max = counts[0].count
            return (
              <section key={subject.id} className="grid gap-5 rounded-3xl bg-card p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="min-w-0 font-medium">
                    <SubjectChip subject={subject} className="text-foreground" />
                  </h2>
                  {due.length ? (
                    <Button asChild size="sm">
                      <Link href={`/estudiar?asignatura=${subject.id}`}>
                        <Play />
                        {es.practice.redo(due.length)}
                      </Link>
                    </Button>
                  ) : null}
                </div>
                <ul className="grid gap-2.5 text-sm">
                  {counts.map((c) => (
                    <li key={c.reason} className="grid gap-1">
                      <span className="flex justify-between gap-2">
                        <span className="text-muted-foreground">{es.practice.reasons[c.reason]}</span>
                        <span className="tabular">{c.count}</span>
                      </span>
                      <span className="h-2 rounded-r" style={{ width: `${(c.count / max) * 100}%`, backgroundColor: subject.color }} />
                    </li>
                  ))}
                </ul>
                {open.length ? (
                  <ul className="divide-y divide-hairline border-t border-hairline">
                    {open.map((m) => (
                      <li key={m.id} className="flex items-center gap-2 py-2">
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate text-sm">{m.title}</span>
                          <span className="text-xs text-muted-foreground">
                            {es.practice.back(formatRelativeDays(Math.max(0, calendarDaysUntil(fromMadridWallTime(m.due_on), now))))}
                          </span>
                        </span>
                        <DeleteMistakeButton id={m.id} title={m.title} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{es.practice.allClosed}</p>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <EmptyState>{es.practice.empty}</EmptyState>
      )}
    </div>
  )
}
