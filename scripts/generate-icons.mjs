// Renders the app icons from the BrandMark design (src/components/brand-mark.tsx).
// Usage: npm run icons
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import sharp from "sharp"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const INK = "#26251e"
const CREAM = "#f7f7f4"
const ORANGE = "#f54e00"

/** The mark on a 32x32 grid, drawn in ink with cream cells and one orange cell. */
function mark() {
  return `
    <rect x="3" y="5" width="26" height="24" rx="6" fill="${INK}"/>
    <path d="M8 3v5M24 3v5" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="8.5" y="15.5" width="5" height="4" rx="1.2" fill="${CREAM}"/>
    <rect x="15.5" y="15.5" width="5" height="4" rx="1.2" fill="${CREAM}" fill-opacity="0.6"/>
    <rect x="8.5" y="21.5" width="5" height="4" rx="1.2" fill="${CREAM}" fill-opacity="0.6"/>
    <rect x="15.5" y="21.5" width="5" height="4" rx="1.2" fill="${ORANGE}"/>`
}

/** Square icon: cream background, mark centred and scaled to `markRatio` of the side. */
function iconSvg(size, markRatio, rounded) {
  const markSize = size * markRatio
  const offset = (size - markSize) / 2
  const scale = markSize / 32
  const radius = rounded ? size * 0.22 : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${radius}" fill="${CREAM}"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})">${mark()}</g>
</svg>`
}

async function png(svg, out) {
  mkdirSync(dirname(out), { recursive: true })
  await sharp(Buffer.from(svg)).png().toFile(out)
  console.log("wrote", out)
}

await png(iconSvg(192, 0.72, false), join(root, "public/icons/icon-192.png"))
await png(iconSvg(512, 0.72, false), join(root, "public/icons/icon-512.png"))
// Maskable: keep the mark inside the 80% safe zone.
await png(iconSvg(512, 0.56, false), join(root, "public/icons/maskable-512.png"))
await png(iconSvg(180, 0.7, false), join(root, "src/app/apple-icon.png"))

// Favicon as SVG, on a rounded cream tile so it stays visible on dark browser tabs.
writeFileSync(join(root, "src/app/icon.svg"), `${iconSvg(32, 0.82, true)}\n`)
console.log("wrote", join(root, "src/app/icon.svg"))
