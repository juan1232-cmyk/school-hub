"use client"

import { createContext, useContext, useEffect, useMemo, useState } from "react"

import type { MoodleConnectionStatus, Subject } from "@/lib/types"

interface HubContextValue {
  subjects: Subject[]
  subjectById: Map<string, Subject>
  connection: MoodleConnectionStatus | null
  email: string | null
  serverNow: string
}

const HubContext = createContext<HubContextValue | null>(null)

export function HubProvider({
  subjects,
  connection,
  email,
  serverNow,
  children,
}: {
  subjects: Subject[]
  connection: MoodleConnectionStatus | null
  email: string | null
  serverNow: string
  children: React.ReactNode
}) {
  const value = useMemo(
    () => ({ subjects, subjectById: new Map(subjects.map((s) => [s.id, s])), connection, email, serverNow }),
    [subjects, connection, email, serverNow],
  )
  return <HubContext.Provider value={value}>{children}</HubContext.Provider>
}

export function useHub(): HubContextValue {
  const value = useContext(HubContext)
  if (!value) throw new Error("useHub must be used inside HubProvider")
  return value
}

/**
 * The current time. The first render uses the server's time so the HTML matches
 * during hydration; afterwards it follows the real clock, ticking every `intervalMs`.
 */
export function useNow(intervalMs = 60_000): Date {
  const { serverNow } = useHub()
  const [now, setNow] = useState(() => new Date(serverNow))
  useEffect(() => {
    setNow(new Date())
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
