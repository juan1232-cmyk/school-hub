import { LogOut } from "lucide-react"

import { signOut } from "@/app/actions/auth"
import { Card, PageHeader } from "@/components/page-header"
import { ThemeSegmented } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { requireUser } from "@/lib/auth"
import { getConnectionStatus, getStudyPrefs, getSubjects } from "@/lib/data"
import { es } from "@/lib/i18n/es"

import { MoodleCard } from "./moodle-card"
import { StudyPrefsForm } from "./study-prefs-form"
import { SubjectColors } from "./subject-colors"

export const metadata = { title: es.ajustes.title }
export const maxDuration = 60

function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Card className="p-5 md:p-6">
      <section aria-labelledby={id} className="grid gap-5">
        <div className="grid gap-1">
          <h2 id={id} className="type-title text-[19px]">
            {title}
          </h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {children}
      </section>
    </Card>
  )
}

export default async function AjustesPage() {
  const user = await requireUser()
  const [connection, prefs, subjects] = await Promise.all([
    getConnectionStatus(user.supabase),
    getStudyPrefs(user.supabase),
    getSubjects(user.supabase),
  ])

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader title={es.ajustes.title} />
      <div className="grid gap-4">
        <SettingsSection id="ajustes-moodle" title={es.ajustes.moodle.title} description={es.ajustes.moodle.description}>
          <MoodleCard connection={connection} />
        </SettingsSection>

        <SettingsSection id="ajustes-estudio" title={es.ajustes.study.title} description={es.ajustes.study.description}>
          <StudyPrefsForm initial={prefs} />
        </SettingsSection>

        <SettingsSection id="ajustes-colores" title={es.ajustes.subjects.title} description={es.ajustes.subjects.description}>
          <SubjectColors subjects={subjects} />
        </SettingsSection>

        <SettingsSection id="ajustes-apariencia" title={es.ajustes.appearance.title}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">{es.ajustes.appearance.theme}</span>
            <ThemeSegmented showLabels />
          </div>
        </SettingsSection>

        <SettingsSection id="ajustes-cuenta" title={es.ajustes.account.title}>
          <div className="grid gap-5">
            <p className="text-sm">
              <span className="text-muted-foreground">{es.ajustes.account.signedInAs} </span>
              <span className="break-all">{user.email}</span>
            </p>
            <div className="grid gap-1 rounded-lg bg-muted px-4 py-3">
              <span className="text-sm">{es.ajustes.account.install}</span>
              <p className="text-[13px] text-muted-foreground">{es.ajustes.account.installHelp}</p>
            </div>
            <form action={signOut}>
              <Button type="submit" variant="outline">
                <LogOut />
                {es.ajustes.account.signOut}
              </Button>
            </form>
          </div>
        </SettingsSection>
      </div>
    </div>
  )
}
