// Validates and normalises the aula virtual base URL the user types, e.g.
//   "aulavirtual33.educa.madrid.org/ies.tucentro.madrid/my/"
//   -> "https://aulavirtual33.educa.madrid.org/ies.tucentro.madrid/"

const ALLOWED_DOMAIN = "educa.madrid.org"

// First path segments that belong to Moodle itself, not to the centre's base path.
const MOODLE_SEGMENTS = new Set([
  "admin",
  "auth",
  "blocks",
  "calendar",
  "course",
  "grade",
  "index.php",
  "lib",
  "local",
  "login",
  "message",
  "mod",
  "my",
  "pluginfile.php",
  "theme",
  "user",
  "webservice",
])

export function isAllowedMoodleHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "")
  return host === ALLOWED_DOMAIN || host.endsWith(`.${ALLOWED_DOMAIN}`)
}

export type NormalizedUrl = { ok: true; url: string } | { ok: false }

export function normalizeBaseUrl(input: string): NormalizedUrl {
  let raw = input.trim()
  if (!raw) return { ok: false }
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`

  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return { ok: false }
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { ok: false }
  if (parsed.username || parsed.password) return { ok: false }
  if (parsed.port && parsed.port !== "443" && parsed.port !== "80") return { ok: false }
  if (!isAllowedMoodleHost(parsed.hostname)) return { ok: false }

  const kept: string[] = []
  for (const segment of parsed.pathname.split("/")) {
    if (!segment) continue
    if (MOODLE_SEGMENTS.has(segment.toLowerCase()) || segment.toLowerCase().endsWith(".php")) break
    if (segment === "." || segment === "..") return { ok: false }
    kept.push(segment)
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "")
  const path = kept.length ? `/${kept.join("/")}/` : "/"
  return { ok: true, url: `https://${host}${path}` }
}

/** Joins a normalised base URL ("https://host/centro/") with a Moodle path ("login/token.php"). */
export function moodleUrl(baseUrl: string, path: string): string {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
  return `${base}${path.replace(/^\/+/, "")}`
}
