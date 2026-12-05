import { describe, expect, it } from "vitest"

import { classifyTitle, normalizeText } from "@/lib/moodle/classify"

describe("classifyTitle", () => {
  it.each([
    ["Examen tema 4", "exam"],
    ["EXAMEN FINAL", "exam"],
    ["Exámenes de recuperación", "exam"],
    ["Prueba escrita: ecuaciones", "exam"],
    ["Control de verbos", "exam"],
    ["Evaluación de la unidad 3", "exam"],
    ["Evaluacion sin tilde", "exam"],
    ["Examen tipo test", "exam"],
  ])("%s -> exam", (title, type) => {
    expect(classifyTitle(title)).toBe(type)
  })

  it.each([
    ["Cuestionario de lectura", "quiz"],
    ["Quiz vocabulary unit 2", "quiz"],
    ["Test de repaso", "quiz"],
  ])("%s -> quiz", (title, type) => {
    expect(classifyTitle(title)).toBe(type)
  })

  it.each([
    ["Tarea: resumen del capítulo", "assignment"],
    ["Entrega del proyecto", "assignment"],
    ["El trabajo vence hoy", "assignment"],
    ["Deberes para el lunes", "assignment"],
  ])("%s -> assignment", (title, type) => {
    expect(classifyTitle(title)).toBe(type)
  })

  it.each([
    ["Excursión al museo", "event"],
    ["Reunión de padres", "event"],
    ["Autoevaluación del trimestre", "event"], // "evaluación" inside another word does not count
    ["Contrôle", "event"],
    ["Controlador lógico", "event"],
    ["", "event"],
  ])("%s -> event", (title, type) => {
    expect(classifyTitle(title)).toBe(type)
  })

  it("normalises accents and case", () => {
    expect(normalizeText("Evaluación ÁÉÍÓÚ Ññ")).toBe("evaluacion aeiou nn")
  })
})
