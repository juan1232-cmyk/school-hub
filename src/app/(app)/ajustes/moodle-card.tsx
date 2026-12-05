"use client"

import { AlertTriangle, ArrowUpRight, RefreshCw } from "lucide-react"
import { useId, useState, useTransition } from "react"
import { toast } from "sonner"

import { connectMoodle, connectMoodleWithToken, disconnectMoodle } from "@/app/actions/moodle"
import { describedBy, Field } from "@/components/form-field"
import { useNow } from "@/components/hub-context"
import { useSync } from "@/components/sync"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { formatAgo } from "@/lib/dates"
import { es } from "@/lib/i18n/es"
import type { MoodleConnectionStatus } from "@/lib/types"

const s = es.ajustes.moodle

function ConnectForm({ initialUrl }: { initialUrl?: string }) {
  const uid = useId()
  const { sync } = useSync()
  const [mode, setMode] = useState<"password" | "token">("password")
  const [baseUrl, setBaseUrl] = useState(initialUrl ?? "")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [token, setToken] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const f = (name: string) => `${uid}-${name}`

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    setErrors({})
    const currentPassword = password
    // The password never stays in the page after an attempt.
    setPassword("")
    startTransition(async () => {
      const result =
        mode === "password"
          ? await connectMoodle({ baseUrl, username, password: currentPassword })
          : await connectMoodleWithToken({ baseUrl, token })
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        setFormError(result.error)
        return
      }
      setToken("")
      toast.success(s.connectedToast)
      void sync(true)
    })
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field id={f("url")} label={s.baseUrl} error={errors.baseUrl} hint={s.baseUrlHelp}>
        <Input
          id={f("url")}
          type="url"
          inputMode="url"
          autoComplete="url"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder={s.baseUrlPlaceholder}
          {...describedBy(f("url"), errors.baseUrl, true)}
        />
      </Field>

      {mode === "password" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={f("user")} label={s.username} error={errors.username}>
            <Input
              id={f("user")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              {...describedBy(f("user"), errors.username)}
            />
          </Field>
          <Field id={f("pass")} label={s.password} error={errors.password}>
            <Input
              id={f("pass")}
              type="password"
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              {...describedBy(f("pass"), errors.password)}
            />
          </Field>
          <p className="text-[12.5px] text-muted-foreground sm:col-span-2">{s.passwordNote}</p>
        </div>
      ) : (
        <Field id={f("token")} label={s.token} error={errors.token} hint={s.useTokenHelp}>
          <Input
            id={f("token")}
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            {...describedBy(f("token"), errors.token, true)}
          />
        </Field>
      )}

      {formError ? (
        <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>{formError}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={() => {
            setMode((m) => (m === "password" ? "token" : "password"))
            setErrors({})
            setFormError(null)
          }}
        >
          {mode === "password" ? s.useToken : s.usePassword}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? s.connecting : s.connect}
        </Button>
      </div>
    </form>
  )
}

export function MoodleCard({ connection }: { connection: MoodleConnectionStatus | null }) {
  const uid = useId()
  const now = useNow(30_000)
  const { syncing, sync } = useSync()
  const [confirming, setConfirming] = useState(false)
  const [deleteData, setDeleteData] = useState(false)
  const [showReconnect, setShowReconnect] = useState(false)
  const [pending, startTransition] = useTransition()

  if (!connection) return <ConnectForm />

  function disconnect() {
    startTransition(async () => {
      const result = await disconnectMoodle({ deleteData })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(s.disconnected)
      setConfirming(false)
      setDeleteData(false)
    })
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <p className="text-[15px]">{s.connected(connection.site_name ?? connection.base_url)}</p>
        <a
          href={connection.base_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-mono text-xs break-all text-muted-foreground hover:text-foreground"
        >
          {connection.base_url}
          <ArrowUpRight className="size-3 shrink-0" />
        </a>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{s.lastSync}</dt>
        <dd>{connection.last_sync_at ? formatAgo(connection.last_sync_at, now) : es.sync.never}</dd>
      </dl>

      {connection.needs_reconnect ? (
        <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>{connection.last_error ?? s.errors.invalidToken}</p>
        </div>
      ) : connection.last_error ? (
        <div className="rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          <span className="type-label mb-1 block">{s.lastError}</span>
          {connection.last_error}
        </div>
      ) : null}

      {connection.needs_reconnect || showReconnect ? (
        <div className="rounded-xl border border-hairline p-4">
          <ConnectForm initialUrl={connection.base_url} />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {!connection.needs_reconnect ? (
          <Button onClick={() => void sync(true)} disabled={syncing}>
            <RefreshCw className={syncing ? "animate-spin" : undefined} />
            {syncing ? es.sync.syncing : s.syncNow}
          </Button>
        ) : null}
        {!connection.needs_reconnect && !showReconnect ? (
          <Button variant="outline" onClick={() => setShowReconnect(true)}>
            {s.reconnect}
          </Button>
        ) : null}
        <Button variant="destructive" onClick={() => setConfirming(true)}>
          {s.disconnect}
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{s.disconnectTitle}</AlertDialogTitle>
            <AlertDialogDescription>{s.disconnectBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <label htmlFor={`${uid}-del`} className="flex items-start gap-3 text-sm">
            <Checkbox id={`${uid}-del`} checked={deleteData} onCheckedChange={(v) => setDeleteData(v === true)} className="mt-0.5" />
            {s.disconnectAlsoData}
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{es.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                disconnect()
              }}
              disabled={pending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {s.disconnect}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
