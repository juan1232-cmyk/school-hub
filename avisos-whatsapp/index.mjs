// Listens to ONE WhatsApp group and sends the messages that matter to your phone.
// It only reads: nothing here can write in WhatsApp or mark chats as read.
//
//   npm run setup   first time: link WhatsApp, choose the group, test the phone alert
//   npm start       leave it running

import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { stdin, stdout } from "node:process"
import { createInterface } from "node:readline/promises"

import {
  areJidsSameUser,
  DisconnectReason,
  extractMessageContent,
  fetchLatestBaileysVersion,
  makeWASocket,
  useMultiFileAuthState as loadAuthState,
} from "@whiskeysockets/baileys"
import pino from "pino"
import qrcode from "qrcode-terminal"

import { createScanner } from "./filter.mjs"
import { sendAlert } from "./notify.mjs"

const SETUP = process.argv.includes("--setup")
// Outside the repo on purpose: the login files give full access to the WhatsApp account.
const DATA_DIR = process.env.AVISOS_DIR ?? join(process.env.LOCALAPPDATA ?? join(homedir(), ".local", "share"), "avisos-whatsapp")
const AUTH_DIR = join(DATA_DIR, "sesion")
const CONFIG_FILE = join(DATA_DIR, "config.json")

mkdirSync(DATA_DIR, { recursive: true })
const config = existsSync(CONFIG_FILE) ? JSON.parse(readFileSync(CONFIG_FILE, "utf8")) : {}
function saveConfig() {
  writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), { mode: 0o600 })
}

if (!SETUP && !config.groupId) {
  console.error("Falta la configuración. Ejecuta primero: npm run setup")
  process.exit(1)
}

const scanner = createScanner()
const seen = new Set()
let failures = 0

function textOf(message) {
  const c = extractMessageContent(message)
  return (
    c?.conversation ?? c?.extendedTextMessage?.text ?? c?.imageMessage?.caption ?? c?.videoMessage?.caption ??
    c?.documentMessage?.caption ?? ""
  )
}

function quotedIdOf(message) {
  const c = extractMessageContent(message)
  const part = c?.extendedTextMessage ?? c?.imageMessage ?? c?.videoMessage ?? c?.documentMessage
  return part?.contextInfo?.stanzaId ?? undefined
}

async function onMessage(msg) {
  const { remoteJid, fromMe, id } = msg.key
  if (remoteJid !== config.groupId || fromMe || !msg.message || seen.has(id)) return
  seen.add(id)
  if (seen.size > 2000) seen.delete(seen.values().next().value)

  const text = textOf(msg.message)
  if (!text) return
  const at = Number(msg.messageTimestamp) * 1000 || Date.now()
  const found = scanner.scan({ id, text, at, quotedId: quotedIdOf(msg.message) })
  if (!found) return
  const ok = await sendAlert(config, found)
  // Never log what classmates write, only that something was sent.
  console.log(`${new Date().toLocaleTimeString("es-ES")}  ${ok ? "Aviso enviado" : "No se pudo enviar el aviso"}: ${found.title}`)
}

async function setup(sock) {
  const groups = Object.values(await sock.groupFetchAllParticipating()).sort((a, b) => a.subject.localeCompare(b.subject, "es"))
  if (groups.length === 0) throw new Error("No aparece ningún grupo en esta cuenta.")
  groups.forEach((g, i) => console.log(`${String(i + 1).padStart(3)}. ${g.subject}`))
  const rl = createInterface({ input: stdin, output: stdout })
  let group
  while (!group) group = groups[Number(await rl.question("\nNúmero del grupo de clase: ")) - 1]

  config.groupId = group.id
  config.ntfyServer ??= "https://ntfy.sh"
  // The topic works like a password: whoever knows it can read the alerts.
  config.ntfyTopic ??= `clase-${randomBytes(12).toString("hex")}`
  saveConfig()

  console.log(`\nEn el móvil, instala la app ntfy y suscríbete a este tema:\n\n   ${config.ntfyTopic}\n`)
  await rl.question("Pulsa Enter cuando lo tengas y te mando un aviso de prueba. ")
  rl.close()
  const ok = await sendAlert(config, { kind: "cambio", title: "Prueba", text: "Si lees esto, los avisos funcionan.", question: null })
  console.log(ok ? "Prueba enviada. Para dejarlo escuchando: npm start" : "La prueba no ha salido. Revisa la conexión y repite npm run setup.")
  process.exit(ok ? 0 : 1)
}

async function connect() {
  const { state, saveCreds } = await loadAuthState(AUTH_DIR)
  const { version } = await fetchLatestBaileysVersion()
  const isMe = (jid) => areJidsSameUser(jid, state.creds.me?.id) || areJidsSameUser(jid, state.creds.me?.lid)

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: "silent" }),
    markOnlineOnConnect: false, // otherwise the phone stops showing WhatsApp notifications
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    // Every other chat is dropped before it is even decrypted.
    shouldIgnoreJid: (jid) => jid !== config.groupId && !isMe(jid) && /@(g\.us|s\.whatsapp\.net|lid|newsletter|broadcast)$/.test(jid),
  })

  sock.ev.on("creds.update", saveCreds)
  sock.ev.on("messages.upsert", async ({ messages }) => {
    if (SETUP) return
    // One at a time, so an answer is always judged after its question.
    for (const msg of messages) {
      try {
        await onMessage(msg)
      } catch (error) {
        console.error("No se pudo revisar un mensaje:", error.message)
      }
    }
  })

  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      if (!SETUP) {
        console.error("WhatsApp ya no está vinculado. Ejecuta: npm run setup")
        process.exit(1)
      }
      console.log("\nEn el móvil: WhatsApp > Dispositivos vinculados > Vincular dispositivo\n")
      qrcode.generate(qr, { small: true })
    }
    if (connection === "open") {
      failures = 0
      if (SETUP) {
        try {
          await setup(sock)
        } catch (error) {
          console.error(error.message)
          process.exit(1)
        }
      } else {
        console.log("Escuchando el grupo de clase. Ctrl+C para parar.")
      }
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        rmSync(AUTH_DIR, { recursive: true, force: true })
        console.error("Se ha cerrado la sesión de WhatsApp. Ejecuta: npm run setup")
        process.exit(1)
      }
      // Waits longer after each failure (max 5 min) instead of hammering WhatsApp.
      const wait = code === DisconnectReason.restartRequired ? 0 : Math.min(2000 * 2 ** failures++, 300_000)
      setTimeout(() => connect().catch(retry), wait)
    }
  })
}

function retry(error) {
  console.error("Sin conexión:", error.message)
  setTimeout(() => connect().catch(retry), Math.min(2000 * 2 ** failures++, 300_000))
}

connect().catch(retry)
