import { BrandMark } from "@/components/brand-mark"
import { es } from "@/lib/i18n/es"
import { safeNextPath } from "@/lib/safe-next"

import { LoginForm } from "./login-form"

export const metadata = { title: es.login.title }

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const next = safeNextPath(typeof params.next === "string" ? params.next : null)
  const linkError = params.error === "link"

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="w-full max-w-[380px]">
        <div className="mb-10 grid gap-5">
          <BrandMark className="size-9" />
          <div className="grid gap-2">
            <h1 className="type-display text-[34px]">{es.app.name}</h1>
            <p className="text-[15px] text-muted-foreground">{es.login.subtitle}</p>
          </div>
        </div>
        <LoginForm next={next} linkError={linkError} />
      </div>
    </main>
  )
}
