// Quick add: "examen mates jueves" -> { type: exam, subject: Matemáticas, date: next Thursday }

import { classifyTitle, normalizeText } from "@/lib/moodle/classify"
import { parseWhen } from "@/lib/quick-add/date-parse"
import { matchSubject, type MatchableSubject } from "@/lib/quick-add/subject-match"
import type { ItemType } from "@/lib/types"

export interface QuickAddResult {
  title: string
  type: ItemType
  subjectId: string | null
  date: string | null
  time: string | null
  endTime: string | null
}

const STUDY_WORDS = /^(estudiar|estudio|repasar|repaso)\b/

// Words that describe the type; they should not be used to guess the subject.
const TYPE_WORDS = new Set([
  "examen", "examenes", "prueba", "pruebas", "control", "controles", "evaluacion",
  "cuestionario", "cuestionarios", "quiz", "test", "tarea", "tareas", "entrega", "entregas",
  "entregar", "deberes", "estudiar", "estudio", "repasar", "repaso", "evento", "tema",
])

// Connector words left dangling at the edges after removing the date phrase.
const EDGE_WORDS = new Set([
  "el", "la", "los", "las", "de", "del", "a", "al", "para", "en", "por", "hasta", "antes",
  "desde", "dia", "este", "esta", "que", "viene", "proximo", "y", "con", "sobre",
])

export function cleanTitle(raw: string): string {
  let words = raw.replace(/\s+/g, " ").trim().split(" ").filter(Boolean)
  const isEdge = (w: string) => EDGE_WORDS.has(normalizeText(w).replace(/[.,;:]+$/, ""))
  while (words.length && isEdge(words[words.length - 1])) words = words.slice(0, -1)
  while (words.length && isEdge(words[0])) words = words.slice(1)
  const title = words.join(" ").replace(/[\s,;:.-]+$/, "")
  return title ? title.charAt(0).toUpperCase() + title.slice(1) : ""
}

export function detectType(text: string): ItemType {
  const folded = normalizeText(text.trim())
  if (STUDY_WORDS.test(folded)) return "study_block"
  return classifyTitle(text)
}

export function parseQuickAdd(text: string, subjects: readonly MatchableSubject[], now: Date): QuickAddResult {
  const when = parseWhen(text, now)

  // Remove the date/time phrases from the text to get the title.
  let rest = ""
  let cursor = 0
  for (const [start, end] of when.spans) {
    rest += `${text.slice(cursor, start)} `
    cursor = end
  }
  rest += text.slice(cursor)

  const type = detectType(text)
  const subjectId = matchSubject(rest, subjects, TYPE_WORDS)
  const title = cleanTitle(rest)

  return {
    title,
    type,
    subjectId,
    date: when.date,
    time: when.time,
    endTime: when.endTime,
  }
}
