"use client"

import { AlertTriangle, Link2, RefreshCw } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { useHub, useNow } from "@/components/hub-context"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatAgo } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import { cn } from "@/lib/utils"

const AUTO_SYNC_AFTER_MS = 15 * 60 * 1000

type SyncResponse =
  | { status: "ok"; counts: Record<string, number> }
  | { status: "partial"; message: string; counts: Record<string, number> }
  | { status: "skipped"; reason: "not_connected" | "needs_reconnect" | "in_progress" | "fresh" }
  | { status: "failed"; message: string; needsReconnect?: boolean }
  | { status: "unauthorized"; message: string }

interface SyncApi {
  syncing: boolean
  sync: (force: boolean) => Promise<void>
}

const SyncContext = createContext<SyncApi | null>(null)

export function useSync(): SyncApi {
  const api = useContext(SyncContext)
  if (!api) throw new Error("useSync must be used inside SyncProvider")
  return api
}

function wroteSomething(counts: Record<string, number> | undefined): boolean {
  return Object.values(counts ?? {}).some((n) => n > 0)
}

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { connection } = useHub()
  const [syncing, setSyncing] = useState(false)
  const running = useRef(false)

  const sync = useCallback(
    async (force: boolean) => {
      if (running.current) return
      running.current = true
      setSyncing(true)
      try {
        const response = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ force }),
        })
        const result = (await response.json()) as SyncResponse
        switch (result.status) {
          case "ok":
            if (force) toast.success(es.sync.done)
            if (force || wroteSomething(result.counts)) router.refresh()
            break
          case "partial":
            toast.warning(es.sync.doneWithWarnings, { description: result.message })
            router.refresh()
            break
          case "skipped":
            if (result.reason === "in_progress" && force) toast.info(es.sync.inProgress)
            if (result.reason === "needs_reconnect" && force) toast.error(es.sync.needsReconnect)
            break
          case "failed":
            toast.error(es.sync.failed, { description: result.message })
            router.refresh()
            break
          case "unauthorized":
            router.push("/login")
            break
        }
      } catch {
        if (force) toast.error(es.sync.failed)
      } finally {
        running.current = false
        setSyncing(false)
      }
    },
    [router],
  )

  // Sync once when the app opens, if the last sync is older than 15 minutes.
  const autoStarted = useRef(false)
  useEffect(() => {
    if (autoStarted.current || !connection || connection.needs_reconnect) return
    const last = connection.last_sync_at ? new Date(connection.last_sync_at).getTime() : 0
    if (Date.now() - last < AUTO_SYNC_AFTER_MS) return
    autoStarted.current = true
    void sync(false)
  }, [connection, sync])

  const api = useMemo(() => ({ syncing, sync }), [syncing, sync])
  return <SyncContext.Provider value={api}>{children}</SyncContext.Provider>
}

/** "Sincronizado hace 5 min" + button. `compact` renders only an icon button (mobile header). */
export function SyncStatus({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { connection } = useHub()
  const { syncing, sync } = useSync()
  const now = useNow(30_000)

  if (!connection) {
    return compact ? null : (
      <Link
        href="/ajustes"
        className={cn("flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground", className)}
      >
        <Link2 className="size-3.5" />
        {es.sync.notConnected}
      </Link>
    )
  }

  if (connection.needs_reconnect) {
    return (
      <Link href="/ajustes" className={cn("flex items-center gap-2 text-xs text-destructive", className)}>
        <AlertTriangle className="size-3.5 shrink-0" />
        {compact ? <span className="sr-only">{es.sync.needsReconnect}</span> : es.sync.needsReconnect}
      </Link>
    )
  }

  const label = syncing
    ? es.sync.syncing
    : connection.last_sync_at
      ? es.sync.synced(formatAgo(connection.last_sync_at, now))
      : es.sync.never

  const button = (
    <Button
      variant="ghost"
      size={compact ? "icon" : "icon-xs"}
      onClick={() => void sync(true)}
      disabled={syncing}
      aria-label={es.sync.button}
    >
      <RefreshCw className={cn(syncing && "animate-spin")} />
    </Button>
  )

  if (compact) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <div className={cn("flex items-center justify-between gap-2", className)}>
      <span className="truncate text-xs text-muted-foreground" aria-live="polite">
        {label}
      </span>
      {button}
    </div>
  )
}
