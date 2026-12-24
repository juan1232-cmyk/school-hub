"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { reviewMistake } from "@/app/actions/practice"
import { Button } from "@/components/ui/button"
import { es } from "@/lib/i18n/es"
import type { Mistake } from "@/lib/practice"

export type ReviewItem = Mistake & { photo: string | null }

/** Failed problems, one at a time, to be solved again from scratch. */
export function MistakeReview({ items, onFinished }: { items: ReviewItem[]; onFinished: () => void }) {
  // Saving refreshes the page data and drops the answered one, so keep the list this round started with.
  const [round] = useState(items)
  const [index, setIndex] = useState(0)
  const [pending, startTransition] = useTransition()
  const current = round[index]

  if (!current) return <p className="text-center text-muted-foreground">{es.practice.reviewDone}</p>

  function answer(solved: boolean) {
    startTransition(async () => {
      try {
        const result = await reviewMistake(current.id, solved)
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        setIndex(index + 1)
        if (index + 1 >= round.length) onFinished()
      } catch {
        toast.error(es.common.genericError)
      }
    })
  }

  return (
    <div className="grid w-full gap-3">
      <div className="grid gap-3 rounded-3xl bg-card p-5">
        <span className="text-sm text-muted-foreground tabular">{es.common.of(index + 1, round.length)}</span>
        <p className="text-lg font-medium break-words">{current.title}</p>
        {current.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.photo} alt={current.title} className="max-h-[45dvh] w-full rounded-2xl bg-background object-contain" />
        ) : null}
        <span className="text-sm text-muted-foreground">{es.practice.lastTime(es.practice.reasons[current.reason])}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" className="h-14 text-base" disabled={pending} onClick={() => answer(false)}>
          {es.practice.failedAgain}
        </Button>
        <Button size="lg" className="h-14 text-base" disabled={pending} onClick={() => answer(true)}>
          {es.practice.solved}
        </Button>
      </div>
    </div>
  )
}
