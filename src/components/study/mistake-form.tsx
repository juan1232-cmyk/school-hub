"use client"

import { Camera, X } from "lucide-react"
import { useId, useRef } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { es } from "@/lib/i18n/es"
import { MISTAKE_REASONS, type MistakeReason } from "@/lib/practice"
import { cn } from "@/lib/utils"

export interface MistakeDraft {
  id: string
  title: string
  reason: MistakeReason | null
  photo: string | null
}

export function emptyDraft(): MistakeDraft {
  return { id: crypto.randomUUID(), title: "", reason: null, photo: null }
}

const MAX_SIDE = 1200
const MAX_CHARS = 390_000

/** Shrinks a phone photo to a small JPEG that is still readable. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  for (const quality of [0.7, 0.6, 0.5, 0.4]) {
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL("image/jpeg", quality)
    if (url.length <= MAX_CHARS) return url
    scale *= 0.75
  }
  throw new Error("photo too large")
}

/** Which problem failed (typed or as a photo) and why. */
export function MistakeFields({ draft, onChange, placeholder }: { draft: MistakeDraft; onChange: (d: MistakeDraft) => void; placeholder?: string }) {
  const uid = useId()
  const file = useRef<HTMLInputElement>(null)

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    event.target.value = ""
    if (!chosen) return
    try {
      onChange({ ...draft, photo: await shrink(chosen) })
    } catch {
      toast.error(es.practice.photoError)
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex gap-2">
        <Input
          id={`${uid}-title`}
          aria-label={es.practice.problem}
          value={draft.title}
          maxLength={300}
          placeholder={placeholder ?? es.practice.problemPlaceholder}
          onChange={(e) => onChange({ ...draft, title: e.target.value })}
          className="h-11 bg-background"
        />
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={pick} aria-label={es.practice.photo} />
        <Button type="button" variant="secondary" size="icon-lg" aria-label={es.practice.photo} onClick={() => file.current?.click()}>
          <Camera />
        </Button>
      </div>
      {draft.photo ? (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={draft.photo} alt={es.practice.photo} className="max-h-40 w-full rounded-2xl object-cover" />
          <Button
            type="button"
            size="icon-sm"
            className="absolute top-2 right-2"
            aria-label={es.practice.removePhoto}
            onClick={() => onChange({ ...draft, photo: null })}
          >
            <X />
          </Button>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={es.practice.why}>
        {MISTAKE_REASONS.map((reason) => (
          <button
            key={reason}
            type="button"
            role="radio"
            aria-checked={draft.reason === reason}
            onClick={() => onChange({ ...draft, reason })}
            className={cn(
              "min-h-11 rounded-2xl px-3 py-2 text-sm",
              draft.reason === reason ? "bg-primary text-primary-foreground" : "bg-background ring-1 ring-border",
            )}
          >
            {es.practice.reasons[reason]}
          </button>
        ))}
      </div>
    </div>
  )
}
