// Subject palette. Soft, warm pastels in the spirit of Cursor's timeline colours,
// chosen so ink text stays readable on a tinted background in light and dark themes.
export const SUBJECT_PALETTE = [
  "#9fbbe0", // azul
  "#dfa88f", // melocotón
  "#9fc9a2", // menta
  "#c0a8dd", // lavanda
  "#d9b45a", // oro
  "#e39ab4", // rosa
  "#7fc4c0", // turquesa
  "#e6a865", // albaricoque
  "#a7b88b", // salvia
  "#b7a6f2", // vincapervinca
  "#d98b7a", // terracota
  "#8faed4", // acero
] as const

export function paletteColor(index: number): string {
  const n = SUBJECT_PALETTE.length
  return SUBJECT_PALETTE[((index % n) + n) % n]
}

/** Picks the first palette colour not yet used, falling back to cycling. */
export function nextPaletteColor(usedColors: readonly string[], offset = 0): string {
  const used = new Set(usedColors.map((c) => c.toLowerCase()))
  const free = SUBJECT_PALETTE.filter((c) => !used.has(c))
  if (free.length > offset) return free[offset]
  return paletteColor(usedColors.length + offset)
}

export const DEFAULT_SUBJECT_COLOR = SUBJECT_PALETTE[0]

export function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value)
}
