import Link from "next/link"

import { BrandMark } from "@/components/brand-mark"
import { Button } from "@/components/ui/button"
import { es } from "@/lib/i18n/es"

export const metadata = { title: es.errors.notFoundTitle }

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="grid max-w-sm justify-items-start gap-5">
        <BrandMark className="size-9" />
        <p className="font-mono text-xs text-muted-foreground">404</p>
        <h1 className="type-display text-[34px]">{es.errors.notFoundTitle}</h1>
        <p className="text-[15px] text-muted-foreground">{es.errors.notFoundBody}</p>
        <Button asChild>
          <Link href="/">{es.errors.backHome}</Link>
        </Button>
      </div>
    </main>
  )
}
