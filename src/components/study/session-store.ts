"use client"

import { useSyncExternalStore } from "react"

import type { StudySession } from "@/lib/study"

const KEY = "hub:study-session"
const listeners = new Set<() => void>()
let cachedRaw: string | null = null
let cached: StudySession | null = null

function read(): StudySession | null {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(KEY)
  } catch {
    return cached
  }
  if (raw === cachedRaw) return cached
  cachedRaw = raw
  try {
    const value = raw ? (JSON.parse(raw) as StudySession) : null
    cached = value && typeof value.startedAt === "number" && value.plannedMinutes > 0 ? value : null
  } catch {
    cached = null
  }
  return cached
}

export function writeSession(session: StudySession | null): void {
  cached = session
  try {
    if (session) {
      cachedRaw = JSON.stringify(session)
      window.localStorage.setItem(KEY, cachedRaw)
    } else {
      cachedRaw = null
      window.localStorage.removeItem(KEY)
    }
  } catch {
    // Storage blocked: the timer still works until the page is closed.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

/** The running session, null when there is none, undefined while the page hydrates. */
export function useStudySession(): StudySession | null | undefined {
  return useSyncExternalStore<StudySession | null | undefined>(subscribe, read, () => undefined)
}
