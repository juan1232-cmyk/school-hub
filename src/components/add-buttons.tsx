"use client"

import { Plus } from "lucide-react"

import { useItemDrawer } from "@/components/items/item-drawer"
import type { ItemFormValues } from "@/components/items/item-form"
import { Button } from "@/components/ui/button"
import { es } from "@/lib/i18n/es"

export function AddExamButton({ subjectId }: { subjectId?: string }) {
  const { openNew } = useItemDrawer()
  return (
    <Button variant="outline" size="sm" onClick={() => openNew({ type: "exam", subjectId: subjectId ?? null })}>
      <Plus />
      {es.inicio.addExam}
    </Button>
  )
}

export function AddItemButton({
  defaults,
  label = es.common.add,
  variant = "default",
}: {
  defaults?: Partial<ItemFormValues>
  label?: string
  variant?: "default" | "outline" | "secondary"
}) {
  const { openNew } = useItemDrawer()
  return (
    <Button variant={variant} onClick={() => openNew(defaults)}>
      <Plus />
      {label}
    </Button>
  )
}
