import type { ItemType } from "@/lib/types"

/** Lowercase and remove accents so "Evaluación" and "evaluacion" match the same rule. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
}

// Order matters: the first rule that matches wins ("examen tipo test" is an exam).
const RULES: { type: Exclude<ItemType, "study_block" | "event">; pattern: RegExp }[] = [
  { type: "exam", pattern: /\b(examen|examenes|prueba|pruebas|control|controles|evaluacion|evaluaciones)\b/ },
  { type: "quiz", pattern: /\b(cuestionario|cuestionarios|quiz|quizz|quizzes|test)\b/ },
  { type: "assignment", pattern: /\b(tarea|tareas|entrega|entregas|entregar|vence|vencimiento|deberes)\b/ },
]

/** Guesses the item type from a title. Anything unrecognised is a generic event. */
export function classifyTitle(title: string): Exclude<ItemType, "study_block"> {
  const text = normalizeText(title)
  for (const rule of RULES) {
    if (rule.pattern.test(text)) return rule.type
  }
  return "event"
}
