import { AppShell } from "@/components/app-shell"
import { HubProvider } from "@/components/hub-context"
import { requireUser } from "@/lib/auth"
import { getConnectionStatus, getSubjects } from "@/lib/data"

export const dynamic = "force-dynamic"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  const [subjects, connection] = await Promise.all([getSubjects(user.supabase), getConnectionStatus(user.supabase)])

  return (
    <HubProvider subjects={subjects} connection={connection} email={user.email} serverNow={new Date().toISOString()}>
      <AppShell>{children}</AppShell>
    </HubProvider>
  )
}
