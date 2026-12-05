/** Only same-site relative paths are allowed as post-login destinations (no open redirects). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || typeof next !== "string") return "/"
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/"
  if (/[\r\n]/.test(next)) return "/"
  try {
    const url = new URL(next, "http://localhost")
    if (url.origin !== "http://localhost") return "/"
    if (url.pathname.startsWith("/login") || url.pathname.startsWith("/auth/")) return "/"
    return `${url.pathname}${url.search}`
  } catch {
    return "/"
  }
}
