// Server-side client for the Moodle Web Services REST API.
// The token travels in the POST body (never in the URL) so it does not end up in access logs.

import { MoodleError, cleanMoodleMessage } from "@/lib/moodle/errors"
import { toFormBody, type MoodleParams } from "@/lib/moodle/params"
import { moodleUrl } from "@/lib/moodle/url"

export const MOODLE_SERVICE = "moodle_mobile_app"
const DEFAULT_TIMEOUT_MS = 20_000
const USER_AGENT = "MiHubEscolar/1.0"

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export interface MoodleClientOptions {
  fetch?: FetchLike
  timeoutMs?: number
}

export interface MoodleClient {
  readonly baseUrl: string
  call<T>(wsfunction: string, params?: MoodleParams): Promise<T>
}

const TOKEN_FORMAT = /^[a-zA-Z0-9]{32}$/

export function isValidTokenFormat(token: string): boolean {
  return TOKEN_FORMAT.test(token)
}

async function postForm(url: string, body: URLSearchParams, options: MoodleClientOptions): Promise<unknown> {
  const doFetch = options.fetch ?? fetch
  let response: Response
  try {
    response = await doFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
      body: body.toString(),
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    })
  } catch {
    // Never include the request (it contains the token or the password) in the error.
    throw new MoodleError("network", "No se ha podido contactar con el aula virtual", "network")
  }

  // A redirect to another host means we are not talking to the Moodle we expect.
  if (response.url) {
    const expectedHost = new URL(url).host
    const finalHost = new URL(response.url).host
    if (finalHost !== expectedHost) {
      throw new MoodleError("redirected", "El aula virtual ha redirigido a otro sitio", "invalid_response")
    }
  }

  const text = await response.text()
  if (!response.ok) {
    throw new MoodleError(`http_${response.status}`, `HTTP ${response.status}`, response.status >= 500 ? "network" : "invalid_response")
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new MoodleError("invalidresponse", "La respuesta no es JSON", "invalid_response")
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** Calls one Web Service function. Throws MoodleError when Moodle reports an exception. */
export async function callMoodle<T>(
  baseUrl: string,
  token: string,
  wsfunction: string,
  params: MoodleParams = {},
  options: MoodleClientOptions = {},
): Promise<T> {
  const body = toFormBody({ ...params })
  body.set("wstoken", token)
  body.set("wsfunction", wsfunction)
  body.set("moodlewsrestformat", "json")

  const data = await postForm(moodleUrl(baseUrl, "webservice/rest/server.php"), body, options)
  if (isRecord(data) && typeof data.exception === "string") {
    const code = typeof data.errorcode === "string" ? data.errorcode : "unknown"
    const message = typeof data.message === "string" ? cleanMoodleMessage(data.message) : code
    throw new MoodleError(code, message)
  }
  return data as T
}

export function createMoodleClient(baseUrl: string, token: string, options: MoodleClientOptions = {}): MoodleClient {
  return {
    baseUrl,
    call: <T>(wsfunction: string, params?: MoodleParams) => callMoodle<T>(baseUrl, token, wsfunction, params, options),
  }
}

/**
 * Exchanges username + password for a mobile-app token (login/token.php).
 * The password is only sent to Moodle; it is never stored, returned or logged.
 */
export async function requestToken(
  baseUrl: string,
  username: string,
  password: string,
  options: MoodleClientOptions = {},
): Promise<string> {
  const body = new URLSearchParams()
  body.set("username", username)
  body.set("password", password)
  body.set("service", MOODLE_SERVICE)

  const data = await postForm(moodleUrl(baseUrl, "login/token.php"), body, options)
  if (isRecord(data) && typeof data.token === "string" && data.token.length > 0) {
    return data.token
  }
  if (isRecord(data)) {
    const code = typeof data.errorcode === "string" ? data.errorcode : "unknown"
    const message = typeof data.error === "string" ? cleanMoodleMessage(data.error) : code
    throw new MoodleError(code, message)
  }
  throw new MoodleError("invalidresponse", "Respuesta inesperada", "invalid_response")
}
