// Spanish date/time extraction for quick add ("examen mates jueves a las 10").
// Common school phrases are handled by explicit rules (chrono.es misreads several
// of them, e.g. "el día 20" or "a las 5 de la tarde"); chrono.es is the fallback
// for anything else that names a day ("dentro de 3 días", "en 2 semanas").

import * as chrono from "chrono-node"

import { addMadridDays, inMadrid, madridDateKey, madridIsoWeekday } from "@/lib/dates"

export interface ParsedWhen {
  /** Madrid calendar day "yyyy-MM-dd", or null when no date was found. */
  date: string | null
  /** "HH:mm" or null (all-day). */
  time: string | null
  endTime: string | null
  /** [start, end) character ranges of the input that described the date/time. */
  spans: [number, number][]
}

const WEEKDAYS: Record<string, number> = {
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  domingo: 7,
}

const MONTHS: Record<string, number> = {
  enero: 1, ene: 1,
  febrero: 2, feb: 2,
  marzo: 3, mar: 3,
  abril: 4, abr: 4,
  mayo: 5, may: 5,
  junio: 6, jun: 6,
  julio: 7, jul: 7,
  agosto: 8, ago: 8,
  septiembre: 9, setiembre: 9, sept: 9, sep: 9, set: 9,
  octubre: 10, oct: 10,
  noviembre: 11, nov: 11,
  diciembre: 12, dic: 12,
}

const NUMBER_WORDS: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7 }

/** Lowercase, accent-free copy with the same length, so indices map back to the input. */
export function foldForMatching(text: string): string {
  let out = ""
  for (const ch of text) {
    const folded = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    const piece = folded.length === ch.length ? folded : ch.toLowerCase().slice(0, ch.length).padEnd(ch.length, " ")
    out += piece
  }
  return out
}

function pad(n: number): string {
  return String(n).padStart(2, "0")
}

function dateKey(y: number, m: number, d: number): string | null {
  const probe = new Date(Date.UTC(y, m - 1, d))
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

function timeKey(hours: number, minutes: number): string | null {
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return `${pad(hours)}:${pad(minutes)}`
}

function applyMeridiem(hours: number, part: string | undefined): number {
  if (!part) return hours
  if ((part === "tarde" || part === "noche") && hours >= 1 && hours <= 11) return hours + 12
  if (part === "manana" && hours === 12) return 0
  return hours
}

interface Ctx {
  folded: string
  taken: boolean[]
  spans: [number, number][]
  todayKey: string
  todayY: number
  todayM: number
  todayD: number
  todayWeekday: number
  now: Date
}

function free(ctx: Ctx, start: number, end: number): boolean {
  for (let i = start; i < end; i++) if (ctx.taken[i]) return false
  return true
}

function take(ctx: Ctx, start: number, end: number): void {
  for (let i = start; i < end; i++) ctx.taken[i] = true
  ctx.spans.push([start, end])
}

/** Runs a global regex over the folded text and yields matches whose span is still free. */
function* matches(ctx: Ctx, pattern: RegExp): Generator<RegExpExecArray> {
  const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`)
  let m: RegExpExecArray | null
  while ((m = re.exec(ctx.folded)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++
      continue
    }
    if (free(ctx, m.index, m.index + m[0].length)) yield m
  }
}

function addDaysKey(ctx: Ctx, days: number): string {
  return madridDateKey(addMadridDays(ctx.now, days))
}

/** Next date (today included) with this day/month; rolls into next year if it already passed. */
function nextDayMonth(ctx: Ctx, day: number, month: number, year?: number): string | null {
  if (year !== undefined) return dateKey(year, month, day)
  const thisYear = dateKey(ctx.todayY, month, day)
  if (thisYear && thisYear >= ctx.todayKey) return thisYear
  return dateKey(ctx.todayY + 1, month, day)
}

/** Next date (today included) with this day of month. */
function nextDayOfMonth(ctx: Ctx, day: number): string | null {
  if (day < 1 || day > 31) return null
  for (let offset = 0; offset < 13; offset++) {
    const monthIndex = ctx.todayM - 1 + offset
    const y = ctx.todayY + Math.floor(monthIndex / 12)
    const m = (monthIndex % 12) + 1
    const key = dateKey(y, m, day)
    if (key && key >= ctx.todayKey) return key
  }
  return null
}

export function parseWhen(text: string, now: Date): ParsedWhen {
  const folded = foldForMatching(text)
  const today = inMadrid(now)
  const ctx: Ctx = {
    folded,
    taken: new Array<boolean>(folded.length).fill(false),
    spans: [],
    todayKey: madridDateKey(now),
    todayY: today.getFullYear(),
    todayM: today.getMonth() + 1,
    todayD: today.getDate(),
    todayWeekday: madridIsoWeekday(now),
    now,
  }

  let time: string | null = null
  let endTime: string | null = null
  let date: string | null = null
  let weekdayOnly: { weekday: number; mode: "bare" | "this" | "next" } | null = null

  // ---- Time ranges: "de 10 a 12", "desde las 17:00 hasta las 18:30", "17:00-18:30"
  for (const m of matches(
    ctx,
    /\b(?:de|desde)\s+(?:las?\s+)?(\d{1,2})(?:[:.h](\d{2}))?(?:\s*h\b)?\s+(?:a|hasta)\s+(?:las?\s+)?(\d{1,2})(?:[:.h](\d{2}))?(?:\s*h\b)?(?:\s+de\s+la\s+(manana|tarde|noche))?\b/,
  )) {
    const start = timeKey(applyMeridiem(Number(m[1]), m[5]), Number(m[2] ?? 0))
    const end = timeKey(applyMeridiem(Number(m[3]), m[5]), Number(m[4] ?? 0))
    if (start && end && end > start) {
      time = start
      endTime = end
      take(ctx, m.index, m.index + m[0].length)
      break
    }
  }
  if (!time) {
    for (const m of matches(ctx, /\b(\d{1,2})[:.](\d{2})\s*-\s*(\d{1,2})[:.](\d{2})\b/)) {
      const start = timeKey(Number(m[1]), Number(m[2]))
      const end = timeKey(Number(m[3]), Number(m[4]))
      if (start && end && end > start) {
        time = start
        endTime = end
        take(ctx, m.index, m.index + m[0].length)
        break
      }
    }
  }

  // ---- Single times: "a las 17", "a la 1", "a las 5 de la tarde", "17:30", "23.59", "18h"
  if (!time) {
    for (const m of matches(ctx, /\ba\s+las?\s+(\d{1,2})(?:[:.h](\d{2}))?(?:\s*h\b)?(?:\s+(?:de\s+la|por\s+la)\s+(manana|tarde|noche))?\b/)) {
      const t = timeKey(applyMeridiem(Number(m[1]), m[3]), Number(m[2] ?? 0))
      if (t) {
        time = t
        take(ctx, m.index, m.index + m[0].length)
        break
      }
    }
  }
  if (!time) {
    for (const m of matches(ctx, /\b(\d{1,2})([:.])(\d{2})(?:\s*h\b)?(?:\s+de\s+la\s+(manana|tarde|noche))?(?![\d/.-])/)) {
      const hours = Number(m[1])
      const minutes = Number(m[3])
      // "15.12" is a date (15 December); "23.59" or "10.30" is a time.
      if (m[2] === "." && minutes <= 12 && hours <= 31) continue
      const t = timeKey(applyMeridiem(hours, m[4]), minutes)
      if (t) {
        time = t
        take(ctx, m.index, m.index + m[0].length)
        break
      }
    }
  }
  if (!time) {
    for (const m of matches(ctx, /\b(\d{1,2})\s*h\b/)) {
      const t = timeKey(Number(m[1]), 0)
      if (t) {
        time = t
        take(ctx, m.index, m.index + m[0].length)
        break
      }
    }
  }

  // ---- Relative days
  for (const m of matches(ctx, /\bpasado\s+manana\b/)) {
    date = addDaysKey(ctx, 2)
    take(ctx, m.index, m.index + m[0].length)
    break
  }
  if (!date) {
    for (const m of matches(ctx, /\b(?:para\s+)?manana\b/)) {
      const before = folded.slice(Math.max(0, m.index - 7), m.index)
      if (/(?:por|de)\s+la\s+$/.test(before)) continue // "por la mañana" = in the morning
      date = addDaysKey(ctx, 1)
      take(ctx, m.index, m.index + m[0].length)
      break
    }
  }
  if (!date) {
    for (const m of matches(ctx, /\b(?:para\s+)?hoy\b/)) {
      date = ctx.todayKey
      take(ctx, m.index, m.index + m[0].length)
      break
    }
  }
  if (!date) {
    for (const m of matches(ctx, /\b(?:en|dentro\s+de)\s+(\d{1,2}|un|una|dos|tres|cuatro|cinco|seis|siete)\s+(dias?|semanas?)\b/)) {
      const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]]
      date = addDaysKey(ctx, m[2].startsWith("semana") ? n * 7 : n)
      take(ctx, m.index, m.index + m[0].length)
      break
    }
  }

  // ---- Explicit dates: "15/12", "15-12-2026", "15.12", "15 de diciembre", "15 dic"
  if (!date) {
    for (const m of matches(ctx, /\b(?:el\s+)?(?:dia\s+)?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?![\d:])/)) {
      const day = Number(m[1])
      const month = Number(m[2])
      let year: number | undefined
      if (m[3]) year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
      const key = month >= 1 && month <= 12 ? nextDayMonth(ctx, day, month, year) : null
      if (key) {
        date = key
        take(ctx, m.index, m.index + m[0].length)
        break
      }
    }
  }
  if (!date) {
    for (const m of matches(
      ctx,
      /\b(?:el\s+)?(?:dia\s+)?(\d{1,2})\s+(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sept|sep|set|oct|nov|dic)\.?(?:\s+(?:de\s+)?(\d{4}))?\b/,
    )) {
      const key = nextDayMonth(ctx, Number(m[1]), MONTHS[m[2]], m[3] ? Number(m[3]) : undefined)
      if (key) {
        date = key
        take(ctx, m.index, m.index + m[0].length)
        break
      }
    }
  }

  // ---- Weekdays: "el jueves", "este viernes", "el próximo martes", "el lunes que viene", "viernes 11"
  if (!date) {
    for (const m of matches(
      ctx,
      /\b(?:(el|este|esta)\s+)?(?:(proximo|siguiente)\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\s+(?:(que\s+viene|proximo|siguiente)|(\d{1,2})(?![\d:.h])))?\b/,
    )) {
      const weekday = WEEKDAYS[m[3]]
      if (m[5]) {
        // "viernes 11": the number is the day of the month.
        const key = nextDayOfMonth(ctx, Number(m[5]))
        if (key) {
          date = key
          take(ctx, m.index, m.index + m[0].length)
          break
        }
        continue
      }
      const mode = m[2] || m[4] ? "next" : m[1] === "este" || m[1] === "esta" ? "this" : "bare"
      weekdayOnly = { weekday, mode }
      take(ctx, m.index, m.index + m[0].length)
      break
    }
  }

  // ---- Day of month only: "el día 20", "el 20"
  if (!date && !weekdayOnly) {
    for (const m of matches(ctx, /\b(?:el\s+dia|dia|el)\s+(\d{1,2})(?![\d:./h-])(?!\s+de\b)/)) {
      const key = nextDayOfMonth(ctx, Number(m[1]))
      if (key) {
        date = key
        take(ctx, m.index, m.index + m[0].length)
        break
      }
    }
  }

  // "por la mañana / tarde / noche" without an hour: just part of the date phrase.
  for (const m of matches(ctx, /\b(?:por|de)\s+la\s+(?:manana|tarde|noche)\b/)) {
    take(ctx, m.index, m.index + m[0].length)
  }

  if (weekdayOnly) {
    let diff = (weekdayOnly.weekday - ctx.todayWeekday + 7) % 7
    if (diff === 0) {
      // Same weekday as today: "este viernes" is today; "el próximo viernes" is next week;
      // a bare "viernes" is today only if a later time today was given.
      if (weekdayOnly.mode === "next") diff = 7
      else if (weekdayOnly.mode === "bare") {
        const clock = `${pad(inMadrid(now).getHours())}:${pad(inMadrid(now).getMinutes())}`
        diff = time && time > clock ? 0 : 7
      }
    }
    date = addDaysKey(ctx, diff)
  }

  // ---- Fallback: chrono.es, only for results that name a day.
  if (!date) {
    const masked = text
      .split("")
      .map((ch, i) => (ctx.taken[i] ? " " : ch))
      .join("")
    const ref = new Date(today.getFullYear(), today.getMonth(), today.getDate(), today.getHours(), today.getMinutes())
    for (const result of chrono.es.parse(masked, ref, { forwardDate: true })) {
      const c = result.start
      if (!c.isCertain("day") && !c.isCertain("weekday")) continue
      const key = dateKey(c.get("year") ?? ctx.todayY, c.get("month") ?? ctx.todayM, c.get("day") ?? ctx.todayD)
      if (!key) continue
      date = key
      take(ctx, result.index, result.index + result.text.length)
      break
    }
  }

  const nowTime = `${pad(inMadrid(now).getHours())}:${pad(inMadrid(now).getMinutes())}`

  // Only a time ("a las 17:00"): the next time that hour comes round.
  if (!date && time) date = time > nowTime ? ctx.todayKey : addDaysKey(ctx, 1)

  // A weekday next to an explicit date ("el martes 8 de diciembre") is decoration.
  if (date) {
    for (const m of matches(ctx, /\b(?:el\s+)?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/)) {
      take(ctx, m.index, m.index + m[0].length)
    }
  }

  ctx.spans.sort((a, b) => a[0] - b[0])
  return { date, time, endTime, spans: ctx.spans }
}
