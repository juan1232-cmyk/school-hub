"use client"

import { ItemRow } from "@/components/items/item-row"
import type { Item } from "@/lib/types"
import { cn } from "@/lib/utils"

/** A list of item rows. Client component so the rows can open the drawer. */
export function ItemList({
  items,
  showDate = true,
  showRelative = true,
  className,
}: {
  items: Item[]
  showDate?: boolean
  showRelative?: boolean
  className?: string
}) {
  return (
    <ul className={cn("-mx-2 grid", className)}>
      {items.map((item) => (
        <ItemRow key={item.id} item={item} showDate={showDate} showRelative={showRelative} />
      ))}
    </ul>
  )
}
