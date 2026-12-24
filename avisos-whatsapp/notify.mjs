const TAGS = { examen: "memo", deberes: "books", material: "school_satchel", cambio: "warning" }

/** What the phone receives: the message and, for answers, the question. Never who wrote it. */
export function buildPayload(topic, { kind, title, text, question }) {
  const body = question ? `${question}\n→ ${text}` : text
  return {
    topic,
    title,
    message: body.length > 600 ? `${body.slice(0, 599)}…` : body,
    tags: [TAGS[kind] ?? "bell"],
    priority: kind === "examen" || kind === "cambio" ? 4 : 3,
  }
}

/** Sends one alert to the ntfy app. Returns false instead of throwing. */
export async function sendAlert({ ntfyServer, ntfyTopic }, found) {
  const body = JSON.stringify(buildPayload(ntfyTopic, found))
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(ntfyServer, { method: "POST", body, signal: AbortSignal.timeout(10_000) })
      if (res.ok) return true
      if (res.status < 500 && res.status !== 429) return false
    } catch {
      // Network hiccup: try again below.
    }
    await new Promise((r) => setTimeout(r, 1000 * 3 ** attempt))
  }
  return false
}
