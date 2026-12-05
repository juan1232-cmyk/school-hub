"use client"

import dynamic from "next/dynamic"

import { Skeleton } from "@/components/ui/skeleton"
import type { ProposedBlock } from "@/lib/planner"
import type { Item } from "@/lib/types"

export interface StudyProposal {
  examId: string
  examTitle: string
  blocks: ProposedBlock[]
  wanted: number
  existing: number
  examPast: boolean
  notExam: boolean
}

export interface CalendarProps {
  items: Item[]
  proposal: StudyProposal | null
}

function CalendarSkeleton() {
  return (
    <div className="grid gap-4" aria-hidden="true">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-48 rounded-full" />
        <Skeleton className="h-9 w-56 rounded-full" />
      </div>
      <Skeleton className="h-[calc(100dvh-15rem)] min-h-[480px] rounded-xl md:h-[calc(100dvh-14rem)] md:min-h-[560px]" />
    </div>
  )
}

// FullCalendar measures the DOM, so it only renders in the browser.
const CalendarView = dynamic(() => import("./calendar-view").then((m) => m.CalendarView), {
  ssr: false,
  loading: CalendarSkeleton,
})

export function CalendarClient(props: CalendarProps) {
  return <CalendarView {...props} />
}
