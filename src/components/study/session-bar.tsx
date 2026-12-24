"use client"

import { Pause, Timer } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

import { useHub } from "@/components/hub-context"
import { useStudySession } from "@/components/study/session-store"
import { es } from "@/lib/i18n/es"
import { elapsedMs, formatClock, type StudySession } from "@/lib/study"

/** While a session runs, a small pill on every other screen that leads back to the timer. */
export function SessionBar() {
  const session = useStudySession()
  const pathname = usePathname()
  if (!session || pathname === "/estudiar") return null
  return <Bar session={session} />
}

function Bar({ session }: { session: StudySession }) {
  const { subjectById } = useHub()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const subject = session.subjectId ? subjectById.get(session.subjectId) : null
  const left = session.plannedMinutes * 60_000 - elapsedMs(session, now)
  return (
    <Link
      href="/estudiar"
      aria-label={es.study.backToSession}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] left-4 z-30 flex h-12 max-w-[calc(100vw-7rem)] items-center gap-2.5 rounded-full bg-primary px-5 text-sm text-primary-foreground shadow-lg shadow-black/20 md:right-8 md:bottom-8 md:left-auto"
    >
      {session.pausedAt === null ? <Timer className="size-4" /> : <Pause className="size-4" />}
      <span className="truncate">{subject?.short_name || subject?.name || es.itemType.study_block}</span>
      <span className="tabular font-medium">{left > 0 ? formatClock(left) : es.study.finished}</span>
    </Link>
  )
}
