// Moodle's REST server expects PHP-style form parameters:
//   { courseids: [3, 7] }                  -> courseids[0]=3&courseids[1]=7
//   { options: { userevents: true } }      -> options[userevents]=1
//   { criteria: [{ key: "id", value: 5 }] } -> criteria[0][key]=id&criteria[0][value]=5

export type MoodleParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly MoodleParamValue[]
  | { readonly [key: string]: MoodleParamValue }

export type MoodleParams = { readonly [key: string]: MoodleParamValue }

function scalarToString(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "1" : "0"
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`Valor numérico no válido para Moodle: ${value}`)
    // Avoid exponent notation (1e21) for large integers.
    return Number.isInteger(value) ? BigInt(value).toString() : String(value)
  }
  return value
}

function walk(value: MoodleParamValue, key: string, out: [string, string][]): void {
  if (value === null || value === undefined) return
  if (Array.isArray(value)) {
    value.forEach((entry: MoodleParamValue, index: number) => walk(entry, `${key}[${index}]`, out))
    return
  }
  if (typeof value === "object") {
    for (const [childKey, childValue] of Object.entries(value as { [key: string]: MoodleParamValue })) {
      walk(childValue, `${key}[${childKey}]`, out)
    }
    return
  }
  out.push([key, scalarToString(value as string | number | boolean)])
}

/** Flattens nested params into ordered [key, value] pairs. */
export function flattenParams(params: MoodleParams): [string, string][] {
  const out: [string, string][] = []
  for (const [key, value] of Object.entries(params)) walk(value, key, out)
  return out
}

/** Builds an application/x-www-form-urlencoded body. */
export function toFormBody(params: MoodleParams): URLSearchParams {
  return new URLSearchParams(flattenParams(params))
}
