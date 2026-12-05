"use client"

import type {
  DateSelectArg,
  DatesSetArg,
  EventClickArg,
  EventContentArg,
  EventDropArg,
  EventInput,
} from "@fullcalendar/core"
import esLocale from "@fullcalendar/core/locales/es"
import dayGridPlugin from "@fullcalendar/daygrid"
import interactionPlugin, { type EventResizeDoneArg } from "@fullcalendar/interaction"
import listPlugin from "@fullcalendar/list"
import luxonPlugin from "@fullcalendar/luxon3"
import FullCalendar from "@fullcalendar/react"
import timeGridPlugin from "@fullcalendar/timegrid"
import { CalendarClock, ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { toast } from "sonner"

import { acceptStudyPlan, moveItem } from "@/app/actions/items"
import { useHub } from "@/components/hub-context"
import { useItemDrawer } from "@/components/items/item-drawer"
import { Button } from "@/components/ui/button"
import { useIsDesktop } from "@/hooks/use-media-query"
import { addMadridDays, madridDateKey, startOfMadridDay, TIME_ZONE, toIso } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { isDeadlineType } from "@/lib/item-times"
import type { ProposedBlock } from "@/lib/planner"
import type { Item, ItemType } from "@/lib/types"
import { cn } from "@/lib/utils"

import type { CalendarProps, StudyProposal } from "./calendar-client"

type ViewKey = "dayGridMonth" | "timeGridWeek" | "timeGridThreeDay" | "listFourWeeks"

const DESKTOP_VIEWS: { key: ViewKey; label: string }[] = [
  { key: "dayGridMonth", label: es.calendar.views.month },
  { key: "timeGridWeek", label: es.calendar.views.week },
  { key: "listFourWeeks", label: es.calendar.views.list },
]

const MOBILE_VIEWS: { key: ViewKey; label: string }[] = [
  { key: "dayGridMonth", label: es.calendar.views.month },
  { key: "timeGridThreeDay", label: es.calendar.views.threeDays },
  { key: "listFourWeeks", label: es.calendar.views.list },
]

const STORAGE_KEY = { desktop: "hub.calendar.view.desktop", mobile: "hub.calendar.view.mobile" } as const
const DEFAULT_COLOR = "#9fbbe0"
const DEADLINE_MINUTES = 30

interface EventProps {
  kind: "item" | "proposal"
  itemId: string | null
  proposalIndex: number | null
  type: ItemType
  done: boolean
  color: string
}

function readStoredView(desktop: boolean): ViewKey | null {
  try {
    const value = window.localStorage.getItem(desktop ? STORAGE_KEY.desktop : STORAGE_KEY.mobile)
    const allowed = (desktop ? DESKTOP_VIEWS : MOBILE_VIEWS).map((v) => v.key)
    return value && (allowed as string[]).includes(value) ? (value as ViewKey) : null
  } catch {
    return null
  }
}

function storeView(desktop: boolean, view: ViewKey) {
  try {
    window.localStorage.setItem(desktop ? STORAGE_KEY.desktop : STORAGE_KEY.mobile, view)
  } catch {
    // Private mode: nothing to remember.
  }
}

/** Calendar input for one stored item. */
function itemToEvent(item: Item, color: string): EventInput | null {
  if (!item.start_at) return null
  const props: EventProps = {
    kind: "item",
    itemId: item.id,
    proposalIndex: null,
    type: item.type,
    done: item.status !== "pendiente",
    color,
  }
  if (item.all_day) {
    return {
      id: item.id,
      title: item.title,
      start: madridDateKey(item.start_at),
      end: item.end_at ? madridDateKey(item.end_at) : undefined,
      allDay: true,
      extendedProps: props,
    }
  }
  let end = item.end_at ?? undefined
  let durationEditable = true
  if (!item.end_at && isDeadlineType(item.type)) {
    // A deadline is a moment: show a short block that never crosses midnight.
    const start = new Date(item.start_at).getTime()
    const midnight = addMadridDays(startOfMadridDay(item.start_at), 1).getTime()
    end = toIso(new Date(Math.min(start + DEADLINE_MINUTES * 60_000, midnight)))
    durationEditable = false
  }
  return {
    id: item.id,
    title: item.title,
    start: item.start_at,
    end,
    allDay: false,
    durationEditable,
    extendedProps: props,
  }
}

function timeFromIso(value: string): string | null {
  return value.length >= 16 ? value.slice(11, 16) : null
}

export function CalendarView({ items, proposal }: CalendarProps) {
  const router = useRouter()
  const { subjectById } = useHub()
  const { openItem, openNew } = useItemDrawer()
  const isDesktop = useIsDesktop()
  const calendarRef = useRef<FullCalendar>(null)
  const [title, setTitle] = useState("")
  const [blocks, setBlocks] = useState<ProposedBlock[]>(proposal?.blocks ?? [])
  const [pending, startTransition] = useTransition()

  const views = isDesktop ? DESKTOP_VIEWS : MOBILE_VIEWS
  const planView: ViewKey = isDesktop ? "timeGridWeek" : "timeGridThreeDay"
  const hasPlan = Boolean(proposal && proposal.blocks.length > 0)

  const [view, setView] = useState<ViewKey>(() => {
    if (hasPlan) return planView
    return readStoredView(isDesktop) ?? (isDesktop ? "dayGridMonth" : "listFourWeeks")
  })

  // Keep the proposal in sync when the server sends a new plan.
  useEffect(() => {
    setBlocks(proposal?.blocks ?? [])
  }, [proposal])

  // Switching between phone and desktop layouts: fall back to an available view.
  useEffect(() => {
    const available = views.map((v) => v.key)
    if (!available.includes(view)) {
      const next = hasPlan ? planView : (readStoredView(isDesktop) ?? (isDesktop ? "dayGridMonth" : "listFourWeeks"))
      setView(next)
      calendarRef.current?.getApi().changeView(next)
    }
  }, [isDesktop, views, view, hasPlan, planView])

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])

  const events = useMemo<EventInput[]>(() => {
    const list: EventInput[] = []
    for (const item of items) {
      const color = (item.subject_id && subjectById.get(item.subject_id)?.color) || DEFAULT_COLOR
      const event = itemToEvent(item, color)
      if (event) list.push(event)
    }
    if (proposal && !proposal.notExam) {
      const exam = itemById.get(proposal.examId)
      const color = (exam?.subject_id && subjectById.get(exam.subject_id)?.color) || DEFAULT_COLOR
      blocks.forEach((block, index) => {
        const props: EventProps = { kind: "proposal", itemId: null, proposalIndex: index, type: "study_block", done: false, color }
        list.push({
          id: `proposal-${index}`,
          title: es.item.studyBlockTitle(proposal.examTitle),
          start: block.start,
          end: block.end,
          allDay: false,
          durationEditable: false,
          extendedProps: props,
        })
      })
    }
    return list
  }, [items, subjectById, proposal, blocks, itemById])

  const changeView = useCallback(
    (next: ViewKey) => {
      setView(next)
      storeView(isDesktop, next)
      calendarRef.current?.getApi().changeView(next)
    },
    [isDesktop],
  )

  const onDatesSet = useCallback(
    (arg: DatesSetArg) => setTitle(arg.view.title.charAt(0).toUpperCase() + arg.view.title.slice(1)),
    [],
  )

  const onSelect = useCallback(
    (arg: DateSelectArg) => {
      calendarRef.current?.getApi().unselect()
      const date = arg.startStr.slice(0, 10)
      if (arg.allDay) {
        openNew({ date, allDay: true })
        return
      }
      const endTime = arg.endStr.slice(0, 10) === date ? timeFromIso(arg.endStr) : null
      openNew({ date, allDay: false, startTime: timeFromIso(arg.startStr), endTime })
    },
    [openNew],
  )

  const onEventClick = useCallback(
    (arg: EventClickArg) => {
      arg.jsEvent.preventDefault()
      const props = arg.event.extendedProps as EventProps
      if (props.kind !== "item" || !props.itemId) return
      const item = itemById.get(props.itemId)
      if (item) openItem(item)
    },
    [itemById, openItem],
  )

  const onMove = useCallback(
    (arg: EventDropArg | EventResizeDoneArg) => {
      const props = arg.event.extendedProps as EventProps
      if (props.kind === "proposal" && props.proposalIndex !== null) {
        const start = arg.event.start
        const end = arg.event.end
        if (arg.event.allDay || !start || !end) {
          arg.revert()
          return
        }
        const index = props.proposalIndex
        setBlocks((current) => current.map((b, i) => (i === index ? { start: toIso(start), end: toIso(end) } : b)))
        return
      }
      if (!props.itemId) {
        arg.revert()
        return
      }
      const payload = {
        id: props.itemId,
        allDay: arg.event.allDay,
        start: arg.event.startStr,
        end: arg.event.endStr || null,
      }
      startTransition(async () => {
        const result = await moveItem(payload)
        if (!result.ok) {
          arg.revert()
          toast.error(result.error)
          return
        }
        toast.success(es.item.moved)
      })
    },
    [],
  )

  const renderEvent = useCallback((arg: EventContentArg) => {
    const props = arg.event.extendedProps as EventProps
    const viewType = arg.view.type
    const inline = viewType === "dayGridMonth"
    const showTime = !arg.event.allDay && !viewType.startsWith("list") && Boolean(arg.timeText)
    return (
      <div
        className={cn("hub-event", inline && "flex items-center gap-1.5")}
        data-type={props.type}
        data-done={props.done ? "true" : undefined}
        data-proposal={props.kind === "proposal" ? "true" : undefined}
        style={{ "--subject": props.color } as React.CSSProperties}
      >
        {showTime ? <div className="hub-event-time shrink-0">{arg.timeText}</div> : null}
        <div className="hub-event-title min-w-0">{arg.event.title}</div>
      </div>
    )
  }, [])

  function accept() {
    if (!proposal || blocks.length === 0) return
    startTransition(async () => {
      const result = await acceptStudyPlan({ examId: proposal.examId, blocks })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(es.calendar.proposal.accepted(result.data.created))
      router.replace("/calendario")
    })
  }

  const api = () => calendarRef.current?.getApi()

  return (
    <div className="grid gap-4">
      {proposal ? (
        <ProposalBanner proposal={proposal} count={blocks.length} pending={pending} onAccept={accept} onDiscard={() => router.replace("/calendario")} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label={es.calendar.previous} onClick={() => api()?.prev()}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={es.calendar.next} onClick={() => api()?.next()}>
            <ChevronRight />
          </Button>
          <Button variant="outline" size="sm" onClick={() => api()?.today()}>
            {es.calendar.today}
          </Button>
          <h2 className="ml-2 truncate text-[15px] tracking-[-0.01em]" aria-live="polite">
            {title}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <div role="tablist" aria-label={es.calendar.title} className="inline-flex rounded-full border border-border p-0.5">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={view === v.key}
                onClick={() => changeView(v.key)}
                className={cn(
                  "h-7 rounded-full px-3 text-xs transition-colors",
                  view === v.key ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={() => openNew()} className="hidden md:inline-flex">
            <Plus />
            {es.calendar.newItem}
          </Button>
        </div>
      </div>

      <div className="h-[calc(100dvh-15rem)] min-h-[480px] md:h-[calc(100dvh-14rem)] md:min-h-[560px]">
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin, luxonPlugin]}
          timeZone={TIME_ZONE}
          locale={esLocale}
          firstDay={1}
          initialView={view}
          initialDate={hasPlan && proposal ? proposal.blocks[0].start : undefined}
          views={{
            timeGridThreeDay: { type: "timeGrid", duration: { days: 3 } },
            listFourWeeks: { type: "list", duration: { weeks: 4 } },
          }}
          headerToolbar={false}
          height="100%"
          events={events}
          eventDisplay="block"
          eventContent={renderEvent}
          nowIndicator
          selectable
          selectMirror
          editable
          eventStartEditable
          eventDurationEditable
          snapDuration="00:15:00"
          eventLongPressDelay={350}
          selectLongPressDelay={350}
          slotMinTime="07:00:00"
          slotMaxTime="24:00:00"
          scrollTime="08:00:00"
          dayMaxEvents
          allDayText={es.common.allDay}
          noEventsContent={es.calendar.noEvents}
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          datesSet={onDatesSet}
          select={onSelect}
          eventClick={onEventClick}
          eventDrop={onMove}
          eventResize={onMove}
        />
      </div>
    </div>
  )
}

function ProposalBanner({
  proposal,
  count,
  pending,
  onAccept,
  onDiscard,
}: {
  proposal: StudyProposal
  count: number
  pending: boolean
  onAccept: () => void
  onDiscard: () => void
}) {
  const s = es.calendar.proposal
  let message: string
  let detail: string | null = null
  if (proposal.notExam) message = s.notExam
  else if (proposal.examPast) message = s.examPast
  else if (proposal.wanted === 0) message = es.inicio.studyPlanned(proposal.existing)
  else if (count === 0) message = s.none
  else {
    message = s.title(count, proposal.examTitle)
    detail = count < proposal.wanted ? s.partial(count, proposal.wanted) : s.hint
  }
  const canAccept = !proposal.notExam && !proposal.examPast && count > 0

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="grid min-w-0 gap-0.5">
          <p className="text-sm">{message}</p>
          {detail ? <p className="text-[13px] text-muted-foreground">{detail}</p> : null}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button variant="ghost" size="sm" onClick={onDiscard} disabled={pending}>
          {canAccept ? es.common.discard : es.common.close}
        </Button>
        {canAccept ? (
          <Button size="sm" onClick={onAccept} disabled={pending}>
            {pending ? es.common.saving : es.common.accept}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
