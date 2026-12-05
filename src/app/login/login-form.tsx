"use client"

import { ArrowLeft, Mail } from "lucide-react"
import { useRouter } from "next/navigation"
import { useId, useState, useTransition } from "react"

import { sendMagicLink, verifyEmailCode } from "@/app/actions/auth"
import { describedBy, Field } from "@/components/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { es } from "@/lib/i18n/es"

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const router = useRouter()
  const uid = useId()
  const [step, setStep] = useState<"email" | "code">("email")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(linkError ? es.login.errors.linkInvalid : null)
  const [pending, startTransition] = useTransition()

  function submitEmail(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await sendMagicLink({ email: email.trim(), next })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setStep("code")
    })
  }

  function submitCode(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await verifyEmailCode({ email: email.trim(), code: code.trim(), next })
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.replace(result.data.next)
      router.refresh()
    })
  }

  if (step === "code") {
    return (
      <form onSubmit={submitCode} className="grid gap-5" noValidate>
        <div className="grid gap-2">
          <span className="grid size-10 place-items-center rounded-full bg-secondary">
            <Mail className="size-4" />
          </span>
          <h2 className="type-title text-[22px]">{es.login.sentTitle}</h2>
          <p className="text-sm text-muted-foreground">{es.login.sentBody(email.trim())}</p>
        </div>
        <Field id={`${uid}-code`} label={es.login.code} error={error ?? undefined}>
          <Input
            id={`${uid}-code`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder={es.login.codePlaceholder}
            className="font-mono tracking-[0.3em]"
            {...describedBy(`${uid}-code`, error ?? undefined)}
          />
        </Field>
        <Button type="submit" size="lg" disabled={pending || code.length < 6}>
          {pending ? es.login.verifying : es.login.verify}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start"
          onClick={() => {
            setStep("email")
            setCode("")
            setError(null)
          }}
        >
          <ArrowLeft />
          {es.login.otherEmail}
        </Button>
      </form>
    )
  }

  return (
    <form onSubmit={submitEmail} className="grid gap-5" noValidate>
      <Field id={`${uid}-email`} label={es.login.email} error={error ?? undefined}>
        <Input
          id={`${uid}-email`}
          type="email"
          autoComplete="email"
          inputMode="email"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={es.login.emailPlaceholder}
          {...describedBy(`${uid}-email`, error ?? undefined)}
        />
      </Field>
      <Button type="submit" size="lg" disabled={pending || !email.trim()}>
        {pending ? es.login.sending : es.login.send}
      </Button>
    </form>
  )
}
