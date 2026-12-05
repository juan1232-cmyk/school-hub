import { randomBytes } from "node:crypto"

import { describe, expect, it } from "vitest"

import { decryptSecret, encryptSecret, getEncryptionKey } from "@/lib/crypto"

const key = randomBytes(32)

describe("token encryption (AES-256-GCM)", () => {
  it("round-trips", () => {
    const token = "0123456789abcdef0123456789abcdef"
    const encrypted = encryptSecret(token, key)
    expect(encrypted).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/)
    expect(encrypted).not.toContain(token)
    expect(decryptSecret(encrypted, key)).toBe(token)
  })

  it("uses a fresh IV every time", () => {
    expect(encryptSecret("same", key)).not.toBe(encryptSecret("same", key))
  })

  it("detects tampering", () => {
    const encrypted = encryptSecret("secret-token", key)
    const parts = encrypted.split(":")
    const ciphertext = Buffer.from(parts[3], "base64")
    ciphertext[0] ^= 0xff
    parts[3] = ciphertext.toString("base64")
    expect(() => decryptSecret(parts.join(":"), key)).toThrow()
  })

  it("fails with the wrong key", () => {
    const encrypted = encryptSecret("secret-token", key)
    expect(() => decryptSecret(encrypted, randomBytes(32))).toThrow()
  })

  it("rejects unknown formats", () => {
    expect(() => decryptSecret("plain-text", key)).toThrow()
    expect(() => decryptSecret("v2:a:b:c", key)).toThrow()
  })

  it("validates TOKEN_ENCRYPTION_KEY", () => {
    expect(() => getEncryptionKey(undefined)).toThrow()
    expect(() => getEncryptionKey(randomBytes(16).toString("base64"))).toThrow()
    expect(getEncryptionKey(key.toString("base64")).equals(key)).toBe(true)
  })
})
