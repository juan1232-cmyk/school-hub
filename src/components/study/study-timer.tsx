"use client"

import { Minus, Pause, Play, Plus, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"
import { toast } from "sonner"

import { saveStudySession } from "@/app/actions/study"
import { useHub } from "@/components/hub-context"
import { AddMistakeButton } from "@/components/study/add-mistake"
import { MistakeReview, type ReviewItem } from "@/components/study/mistake-review"
import { MockCorrection } from "@/components/study/mock-correction"
import { useStudySession, writeSession } from "@/components/study/session-store"
import { SubjectChip, SubjectDot } from "@/components/subject-chip"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { es } from "@/lib/i18n/es"
import type { StudyMode } from "@/lib/practice"
import { elapsedMs, formatClock, formatMinutes, isFinished, togglePause, type StudySession } from "@/lib/study"
import { cn } from "@/lib/utils"

/** Something to study: an upcoming exam (with its next planned session, if any) or a subject. */
export interface StudyChoice {
  key: string
  examId: string | null
  blockId: string | null
  subjectId: string | null
  title: string
  minutes: number
  done: number
  total: number
  /** Suggested kind of session. */
  mode: StudyMode
}

const LENGTHS = [25, 45, 60]
const MODES = ["ejercicios", "errores", "simulacro"] as const

// Created on the "Empezar" tap, because browsers only allow sound after one.
let audio: AudioContext | null = null

function ring() {
  try {
    navigator.vibrate?.([200, 100, 200])
    if (!audio) return
    for (const delay of [0, 0.35]) {
      const tone = audio.createOscillator()
      const gain = audio.createGain()
      const at = audio.currentTime + delay
      tone.frequency.value = 880
      gain.gain.setValueAtTime(0.2, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3)
      tone.connect(gain).connect(audio.destination)
      tone.start(at)
      tone.stop(at + 0.3)
    }
  } catch {
    // No sound available: the screen already shows that it finished.
  }
}

export function StudyTimer({
  choices,
  initialKey,
  practice,
  due,
}: {
  choices: StudyChoice[]
  initialKey: string
  /** Whether mistakes and mocks can be saved (their tables exist). */
  practice: boolean
  due: ReviewItem[]
}) {
  const session = useStudySession()
  const router = useRouter()

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-40 flex flex-col overflow-y-auto bg-background">
      <div className="flex justify-end p-3">
        <Button variant="ghost" size="icon-lg" aria-label={es.common.close} onClick={() => router.push("/")}>
          <X className="size-5" />
        </Button>
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 shrink-0 flex-col items-center justify-center gap-8 px-6 pb-16">
        {session === undefined ? null : session ? (
          <Running key={session.id} session={session} practice={practice} due={due} />
        ) : (
          <Setup choices={choices} initialKey={initialKey} practice={practice} due={due} />
        )}
      </div>
    </div>
  )
}

function Setup({ choices, initialKey, practice, due }: { choices: StudyChoice[]; initialKey: string; practice: boolean; due: ReviewItem[] }) {
  const { subjectById } = useHub()
  const [key, setKey] = useState(initialKey)
  const choice = choices.find((c) => c.key === key)
  const [picked, setPicked] = useState<number | null>(null)
  const [pickedMode, setPickedMode] = useState<StudyMode | null>(null)
  const [problems, setProblems] = useState(5)
  const mode = pickedMode ?? choice?.mode ?? "ejercicios"
  const dueCount = due.filter((m) => m.subject_id === choice?.subjectId).length
  const minutes = picked ?? choice?.minutes ?? 45
  const lengths = [...new Set([...LENGTHS, choice?.minutes ?? 45])].sort((a, b) => a - b)
  const exams = choices.filter((c) => c.examId || c.blockId)
  const subjects = choices.filter((c) => !c.examId && !c.blockId)

  if (!choice) return <p className="text-center text-sm text-muted-foreground">{es.study.nothingToStudy}</p>

  function start() {
    try {
      audio ??= new AudioContext()
      void audio.resume()
    } catch {
      // Sound is optional.
    }
    writeSession({
      id: crypto.randomUUID(),
      blockId: choice!.blockId,
      examId: choice!.examId,
      subjectId: choice!.subjectId,
      title: choice!.title,
      mode,
      problems: mode === "simulacro" ? problems : 0,
      plannedMinutes: minutes,
      startedAt: Date.now(),
      pausedAt: null,
      pausedMs: 0,
    })
  }

  const option = (c: StudyChoice) => (
    <SelectItem key={c.key} value={c.key}>
      <SubjectDot color={c.subjectId ? subjectById.get(c.subjectId)?.color : null} />
      {c.title}
    </SelectItem>
  )

  return (
    <>
      <h1 className="sr-only">{es.study.title}</h1>
      <div className="flex items-baseline gap-2">
        <span className="chrome-text text-8xl leading-none font-bold tracking-tight tabular">{minutes}</span>
        <span className="text-xl text-muted-foreground">min</span>
      </div>

      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label={es.study.length}>
        {lengths.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n === minutes}
            onClick={() => setPicked(n)}
            className={cn("tabular h-11 min-w-16 rounded-full px-5 text-sm", n === minutes ? "bg-primary text-primary-foreground" : "bg-card")}
          >
            {n}
          </button>
        ))}
      </div>

      <div className="grid w-full gap-2">
        <Select
          value={key}
          onValueChange={(v) => {
            setKey(v)
            setPicked(null)
            setPickedMode(null)
          }}
        >
          <SelectTrigger aria-label={es.study.what} className="h-14! w-full rounded-2xl border-0 bg-card px-5 text-base">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {exams.length ? (
              <SelectGroup>
                <SelectLabel>{es.itemTypePlural.exam}</SelectLabel>
                {exams.map(option)}
              </SelectGroup>
            ) : null}
            {subjects.length ? (
              <SelectGroup>
                <SelectLabel>{es.nav.asignaturas}</SelectLabel>
                {subjects.map(option)}
              </SelectGroup>
            ) : null}
          </SelectContent>
        </Select>
        {choice.total > 0 ? (
          <p className="text-center text-sm text-muted-foreground tabular">{es.study.sessions(choice.done, choice.total)}</p>
        ) : null}
      </div>

      {practice && choice.subjectId ? (
        <div className="grid w-full gap-3">
          <div className="grid grid-cols-3 gap-1 rounded-full bg-card p-1" role="group" aria-label={es.practice.mode}>
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={m === mode}
                disabled={m === "errores" && dueCount === 0}
                onClick={() => setPickedMode(m)}
                className={cn("h-10 rounded-full text-sm disabled:text-faint", m === mode && "bg-background shadow-sm")}
              >
                {es.practice.modes[m]}
                {m === "errores" && dueCount ? <span className="tabular"> {dueCount}</span> : null}
              </button>
            ))}
          </div>
          <p className="text-center text-sm text-balance text-muted-foreground">{es.practice.howTo[mode]}</p>
          {mode === "simulacro" ? (
            <div className="flex items-center justify-center gap-3">
              <Button variant="secondary" size="icon-lg" aria-label={es.practice.fewer} disabled={problems <= 1} onClick={() => setProblems(problems - 1)}>
                <Minus />
              </Button>
              <span className="min-w-28 text-center tabular" aria-live="polite">
                {es.practice.problems(problems)}
              </span>
              <Button variant="secondary" size="icon-lg" aria-label={es.practice.morePlease} disabled={problems >= 30} onClick={() => setProblems(problems + 1)}>
                <Plus />
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <Button size="lg" className="h-14 w-full text-base" onClick={start}>
        <Play />
        {es.study.start}
      </Button>
    </>
  )
}

function Running({ session, practice, due }: { session: StudySession; practice: boolean; due: ReviewItem[] }) {
  const { subjectById } = useHub()
  const router = useRouter()
  const [now, setNow] = useState(() => Date.now())
  const [ended, setEnded] = useState(false)
  const [allReviewed, setAllReviewed] = useState(false)
  const [pending, startTransition] = useTransition()
  const subject = session.subjectId ? subjectById.get(session.subjectId) : null
  const total = session.plannedMinutes * 60_000
  const elapsed = elapsedMs(session, now)
  const finished = isFinished(session, now)
  const paused = session.pausedAt !== null
  const running = !paused && !finished
  const minutes = Math.floor(elapsed / 60_000)
  const clock = formatClock(total - elapsed)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [running])

  // Rings only when the end is reached with the timer on screen, not when reopening it later.
  const wasRunning = useRef(running)
  useEffect(() => {
    if (wasRunning.current && finished) ring()
    wasRunning.current = running
  }, [running, finished])

  // Keep the phone awake while the timer is on screen.
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      if (document.visibilityState !== "visible") return
      try {
        const next = await navigator.wakeLock.request("screen")
        if (cancelled) void next.release()
        else lock = next
      } catch {
        // Low battery or not allowed.
      }
    }
    void acquire()
    document.addEventListener("visibilitychange", acquire)
    return () => {
      cancelled = true
      document.removeEventListener("visibilitychange", acquire)
      void lock?.release()
    }
  }, [running])

  function pauseOrResume() {
    const at = Date.now()
    setNow(at)
    writeSession(togglePause(session, at))
  }

  function finishEarly() {
    if (minutes < 1) {
      writeSession(null)
      return
    }
    if (!paused) pauseOrResume()
    setEnded(true)
  }

  async function store(completed = false) {
    try {
      const result = await saveStudySession({
        id: session.id,
        blockId: session.blockId,
        examId: session.examId,
        subjectId: session.subjectId,
        plannedMinutes: session.plannedMinutes,
        startedAt: session.startedAt,
        minutes,
        completed,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
    } catch {
      // No connection: the session stays here, ready to save again.
      toast.error(es.common.genericError)
      return
    }
    writeSession(null)
    toast.success(es.study.saved(formatMinutes(minutes)))
    router.push("/")
  }

  const save = () => startTransition(() => store(allReviewed))

  const done = finished || ended
  const isMock = session.mode === "simulacro"
  const reviewing = session.mode === "errores" && !done
  const toReview = due.filter((m) => m.subject_id === session.subjectId)
  const size = 288
  const stroke = 14
  const r = (size - stroke) / 2
  const length = 2 * Math.PI * r

  const heading = (
    <div className="grid justify-items-center gap-1 text-center">
      {subject ? <SubjectChip subject={subject} className="text-sm" /> : null}
      <h1 className="line-clamp-2 text-lg font-medium">{session.title}</h1>
    </div>
  )

  if (isMock && done) {
    return (
      <>
        {heading}
        <MockCorrection session={session} pending={pending} onSaved={() => store(true)} />
        <Button variant="ghost" size="lg" className="-mt-4 text-muted-foreground" disabled={pending} onClick={() => writeSession(null)}>
          {es.common.discard}
        </Button>
      </>
    )
  }

  if (reviewing) {
    return (
      <>
        <div className="flex w-full items-center justify-between gap-3">
          <SubjectChip subject={subject} className="text-sm" />
          <span role="timer" className="tabular font-medium">
            {clock}
          </span>
        </div>
        <MistakeReview items={toReview} onFinished={() => {
            setAllReviewed(true)
            finishEarly()
          }} />
        <Button variant="ghost" size="lg" className="text-muted-foreground" onClick={finishEarly}>
          {es.study.finish}
        </Button>
      </>
    )
  }

  return (
    <>
      {heading}

      <div className="relative grid place-items-center">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-72 max-w-full -rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
          {elapsed > 0 ? (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={subject?.color ?? "currentColor"}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${(length * elapsed) / total} ${length}`}
            />
          ) : null}
        </svg>
        <div className="absolute grid justify-items-center gap-1">
          <span role="timer" className="chrome-text text-6xl leading-none font-bold tracking-tight tabular">
            {done ? minutes : clock}
          </span>
          {done || paused ? <span className="text-sm text-muted-foreground">{done ? es.study.minutesStudied(minutes) : es.study.paused}</span> : null}
        </div>
      </div>

      {done ? (
        <div className="grid w-full gap-2">
          <Button size="lg" className="h-14 w-full text-base" onClick={save} disabled={pending}>
            {pending ? es.common.saving : es.common.save}
          </Button>
          {finished ? null : (
            <Button
              variant="ghost"
              size="lg"
              disabled={pending}
              onClick={() => {
                setEnded(false)
                pauseOrResume()
              }}
            >
              {es.study.resume}
            </Button>
          )}
          <Button variant="ghost" size="lg" className="text-muted-foreground" disabled={pending} onClick={() => writeSession(null)}>
            {es.common.discard}
          </Button>
        </div>
      ) : isMock ? (
        <div className="grid w-full gap-3 text-center">
          <p className="text-sm text-muted-foreground tabular">{es.practice.problems(session.problems)}</p>
          <Button size="lg" className="h-14 text-base" onClick={finishEarly}>
            {es.practice.correct}
          </Button>
        </div>
      ) : (
        <div className="grid w-full grid-cols-2 gap-2">
          {practice && session.subjectId ? <AddMistakeButton subjectId={session.subjectId} className="col-span-2 h-14 text-base" /> : null}
          <Button variant="secondary" size="lg" className="h-14 text-base" onClick={finishEarly}>
            {es.study.finish}
          </Button>
          <Button size="lg" className="h-14 text-base" onClick={pauseOrResume}>
            {paused ? <Play /> : <Pause />}
            {paused ? es.study.resume : es.study.pause}
          </Button>
        </div>
      )}
    </>
  )
}
