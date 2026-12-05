import { es } from "@/lib/i18n/es"

export type MoodleErrorKind =
  | "invalid_login"
  | "invalid_token"
  | "service_disabled"
  | "maintenance"
  | "password_change"
  | "access_denied"
  | "network"
  | "invalid_response"
  | "moodle"

const KIND_BY_CODE: Record<string, MoodleErrorKind> = {
  invalidlogin: "invalid_login",
  invalidtoken: "invalid_token",
  servicenotavailable: "service_disabled",
  enablewsdescription: "service_disabled",
  webservicesnotenabled: "service_disabled",
  mobileservicesnotenabled: "service_disabled",
  sitemaintenance: "maintenance",
  forcepasswordchangenotice: "password_change",
  usernotfullysetup: "password_change",
  sitepolicynotagreed: "password_change",
  restoredaccountresetpassword: "password_change",
  accessexception: "access_denied",
  nopermissions: "access_denied",
  requireloginerror: "access_denied",
  notingroup: "access_denied",
}

export class MoodleError extends Error {
  readonly code: string
  readonly kind: MoodleErrorKind

  constructor(code: string, message: string, kind?: MoodleErrorKind) {
    super(message)
    this.name = "MoodleError"
    this.code = code
    this.kind = kind ?? KIND_BY_CODE[code] ?? "moodle"
  }
}

export function isMoodleError(error: unknown): error is MoodleError {
  return error instanceof MoodleError
}

/** Moodle messages can contain HTML; keep them short and plain for the UI. */
export function cleanMoodleMessage(message: string): string {
  return message
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300)
}

/** Spanish, user-facing explanation for any error thrown while talking to Moodle. */
export function moodleErrorMessage(error: unknown): string {
  const strings = es.ajustes.moodle.errors
  if (!isMoodleError(error)) return strings.network
  switch (error.kind) {
    case "invalid_login":
      return strings.invalidLogin
    case "invalid_token":
      return strings.invalidToken
    case "service_disabled":
      return strings.serviceDisabled
    case "maintenance":
      return strings.maintenance
    case "password_change":
      return strings.passwordChange
    case "access_denied":
      return strings.accessDenied
    case "network":
      return strings.network
    case "invalid_response":
      return strings.invalidResponse
    default:
      return strings.moodle(cleanMoodleMessage(error.message) || error.code)
  }
}
