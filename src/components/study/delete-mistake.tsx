"use client"

import { X } from "lucide-react"
import { useTransition } from "react"
import { toast } from "sonner"

import { deleteMistake } from "@/app/actions/practice"
import { Button } from "@/components/ui/button"
import { es } from "@/lib/i18n/es"

export function DeleteMistakeButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition()
  return (
    <Button
      variant="ghost"
      size="icon"
      disabled={pending}
      aria-label={es.practice.remove(title)}
      onClick={() => {
        if (!window.confirm(es.item.deleteConfirmTitle(title))) return
        startTransition(async () => {
          const result = await deleteMistake(id)
          if (!result.ok) toast.error(result.error)
        })
      }}
    >
      <X />
    </Button>
  )
}
