"use client"

import { BookOpen, CalendarDays, GraduationCap, House, ListChecks, Plus, Settings, Timer } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { BrandWordmark } from "@/components/brand-mark"
import { ItemDrawerProvider } from "@/components/items/item-drawer"
import { QuickAddProvider, useQuickAdd } from "@/components/quick-add"
import { SessionBar } from "@/components/study/session-bar"
import { SyncProvider, SyncStatus } from "@/components/sync"
import { ThemeSegmented } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { es } from "@/lib/i18n/es"
import { cn } from "@/lib/utils"

const NAV = [
  { href: "/", label: es.nav.inicio, icon: House },
  { href: "/estudiar", label: es.study.title, icon: Timer },
  { href: "/calendario", label: es.nav.calendario, icon: CalendarDays },
  { href: "/tareas", label: es.nav.tareas, icon: ListChecks },
  { href: "/asignaturas", label: es.nav.asignaturas, icon: BookOpen },
  { href: "/notas", label: es.nav.notas, icon: GraduationCap },
] as const

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

function currentTitle(pathname: string): string {
  if (isActive(pathname, "/ajustes")) return es.nav.ajustes
  if (isActive(pathname, "/errores")) return es.practice.mistakes
  return NAV.find((n) => isActive(pathname, n.href))?.label ?? es.app.name
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ItemDrawerProvider>
      <QuickAddProvider>
        <SyncProvider>
          <div className="min-h-dvh md:pl-60">
            <Sidebar />
            <MobileHeader />
            <main id="contenido" className="mx-auto w-full max-w-6xl px-4 pt-4 pb-32 md:px-10 md:pt-12 md:pb-16">
              {children}
            </main>
            <BottomTabs />
            <QuickAddFab />
            <SessionBar />
          </div>
        </SyncProvider>
      </QuickAddProvider>
    </ItemDrawerProvider>
  )
}

function Sidebar() {
  const pathname = usePathname()
  const { open } = useQuickAdd()
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar md:flex">
      <div className="flex h-16 items-center px-5">
        <Link href="/" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          <BrandWordmark />
        </Link>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={open}
          className="flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <Plus className="size-4" />
          <span className="flex-1 text-left">{es.quickAdd.open}</span>
          <kbd className="rounded border border-border px-1.5 font-mono text-[10.5px] text-faint">{es.quickAdd.shortcut}</kbd>
        </button>
      </div>

      <nav aria-label={es.nav.main} className="mt-6 grid gap-0.5 px-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                active ? "bg-sidebar-accent text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="mt-auto grid gap-3 border-t border-sidebar-border px-3 py-4">
        <SyncStatus className="px-2" />
        <Link
          href="/ajustes"
          aria-current={isActive(pathname, "/ajustes") ? "page" : undefined}
          className={cn(
            "flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
            isActive(pathname, "/ajustes")
              ? "bg-sidebar-accent text-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
          )}
        >
          <Settings className="size-4" />
          {es.nav.ajustes}
        </Link>
        <ThemeSegmented className="self-start" />
      </div>
    </aside>
  )
}

function MobileHeader() {
  const pathname = usePathname()
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-hairline bg-background/85 backdrop-blur-md md:hidden">
      <div className="flex h-13 items-center justify-between gap-2 px-4">
        <span className="truncate text-[15px] tracking-[-0.01em]">{currentTitle(pathname)}</span>
        <div className="flex items-center gap-1">
          <SyncStatus compact />
          <Button asChild variant="ghost" size="icon" aria-label={es.nav.ajustes}>
            <Link href="/ajustes">
              <Settings />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  )
}

function BottomTabs() {
  const pathname = usePathname()
  return (
    <nav
      aria-label={es.nav.main}
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-background/90 backdrop-blur-md md:hidden"
    >
      <ul className="grid h-16 grid-cols-6">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-[10px] transition-colors",
                  active ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("size-5", active && "stroke-[2.25]")} />
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function QuickAddFab() {
  const { open } = useQuickAdd()
  return (
    <Button
      onClick={open}
      size="icon-lg"
      aria-label={es.quickAdd.open}
      className="fixed right-4 z-30 size-14 shadow-lg shadow-black/20 md:hidden"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 5rem)" }}
    >
      <Plus className="size-6" />
    </Button>
  )
}
