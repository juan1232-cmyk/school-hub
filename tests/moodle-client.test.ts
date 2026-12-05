import { describe, expect, it, vi } from "vitest"

import { callMoodle, isValidTokenFormat, requestToken } from "@/lib/moodle/client"
import { MoodleError, moodleErrorMessage } from "@/lib/moodle/errors"
import { flattenParams, toFormBody } from "@/lib/moodle/params"

const BASE = "https://aulavirtual33.educa.madrid.org/ies.ejemplo.madrid/"

describe("flattenParams", () => {
  it("flattens arrays as name[i]", () => {
    expect(flattenParams({ courseids: [3, 7] })).toEqual([
      ["courseids[0]", "3"],
      ["courseids[1]", "7"],
    ])
  })

  it("flattens nested objects and arrays of objects", () => {
    expect(
      flattenParams({
        events: { courseids: [101, 102] },
        options: { userevents: true, siteevents: false, timestart: 1796405400 },
        criteria: [{ key: "id", value: 5 }],
      }),
    ).toEqual([
      ["events[courseids][0]", "101"],
      ["events[courseids][1]", "102"],
      ["options[userevents]", "1"],
      ["options[siteevents]", "0"],
      ["options[timestart]", "1796405400"],
      ["criteria[0][key]", "id"],
      ["criteria[0][value]", "5"],
    ])
  })

  it("skips null and undefined, keeps empty strings", () => {
    expect(flattenParams({ a: null, b: undefined, c: "", d: 0 })).toEqual([
      ["c", ""],
      ["d", "0"],
    ])
  })

  it("an empty array sends nothing", () => {
    expect(flattenParams({ courseids: [] })).toEqual([])
  })

  it("never uses exponent notation for large integers", () => {
    expect(flattenParams({ big: 1e21 })).toEqual([["big", "1000000000000000000000"]])
  })

  it("rejects non-finite numbers", () => {
    expect(() => flattenParams({ x: Number.NaN })).toThrow()
  })

  it("encodes as a form body", () => {
    expect(toFormBody({ courseids: [1], name: "a b&c" }).toString()).toBe("courseids%5B0%5D=1&name=a+b%26c")
  })
})

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" }, ...init })
}

describe("callMoodle", () => {
  it("POSTs to the REST server with the token in the body, never in the URL", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ sitename: "Aula", userid: 7 }))
    const result = await callMoodle(BASE, "abc123", "core_webservice_get_site_info", { courseids: [1, 2] }, { fetch: fetchMock })
    expect(result).toEqual({ sitename: "Aula", userid: 7 })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}webservice/rest/server.php`)
    expect(url).not.toContain("abc123")
    expect(init.method).toBe("POST")
    const body = new URLSearchParams(String(init.body))
    expect(body.get("wstoken")).toBe("abc123")
    expect(body.get("wsfunction")).toBe("core_webservice_get_site_info")
    expect(body.get("moodlewsrestformat")).toBe("json")
    expect(body.get("courseids[0]")).toBe("1")
    expect(body.get("courseids[1]")).toBe("2")
  })

  it("throws a typed error for Moodle exceptions", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ exception: "moodle_exception", errorcode: "invalidtoken", message: "Invalid token - token not found" }),
    )
    const error = await callMoodle(BASE, "t", "x", {}, { fetch: fetchMock }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(MoodleError)
    expect((error as MoodleError).code).toBe("invalidtoken")
    expect((error as MoodleError).kind).toBe("invalid_token")
  })

  it("accepts responses that are arrays or null", async () => {
    expect(await callMoodle(BASE, "t", "x", {}, { fetch: vi.fn(async () => jsonResponse([{ id: 1 }])) })).toEqual([{ id: 1 }])
    expect(await callMoodle(BASE, "t", "x", {}, { fetch: vi.fn(async () => jsonResponse(null)) })).toBeNull()
  })

  it("maps network failures and HTML pages to typed errors", async () => {
    const offline = vi.fn(async () => {
      throw new TypeError("fetch failed")
    })
    await expect(callMoodle(BASE, "t", "x", {}, { fetch: offline })).rejects.toMatchObject({ kind: "network" })

    const html = vi.fn(async () => new Response("<html>Mantenimiento</html>", { status: 200 }))
    await expect(callMoodle(BASE, "t", "x", {}, { fetch: html })).rejects.toMatchObject({ kind: "invalid_response" })

    const down = vi.fn(async () => new Response("oops", { status: 503 }))
    await expect(callMoodle(BASE, "t", "x", {}, { fetch: down })).rejects.toMatchObject({ code: "http_503" })
  })

  it("never puts the token in error messages", async () => {
    const offline = vi.fn(async () => {
      throw new TypeError("fetch failed for wstoken=supersecret")
    })
    const error = (await callMoodle(BASE, "supersecret", "x", {}, { fetch: offline }).catch((e: unknown) => e)) as Error
    expect(error.message).not.toContain("supersecret")
  })
})

describe("requestToken", () => {
  it("exchanges credentials for the mobile app token", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ token: "0123456789abcdef0123456789abcdef", privatetoken: "p" }))
    const token = await requestToken(BASE, "alumno", "secreto", { fetch: fetchMock })
    expect(token).toBe("0123456789abcdef0123456789abcdef")
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}login/token.php`)
    expect(url).not.toContain("secreto")
    const body = new URLSearchParams(String(init.body))
    expect(body.get("service")).toBe("moodle_mobile_app")
    expect(body.get("username")).toBe("alumno")
    expect(body.get("password")).toBe("secreto")
  })

  it("explains wrong credentials and a disabled mobile service in Spanish", async () => {
    const wrong = vi.fn(async () => jsonResponse({ error: "Invalid login, please try again", errorcode: "invalidlogin" }))
    const e1 = await requestToken(BASE, "a", "b", { fetch: wrong }).catch((e: unknown) => e)
    expect(moodleErrorMessage(e1)).toBe("Usuario o contraseña incorrectos.")

    const disabled = vi.fn(async () =>
      jsonResponse({ error: "Web service is not available (it doesn't exist or might be disabled)", errorcode: "servicenotavailable" }),
    )
    const e2 = await requestToken(BASE, "a", "b", { fetch: disabled }).catch((e: unknown) => e)
    expect(moodleErrorMessage(e2)).toContain("Tu aula virtual no permite el acceso por la app de Moodle")

    const wsOff = vi.fn(async () => jsonResponse({ error: "Web services must be enabled", errorcode: "enablewsdescription" }))
    const e3 = await requestToken(BASE, "a", "b", { fetch: wsOff }).catch((e: unknown) => e)
    expect((e3 as MoodleError).kind).toBe("service_disabled")
  })

  it("never includes the password in errors", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("password=hunter2")
    })
    const error = (await requestToken(BASE, "a", "hunter2", { fetch: fetchMock }).catch((e: unknown) => e)) as Error
    expect(error.message).not.toContain("hunter2")
  })

  it("validates the token format", () => {
    expect(isValidTokenFormat("0123456789abcdef0123456789abcdef")).toBe(true)
    expect(isValidTokenFormat("short")).toBe(false)
    expect(isValidTokenFormat("0123456789abcdef0123456789abcde!")).toBe(false)
  })
})
