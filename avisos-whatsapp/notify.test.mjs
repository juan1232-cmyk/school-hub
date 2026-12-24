import assert from "node:assert/strict"
import { createServer } from "node:http"
import { test } from "node:test"

import { buildPayload, sendAlert } from "./notify.mjs"

const FOUND = { kind: "examen", title: "Examen: Matemáticas", text: "el jueves", question: "¿cuándo es el examen de mates?" }

test("an answer includes the question it replies to", () => {
  const p = buildPayload("t", FOUND)
  assert.match(p.message, /examen de mates\?\n→ el jueves/)
  assert.equal(p.priority, 4)
})

test("posts to the ntfy server and retries a server error", async () => {
  const bodies = []
  const server = createServer((req, res) => {
    let raw = ""
    req.on("data", (d) => (raw += d)).on("end", () => {
      bodies.push(JSON.parse(raw))
      res.writeHead(bodies.length === 1 ? 500 : 200).end()
    })
  })
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  const ok = await sendAlert({ ntfyServer: `http://127.0.0.1:${server.address().port}`, ntfyTopic: "tema" }, FOUND)
  server.close()
  assert.equal(ok, true)
  assert.equal(bodies.length, 2)
  assert.equal(bodies[1].topic, "tema")
  assert.equal(bodies[1].title, "Examen: Matemáticas")
})
