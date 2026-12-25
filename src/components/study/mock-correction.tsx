"use client"

import { useState } from "react"
import { toast } from "sonner"

import { addMistake, saveMock } from "@/app/actions/practice"
import { emptyDraft, MistakeFields, type MistakeDraft } from "@/components/study/mistake-form"
import { Button } from "@/components/ui/button"
import { formatNumber } from "@/lib/grades"
import { es } from "@/lib/i18n/es"
import { mockGrade } from "@/lib/practice"
import type { StudySession } from "@/lib/study"
import { cn } from "@/lib/utils"

/** After a mock: tap the problems that went wrong and say why. They come back on their own. */
export function MockCorrection({ session, pending, onSaved }: { session: StudySession; pending: boolean; onSaved: () => Promise<void> }) {
  const [failed, setFailed] = useState<Record<number, MistakeDraft>>({})
  const [saving, setSaving] = useState(false)
  const numbers = Array.from({ length: session.problems }, (_, i) => i + 1)
  const wrong = numbers.filter((n) => failed[n])
  const correct = session.problems - wrong.length
  const ready = wrong.every((n) => failed[n].reason !== null)
  const busy = saving || pending

  function toggle(n: number) {
    setFailed((current) => {
      const next = { ...current }
      if (next[n]) delete next[n]
      else next[n] = emptyDraft()
      return next
    })
  }

  async function save() {
    if (!session.subjectId) return
    setSaving(true)
    try {
      // One by one: each may carry a photo. Ids make a retry safe.
      for (const n of wrong) {
        const draft = failed[n]
        const title = draft.title.trim() || es.practice.fromMock(n, session.title).slice(0, 300)
        const result = await addMistake({ ...draft, subjectId: session.subjectId, title })
        if (!result.ok) throw new Error(result.error)
      }
      const result = await saveMock({
        id: session.id,
        subjectId: session.subjectId,
        examId: session.examId,
        problems: session.problems,
        correct,
      })
      if (!result.ok) throw new Error(result.error)
      await onSaved()
    } catch {
      toast.error(es.common.genericError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid w-full gap-6">
      <div className="grid justify-items-center gap-1">
        <span className="chrome-text text-7xl leading-none font-bold tracking-tight tabular">{formatNumber(mockGrade({ problems: session.problems, correct }))}</span>
        <span className="text-sm text-muted-foreground">{es.practice.correctOf(correct, session.problems)}</span>
      </div>
      <div className="grid gap-3">
        <h2 className="text-center font-medium">{es.practice.whichFailed}</h2>
        <div className="flex flex-wrap justify-center gap-2">
          {numbers.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={Boolean(failed[n])}
              aria-label={es.practice.problemN(n)}
              onClick={() => toggle(n)}
              className={cn("size-12 rounded-full tabular", failed[n] ? "bg-primary text-primary-foreground" : "bg-card")}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      {wrong.map((n) => (
        <div key={n} className="grid gap-3 rounded-3xl bg-card p-4">
          <h3 className="text-sm font-medium">{es.practice.problemN(n)}</h3>
          <MistakeFields draft={failed[n]} onChange={(d) => setFailed((c) => ({ ...c, [n]: d }))} />
        </div>
      ))}
      <Button size="lg" className="h-14 text-base" disabled={!ready || busy} onClick={save}>
        {busy ? es.common.saving : es.common.save}
      </Button>
      {ready ? null : <p className="-mt-3 text-center text-sm text-muted-foreground">{es.practice.pickReason}</p>}
    </div>
  )
}
