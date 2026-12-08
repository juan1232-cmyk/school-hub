"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { answer, parseQuestion, suggestions, type AskSubject } from "@/lib/grade-feed"

/** "Pregúntale": ask about your grades, answered from your own data (no AI, works offline). */
export function AskCard({ subjects }: { subjects: AskSubject[] }) {
  const [text, setText] = useState("")
  const [reply, setReply] = useState<{ question: string; text: string } | null>(null)

  const ask = (label: string, raw = label) => {
    const q = parseQuestion(raw, subjects)
    setReply({
      question: label,
      text: q
        ? answer(q, subjects)
        : "No lo entiendo. Prueba con «¿Cómo voy en Física?», «¿Qué me falta para un 8 en Mates?» o «¿Cuál es mi peor asignatura?».",
    })
  }

  return (
    <section className="grid gap-3 rounded-3xl bg-muted p-4" aria-labelledby="ask-title">
      <h2 id="ask-title" className="font-medium">
        Pregúntale
      </h2>
      <div className="flex flex-wrap gap-2">
        {suggestions(subjects).map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setReply({ question: s.label, text: answer(s.question, subjects) })}
            className="rounded-full bg-background px-3 py-1.5 text-sm transition-colors hover:bg-accent"
          >
            {s.label}
          </button>
        ))}
      </div>
      {reply ? (
        <div className="grid gap-1 rounded-2xl bg-background px-4 py-3" aria-live="polite">
          <span className="text-sm text-muted-foreground">{reply.question}</span>
          <span>{reply.text}</span>
        </div>
      ) : null}
      <form
        className="flex items-center gap-2 rounded-full bg-background p-1 pl-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          ask(text.trim())
          setText("")
        }}
      >
        <label htmlFor="ask-input" className="sr-only">
          Pregunta sobre tus notas
        </label>
        <input
          id="ask-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Pregunta sobre tus notas…"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        <Button type="submit" size="sm" className="rounded-full">
          Enviar
        </Button>
      </form>
    </section>
  )
}
