import { describe, expect, it } from "vitest"

import { isAllowedMoodleHost, moodleUrl, normalizeBaseUrl } from "@/lib/moodle/url"

describe("normalizeBaseUrl", () => {
  it.each([
    ["https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/", "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"],
    ["https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid", "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"],
    ["aulavirtual33.educa.madrid.org/ies.ejemplo.madrid", "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"],
    ["http://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/", "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"],
    ["  https://AulaVirtual3.EDUCA.madrid.org/cp.colegio.madrid/my/  ", "https://aulavirtual3.educa.madrid.org/cp.colegio.madrid/"],
    ["https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/course/view.php?id=12#section-2", "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"],
    ["https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/login/index.php", "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"],
    ["https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/index.php", "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"],
    ["https://aulavirtual.educa.madrid.org/", "https://aulavirtual.educa.madrid.org/"],
  ])("%s", (input, expected) => {
    expect(normalizeBaseUrl(input)).toEqual({ ok: true, url: expected })
  })

  it.each([
    "",
    "   ",
    "https://moodle.example.com/",
    "https://educa.madrid.org.evil.com/",
    "https://evileduca.madrid.org/",
    "https://user:pass@aulavirtual33.educa.madrid.org/",
    "https://aulavirtual33.educa.madrid.org:8443/",
    "ftp://aulavirtual33.educa.madrid.org/",
    "javascript:alert(1)",
    "not a url at all",
  ])("rejects %j", (input) => {
    expect(normalizeBaseUrl(input)).toEqual({ ok: false })
  })

  it("only accepts educa.madrid.org hosts", () => {
    expect(isAllowedMoodleHost("educa.madrid.org")).toBe(true)
    expect(isAllowedMoodleHost("aulavirtual33.educa.madrid.org")).toBe(true)
    expect(isAllowedMoodleHost("aulavirtual33.educa.madrid.org.")).toBe(true)
    expect(isAllowedMoodleHost("xeduca.madrid.org")).toBe(false)
    expect(isAllowedMoodleHost("educa.madrid.org.example.com")).toBe(false)
  })

  it("joins Moodle paths", () => {
    expect(moodleUrl("https://a.educa.madrid.org/x/", "login/token.php")).toBe("https://a.educa.madrid.org/x/login/token.php")
    expect(moodleUrl("https://a.educa.madrid.org/x", "/login/token.php")).toBe("https://a.educa.madrid.org/x/login/token.php")
  })
})
