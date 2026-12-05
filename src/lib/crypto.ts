import "server-only"

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

// AES-256-GCM. Stored format: "v1:<iv base64>:<auth tag base64>:<ciphertext base64>".
// GCM both hides the token and detects any tampering with the stored value.

const VERSION = "v1"
const IV_BYTES = 12
const KEY_BYTES = 32

export class CryptoConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "CryptoConfigError"
  }
}

/** Reads and validates TOKEN_ENCRYPTION_KEY (32 random bytes, base64). */
export function getEncryptionKey(raw: string | undefined = process.env.TOKEN_ENCRYPTION_KEY): Buffer {
  if (!raw) throw new CryptoConfigError("TOKEN_ENCRYPTION_KEY no está configurada")
  const key = Buffer.from(raw.trim(), "base64")
  if (key.length !== KEY_BYTES) {
    throw new CryptoConfigError("TOKEN_ENCRYPTION_KEY debe ser 32 bytes en base64")
  }
  return key
}

export function encryptSecret(plaintext: string, key: Buffer = getEncryptionKey()): string {
  if (key.length !== KEY_BYTES) throw new CryptoConfigError("Clave de cifrado no válida")
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(":")
}

export function decryptSecret(payload: string, key: Buffer = getEncryptionKey()): string {
  if (key.length !== KEY_BYTES) throw new CryptoConfigError("Clave de cifrado no válida")
  const parts = payload.split(":")
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error("Formato cifrado no reconocido")
  const iv = Buffer.from(parts[1], "base64")
  const tag = Buffer.from(parts[2], "base64")
  const ciphertext = Buffer.from(parts[3], "base64")
  if (iv.length !== IV_BYTES || tag.length !== 16) throw new Error("Formato cifrado no reconocido")
  const decipher = createDecipheriv("aes-256-gcm", key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")
}
