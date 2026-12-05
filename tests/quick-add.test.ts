import { describe, expect, it } from "vitest"

import { parseWhen } from "@/lib/quick-add/date-parse"
import { cleanTitle, parseQuickAdd } from "@/lib/quick-add/parse"
import { matchSubject } from "@/lib/quick-add/subject-match"

// Friday 4 December 2026, 18:30 in Madrid.
const NOW = new Date("2026-12-04T17:30:00Z")

const SUBJECTS = [
  { id: "mat", name: "Matemáticas Académicas 4º ESO", short_name: null },
  { id: "len", name: "Lengua Castellana y Literatura", short_name: null },
  { id: "geo", name: "Geografía e Historia", short_name: null },
  { id: "fyq", name: "Física y Química", short_name: null },
  { id: "ef", name: "Educación Física", short_name: null },
  { id: "ing", name: "Inglés", short_name: null },
  { id: "bio", name: "Biología y Geología", short_name: "Bio" },
]

describe("parseQuickAdd", () => {
  it.each([
    ["examen mates jueves", { title: "Examen mates", type: "exam", subjectId: "mat", date: "2026-12-10", time: null }],
    ["Examen de mates el jueves", { title: "Examen de mates", type: "exam", subjectId: "mat", date: "2026-12-10", time: null }],
    ["entrega lengua 15/12 23:59", { title: "Entrega lengua", type: "assignment", subjectId: "len", date: "2026-12-15", time: "23:59" }],
    ["estudiar historia mañana a las 18", { title: "Estudiar historia", type: "study_block", subjectId: "geo", date: "2026-12-05", time: "18:00" }],
    ["control fyq pasado mañana", { title: "Control fyq", type: "exam", subjectId: "fyq", date: "2026-12-06", time: null }],
    ["examen tema 4 martes", { title: "Examen tema 4", type: "exam", subjectId: null, date: "2026-12-08", time: null }],
    ["cuestionario inglés 9 de enero", { title: "Cuestionario inglés", type: "quiz", subjectId: "ing", date: "2027-01-09", time: null }],
    ["repaso bio", { title: "Repaso bio", type: "study_block", subjectId: "bio", date: null, time: null }],
    ["excursión al Prado el martes 8 de diciembre", { title: "Excursión al Prado", type: "event", subjectId: null, date: "2026-12-08", time: null }],
  ])("%s", (text, expected) => {
    expect(parseQuickAdd(text, SUBJECTS, NOW)).toMatchObject(expected)
  })

  it("keeps the text as title when there is no date", () => {
    expect(parseQuickAdd("examen tema 5", SUBJECTS, NOW)).toMatchObject({ title: "Examen tema 5", date: null, time: null })
  })

  it("parses a time range", () => {
    expect(parseQuickAdd("evento sábado de 10 a 12", SUBJECTS, NOW)).toMatchObject({
      title: "Evento",
      date: "2026-12-05",
      time: "10:00",
      endTime: "12:00",
    })
  })
})

describe("parseWhen", () => {
  const when = (text: string) => {
    const r = parseWhen(text, NOW)
    return { date: r.date, time: r.time, endTime: r.endTime }
  }

  it.each([
    ["hoy", "2026-12-04", null],
    ["mañana", "2026-12-05", null],
    ["para mañana", "2026-12-05", null],
    ["pasado mañana", "2026-12-06", null],
    ["el lunes", "2026-12-07", null],
    ["el lunes que viene", "2026-12-07", null],
    ["el próximo martes", "2026-12-08", null],
    ["miércoles", "2026-12-09", null],
    ["el día 20", "2026-12-20", null],
    ["el 20", "2026-12-20", null],
    ["el 3", "2027-01-03", null], // the 3rd of this month already passed
    ["15/12", "2026-12-15", null],
    ["15-12", "2026-12-15", null],
    ["15.12", "2026-12-15", null],
    ["3/1", "2027-01-03", null],
    ["8/12/2026", "2026-12-08", null],
    ["2/2/27", "2027-02-02", null],
    ["20 dic", "2026-12-20", null],
    ["15 de diciembre a las 9:30", "2026-12-15", "09:30"],
    ["dentro de 3 días", "2026-12-07", null],
    ["en 2 semanas", "2026-12-18", null],
    ["viernes 11", "2026-12-11", null],
    ["lunes 8:15", "2026-12-07", "08:15"],
    ["mañana 18h", "2026-12-05", "18:00"],
    ["jueves a las 5 de la tarde", "2026-12-10", "17:00"],
    ["jueves por la mañana", "2026-12-10", null],
  ])("%s", (text, date, time) => {
    expect(when(text)).toMatchObject({ date, time })
  })

  it("a bare weekday that is today means next week, unless a later time today is given", () => {
    expect(when("viernes").date).toBe("2026-12-11")
    expect(when("viernes a las 20:00")).toMatchObject({ date: "2026-12-04", time: "20:00" })
    expect(when("viernes a las 10:00")).toMatchObject({ date: "2026-12-11", time: "10:00" })
    expect(when("este viernes").date).toBe("2026-12-04")
    expect(when("el próximo viernes").date).toBe("2026-12-11")
  })

  it("distinguishes 23.59 (time) from 15.12 (date)", () => {
    expect(when("23.59 viernes")).toMatchObject({ date: "2026-12-04", time: "23:59" })
  })

  it("a time without a date is the next time that hour comes", () => {
    expect(when("a las 20:00")).toMatchObject({ date: "2026-12-04", time: "20:00" })
    expect(when("a las 5 de la tarde")).toMatchObject({ date: "2026-12-05", time: "17:00" })
  })

  it("does not read numbers in titles as dates", () => {
    expect(when("tema 4").date).toBeNull()
    expect(when("ejercicios 1 a 10").date).toBeNull()
  })

  it("rejects impossible dates", () => {
    expect(when("31/02").date).toBeNull()
  })

  it("returns spans that cover the date words", () => {
    const text = "examen mates el jueves a las 10"
    const r = parseWhen(text, NOW)
    const removed = r.spans.map(([a, b]) => text.slice(a, b))
    expect(removed).toEqual(["el jueves", "a las 10"])
  })
})

describe("matchSubject", () => {
  it.each([
    ["mates", "mat"],
    ["matematicas", "mat"],
    ["matemática", "mat"],
    ["lengua", "len"],
    ["historia", "geo"],
    ["sociales", "geo"],
    ["fyq", "fyq"],
    ["física", "fyq"],
    ["química", "fyq"],
    ["ef", "ef"],
    ["educación física", "ef"],
    ["english", "ing"],
    ["ingles", "ing"],
    ["bio", "bio"],
  ])("%s -> %s", (text, id) => {
    expect(matchSubject(text, SUBJECTS)).toBe(id)
  })

  it("returns null when nothing matches", () => {
    expect(matchSubject("excursión", SUBJECTS)).toBeNull()
    expect(matchSubject("mates", [])).toBeNull()
  })

  it("ignores words that describe the type", () => {
    expect(matchSubject("examen", [{ id: "x", name: "Exámenes de recuperación", short_name: null }], new Set(["examen"]))).toBeNull()
  })
})

describe("cleanTitle", () => {
  it("removes dangling connectors and capitalises", () => {
    expect(cleanTitle("examen de mates el ")).toBe("Examen de mates")
    expect(cleanTitle("  para el examen  ")).toBe("Examen")
    expect(cleanTitle("el")).toBe("")
  })
})
