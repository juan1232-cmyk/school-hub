"use client"

import { Plus } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { addMistake } from "@/app/actions/practice"
import { emptyDraft, MistakeFields, type MistakeDraft } from "@/components/study/mistake-form"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { es } from "@/lib/i18n/es"

/** Logs one failed problem without leaving the screen (or stopping the timer). */
export function AddMistakeButton({ subjectId, className }: { subjectId: string; className?: string }) {
  const [draft, setDraft] = useState<MistakeDraft | null>(null)
  const [pending, startTransition] = useTransition()
  const ready = draft !== null && draft.reason !== null && (draft.title.trim() !== "" || draft.photo !== null)

  function save() {
    if (!draft) return
    startTransition(async () => {
      try {
        const result = await addMistake({ ...draft, subjectId, title: draft.title.trim() || es.practice.untitled })
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success(es.practice.logged)
        setDraft(null)
      } catch {
        toast.error(es.common.genericError)
      }
    })
  }

  return (
    <>
      <Button variant="outline" size="lg" className={className} onClick={() => setDraft(emptyDraft())}>
        <Plus />
        {es.practice.add}
      </Button>
      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="type-title text-xl">{es.practice.addTitle}</DialogTitle>
            <DialogDescription className="sr-only">{es.practice.addTitle}</DialogDescription>
          </DialogHeader>
          {draft ? <MistakeFields draft={draft} onChange={setDraft} /> : null}
          <Button size="lg" disabled={!ready || pending} onClick={save}>
            {pending ? es.common.saving : es.common.save}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
