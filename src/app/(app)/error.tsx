"use client"

import { RotateCcw } from "lucide-react"
import Link from "next/link"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"
import { es } from "@/lib/i18n/es"

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app error]", error.digest ?? error.message)
  }, [error])

  return (
    <div role="alert" className="grid max-w-md justify-items-start gap-4 py-10">
      <h1 className="type-title text-[26px]">{es.errors.errorTitle}</h1>
      <p className="text-sm text-muted-foreground">{es.errors.errorBody}</p>
      {error.digest ? <p className="font-mono text-xs text-faint">{error.digest}</p> : null}
      <div className="flex gap-2">
        <Button onClick={reset}>
          <RotateCcw />
          {es.common.retry}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/">{es.errors.backHome}</Link>
        </Button>
      </div>
    </div>
  )
}
