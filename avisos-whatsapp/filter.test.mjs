import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { classify, createScanner } from "./filter.mjs"

const IMPORTANT = [
  ["El examen de mates es el jueves", "Examen: Matemáticas"],
  ["chicos han puesto examen de historia el 14/1", "Examen: Historia"],
  ["Recordad que mañana hay control de bio", "Examen: Biología"],
  ["deberes de lengua: pag 45 ej 3 y 4", "Deberes: Lengua"],
  ["hay que entregar el trabajo de inglés el viernes", "Deberes: Inglés"],
  ["se aplaza el examen de fyq", "Cambio: Física y Química"],
  ["mañana no hay primera", "Cambio"],
  ["la de francés no viene hoy", "Cambio: Francés"],
  ["cambio de aula, vamos a la 204", "Cambio"],
  ["traed la calculadora mañana", "Hay que llevar"],
  ["el examen entra tema 4 y 5", "Examen"],
  ["el lunes entramos a segunda", "Cambio"],
  ["examen de educación física el martes", "Examen: Educación Física"],
]

const NOISE = [
  "JAJAJAJAJA",
  "bro q dices",
  "vaya examen jajaja",
  "odio los deberes",
  "quien juega al fortnite hoy",
  "mañana partido?",
  "el jueves quedamos",
  "feliz navidad a todos",
  "tio el examen fue una mierda 💀",
  "sticker",
  "hoy he dormido 3 horas",
  "no tienes control tio",
  "te has pasado 3 y 4 pueblos",
]

for (const [text, title] of IMPORTANT) {
  test(`avisa: ${text}`, () => assert.equal(classify(text).alert?.title, title))
}
for (const text of NOISE) {
  test(`ignora: ${text}`, () => assert.equal(classify(text).alert, undefined))
}

test("a question alone is quiet, and its answer arrives with the question", () => {
  const s = createScanner()
  assert.equal(s.scan({ id: "1", text: "alguien sabe cuando es el examen de mates?", at: 0 }), null)
  assert.equal(s.scan({ id: "2", text: "jajaja ni idea", at: 1000 }), null)
  const found = s.scan({ id: "3", text: "el jueves", at: 2000 })
  assert.equal(found.title, "Examen: Matemáticas")
  assert.match(found.question, /cuando es/)
})

test("an old question no longer gives meaning to a date", () => {
  const s = createScanner()
  s.scan({ id: "1", text: "cuando es el examen de mates?", at: 0 })
  assert.equal(s.scan({ id: "2", text: "el jueves", at: 60 * 60 * 1000 }), null)
})

test("the same news twice only alerts once, a new date alerts again", () => {
  const s = createScanner()
  assert.ok(s.scan({ id: "1", text: "examen de mates el jueves", at: 0 }))
  assert.equal(s.scan({ id: "2", text: "oye que el jueves hay examen de mates", at: 5000 }), null)
  assert.ok(s.scan({ id: "3", text: "al final el examen de mates es el viernes", at: 9000 }))
})

test("the listener has no code that writes to WhatsApp", () => {
  const source = readFileSync(new URL("./index.mjs", import.meta.url), "utf8")
  assert.doesNotMatch(source, /sendMessage|relayMessage|readMessages|sendPresenceUpdate|sendReceipt/)
})
