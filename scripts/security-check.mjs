// Security check: two throwaway users; each must only ever see and change its own rows,
// and the encrypted Moodle token must never be readable with a user session.
// Usage: node --env-file=.env.local scripts/security-check.mjs
import { randomBytes } from "node:crypto"

import { createClient } from "@supabase/supabase-js"

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const service = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !anon || !service) throw new Error("Faltan variables en .env.local")

const admin = createClient(url, service, { auth: { persistSession: false } })
const results = []
const check = (name, pass) => {
  results.push({ name, pass })
  console.log(`${pass ? "OK  " : "FAIL"} ${name}`)
}

async function makeUser(tag) {
  const email = `security-check-${tag}-${randomBytes(4).toString("hex")}@example.test`
  const password = randomBytes(18).toString("base64url")
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  const client = createClient(url, anon, { auth: { persistSession: false } })
  const { error: signInError } = await client.auth.signInWithPassword({ email, password })
  if (signInError) throw signInError
  return { id: data.user.id, client }
}

const a = await makeUser("a")
const b = await makeUser("b")
try {
  const { data: subjectA, error: e1 } = await a.client.from("subjects").insert({ user_id: a.id, name: "Mates A" }).select("id").single()
  check("A can create a subject", !e1 && Boolean(subjectA))
  const { data: itemA, error: e2 } = await a.client
    .from("items")
    .insert({ user_id: a.id, title: "Examen A", type: "exam", subject_id: subjectA.id })
    .select("id")
    .single()
  check("A can create an item", !e2 && Boolean(itemA))
  await a.client.from("grades").insert({ user_id: a.id, subject_id: subjectA.id, title: "Nota A", score: 8 })
  await admin.from("moodle_connection").insert({ user_id: a.id, base_url: "https://x.educa.madrid.org/", token_encrypted: "v1:secret" })

  const { data: bSubjects } = await b.client.from("subjects").select("id")
  const { data: bItems } = await b.client.from("items").select("id")
  const { data: bGrades } = await b.client.from("grades").select("id")
  const { data: bConn } = await b.client.from("moodle_connection").select("user_id")
  check("B sees none of A's subjects", (bSubjects ?? []).length === 0)
  check("B sees none of A's items", (bItems ?? []).length === 0)
  check("B sees none of A's grades", (bGrades ?? []).length === 0)
  check("B sees no Moodle connection of A", (bConn ?? []).length === 0)

  const { data: upd } = await b.client.from("items").update({ title: "hacked" }).eq("id", itemA.id).select("id")
  check("B cannot update A's item", (upd ?? []).length === 0)
  const { data: del } = await b.client.from("items").delete().eq("id", itemA.id).select("id")
  check("B cannot delete A's item", (del ?? []).length === 0)
  const { error: spoof } = await b.client.from("items").insert({ user_id: a.id, title: "spoof", type: "event" })
  check("B cannot insert rows as A", Boolean(spoof))
  const { error: crossFk } = await b.client.from("items").insert({ user_id: b.id, title: "x", type: "event", subject_id: subjectA.id })
  check("B cannot attach an item to A's subject", Boolean(crossFk))

  const { error: tokenRead } = await a.client.from("moodle_connection").select("token_encrypted")
  check("A cannot read its own encrypted token from the browser", Boolean(tokenRead))
  const { data: status, error: statusErr } = await a.client.from("moodle_connection").select("base_url,last_sync_at")
  check("A can read its own connection status", !statusErr && (status ?? []).length === 1)
  const { error: connWrite } = await a.client.from("moodle_connection").update({ base_url: "https://evil.example/" }).eq("user_id", a.id)
  const { data: after } = await admin.from("moodle_connection").select("base_url").eq("user_id", a.id).single()
  check("A cannot change the connection from the browser", Boolean(connWrite) || after?.base_url === "https://x.educa.madrid.org/")

  const anonClient = createClient(url, anon, { auth: { persistSession: false } })
  const { data: anonItems } = await anonClient.from("items").select("id")
  check("Anonymous visitors see nothing", (anonItems ?? []).length === 0)
} finally {
  await admin.auth.admin.deleteUser(a.id)
  await admin.auth.admin.deleteUser(b.id)
}

const failed = results.filter((r) => !r.pass).length
console.log(failed ? `\n${failed} checks FAILED` : `\nAll ${results.length} checks passed`)
process.exit(failed ? 1 : 0)
