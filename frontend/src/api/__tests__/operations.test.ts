import { createElement, type ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "@/lib/axios"
import { isoTanggal } from "@/lib/format"
import { getDb, resetDb, tgl } from "@/mocks/db"
import { run } from "@/mocks/handlers"
import { useOpeningPreview } from "@/api/operations"

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, children)

const req = (method: string, path: string, body?: unknown) => ({
  method,
  path,
  params: {},
  query: new URLSearchParams(),
  body,
  token: "mock.2",
})

describe("useOpeningPreview", () => {
  beforeEach(() => {
    localStorage.clear()
    resetDb()
  })
  afterEach(() => vi.restoreAllMocks())

  it("menawarkan shift berikutnya setelah shift 3 CLOSED", () => {
    const db = getDb()
    const tanggal = tgl(new Date())
    const s1 = db.shifts.find((s) => s.date === tanggal && s.shiftNumber === 1)!
    const close = (id: number) =>
      run(req("POST", `/shifts/${id}/close`, { counts: db.ingredients.map((b) => ({ ingredientId: b.id, physicalStock: b.currentStock })) }))
    close(s1.id)
    const s2 = run(req("POST", "/shifts/open", { shiftNumber: 2 })) as { id: number }
    close(s2.id)
    const s3 = run(req("POST", "/shifts/open", { shiftNumber: 3 })) as { id: number }
    close(s3.id)

    vi.spyOn(http, "get").mockImplementation(async (url: string) => {
      if (url === "/shifts") {
        return { data: (run(req("GET", "/shifts", undefined)) as { date: string }[]).filter((s) => s.date === tanggal) } as never
      }
      if (url === "/shifts/current") return { data: run(req("GET", "/shifts/current", undefined)) } as never
      if (url === "/ingredients") return { data: run(req("GET", "/ingredients", undefined)) } as never
      throw new Error(`unexpected ${url}`)
    })

    const { result } = renderHook(() => useOpeningPreview(), { wrapper })
    return waitFor(() => expect(result.current.isSuccess).toBe(true)).then(() => {
      expect(result.current.data?.bisaDibuka).toBe(false)
      expect(result.current.data?.namaShiftUsulan).toBeUndefined()
      expect(result.current.data?.tanggal).toBe(isoTanggal(new Date()))
    })
  })

  it("shift stale OPEN dari kemarin tetap memblokir buka shift", async () => {
    const db = getDb()
    const s = db.shifts.find((x) => x.status === "OPEN")!
    s.date = tgl(new Date(Date.now() - 86400000))

    vi.spyOn(http, "get").mockImplementation(async (url: string) => {
      if (url === "/shifts") return { data: [] } as never
      if (url === "/shifts/current") return { data: run(req("GET", "/shifts/current", undefined)) } as never
      if (url === "/ingredients") return { data: run(req("GET", "/ingredients", undefined)) } as never
      throw new Error(`unexpected ${url}`)
    })

    const { result } = renderHook(() => useOpeningPreview(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.shiftTerbuka).not.toBeNull()
    expect(result.current.data?.shiftTerbuka?.tanggal).toBe(s.date)
  })
})
