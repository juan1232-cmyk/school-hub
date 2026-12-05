// Fuzzy subject matching for quick add: "mates" -> "Matemáticas Académicas 4º ESO".

import { normalizeText } from "@/lib/moodle/classify"

export interface MatchableSubject {
  id: string
  name: string
  short_name: string | null
}

// Common school nicknames -> words that appear in official subject names.
const ALIASES: Record<string, string[]> = {
  mates: ["matematicas"],
  mate: ["matematicas"],
  mat: ["matematicas"],
  lengua: ["lengua", "castellana"],
  lit: ["literatura"],
  fyq: ["fisica", "quimica"],
  fq: ["fisica", "quimica"],
  bio: ["biologia"],
  byg: ["biologia", "geologia"],
  geo: ["geografia", "geologia"],
  historia: ["historia", "geografia"],
  sociales: ["sociales", "geografia", "historia"],
  ingles: ["ingles", "english"],
  english: ["ingles", "english"],
  frances: ["frances", "francais"],
  french: ["frances", "francais"],
  aleman: ["aleman"],
  ef: ["educacion", "fisica"],
  gym: ["educacion", "fisica"],
  gimnasia: ["educacion", "fisica"],
  filo: ["filosofia"],
  eco: ["economia"],
  tecno: ["tecnologia"],
  info: ["informatica", "tic", "digitalizacion"],
  tic: ["tic", "informatica"],
  plastica: ["plastica", "visual"],
  eplv: ["plastica", "visual"],
  dibujo: ["dibujo", "plastica"],
  musica: ["musica"],
  reli: ["religion"],
  latin: ["latin"],
  griego: ["griego"],
  quimica: ["quimica"],
  fisica: ["fisica"],
}

const STOPWORDS = new Set([
  "de", "del", "la", "las", "el", "los", "y", "e", "a", "en", "para", "con", "por", "o", "u",
  "eso", "bach", "bachillerato", "curso", "grupo", "clase", "i", "ii", "iii",
])

function tokens(text: string): string[] {
  return normalizeText(text)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0 && !STOPWORDS.has(t) && !/^\d+[oa]?$/.test(t))
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = temp
    }
  }
  return prev[b.length]
}

/** Score how well one typed word points at a subject (0 = not at all). */
function wordScore(word: string, subjectTokens: string[], shortTokens: string[]): number {
  if (shortTokens.includes(word)) return 100
  let best = 0
  const aliases = ALIASES[word]
  if (aliases) {
    const hits = aliases.filter((a) => subjectTokens.includes(a)).length
    if (hits > 0) best = Math.max(best, 80 + hits)
  }
  subjectTokens.forEach((token, index) => {
    // A word matching the first word of the name ("física" -> "Física y Química")
    // beats one matching a later word ("Educación Física").
    const lead = index === 0 ? 5 : 0
    if (token === word) best = Math.max(best, 90 + lead)
    else if (word.length >= 3 && token.startsWith(word)) best = Math.max(best, 60 + word.length + lead)
    else if (token.length >= 4 && word.startsWith(token)) best = Math.max(best, 55 + lead)
    else if (word.length >= 5 && token.length >= 5 && levenshtein(word, token) <= 1) best = Math.max(best, 50 + lead)
  })
  return best
}

/** Returns the best matching subject id for the given text, or null. */
export function matchSubject(
  text: string,
  subjects: readonly MatchableSubject[],
  ignoreWords: ReadonlySet<string> = new Set(),
): string | null {
  const words = tokens(text).filter((w) => !ignoreWords.has(w))
  if (!words.length || !subjects.length) return null
  let bestId: string | null = null
  let bestScore = 0
  for (const subject of subjects) {
    const subjectTokens = tokens(subject.name)
    const shortTokens = subject.short_name ? tokens(subject.short_name) : []
    // Sum over the typed words, so "educación física" prefers the subject matching both words.
    let score = 0
    for (const word of words) score += wordScore(word, subjectTokens, shortTokens)
    if (score > bestScore) {
      bestScore = score
      bestId = subject.id
    }
  }
  return bestScore > 0 ? bestId : null
}
