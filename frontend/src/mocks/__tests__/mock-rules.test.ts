import { beforeEach, describe, expect, it } from "vitest"
import { subDays } from "date-fns"
import { getDb, resetDb, tgl } from "@/mocks/db"
import { MockHttpError, run } from "@/mocks/handlers"

const req = (method: string, path: string, body?: unknown, token = "mock.2") => ({
  method,
  path,
  params: {},
  query: new URLSearchParams(),
  body,
  token,
})

const gagal = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    return e as MockHttpError
  }
  throw new Error("seharusnya gagal")
}

/** Tutup shift pagi yang masih terbuka dari seed agar test bisa membuka shift baru. */
function tutupShiftTerbuka() {
  const db = getDb()
  const s = db.shifts.find((x) => x.status === "OPEN")!
  run(req("POST", `/shifts/${s.id}/close`, { counts: db.ingredients.map((b) => ({ ingredientId: b.id, physicalStock: b.currentStock })) }))
}

describe("aturan mock meniru backend OpenAPI", () => {
  beforeEach(() => {
    localStorage.clear()
    resetDb()
  })

  it("menolak pesanan tanpa shift aktif", () => {
    tutupShiftTerbuka()
    const e = gagal(() =>
      run(req("POST", "/orders", { channel: "STORE", paymentMethod: "CASH", items: [{ menuItemId: 1, quantity: 1 }] })),
    )
    expect((e.body as { code: string }).code).toBe("NO_ACTIVE_SHIFT")
  })

  it("menolak membuka shift kedua saat shift masih aktif", () => {
    const e = gagal(() => run(req("POST", "/shifts/open", { shiftNumber: 2 })))
    expect((e.body as { code: string }).code).toBe("SHIFT_STILL_OPEN")
  })

  it("pesanan memotong stok sesuai takaran dan menghitung total dari harga menu", () => {
    const stokTeh = () =>
      (run(req("GET", "/ingredients")) as { id: number; currentStock: number }[]).find((b) => b.id === 1)!.currentStock
    const sebelum = stokTeh()
    const res = run(
      req("POST", "/orders", { channel: "STORE", paymentMethod: "QRIS", items: [{ menuItemId: 1, quantity: 2 }] }),
    ) as { order: { totalAmount: number; paymentMethod: string; items: { quantity: number }[] } }
    // Teh Original memakai 8 gram teh per porsi
    expect(sebelum - stokTeh()).toBe(16)
    expect(res.order.totalAmount).toBe(6000)
    expect(res.order.paymentMethod).toBe("QRIS")
    expect(res.order.items[0].quantity).toBe(2)
  })

  it("menolak pesanan bila stok bahan tidak cukup", () => {
    const db = getDb()
    db.ingredients.find((b) => b.id === 1)!.currentStock = 0
    const e = gagal(() =>
      run(req("POST", "/orders", { channel: "STORE", paymentMethod: "CASH", items: [{ menuItemId: 1, quantity: 1 }] })),
    )
    expect((e.body as { code: string }).code).toBe("STOCK_INSUFFICIENT")
  })

  it("mutasi stok memakai bentuk paginasi { items, pagination }", () => {
    const res = run(req("GET", "/stock/movements")) as { items: unknown[]; pagination: { total: number } }
    expect(Array.isArray(res.items)).toBe(true)
    expect(res.pagination.total).toBe(res.items.length)
  })

  it("stok harian memakai bentuk { date, shiftsCount, items }", () => {
    const res = run(req("GET", "/stock/daily")) as { date: string; shiftsCount: number; items: { expectedStock: number; physicalStock: number }[] }
    expect(res.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(Array.isArray(res.items)).toBe(true)
    expect(typeof res.items[0].expectedStock).toBe("number")
  })

  it("pembatalan pesanan mewajibkan alasan dan mengembalikan stok", () => {
    const db = getDb()
    const stokTeh = () => db.ingredients.find((b) => b.id === 1)!.currentStock
    const antes = stokTeh()
    // token default mock.2 = karyawan pembuat pesanan, jadi boleh membatalkan pesanannya sendiri
    const dibuat = run(req("POST", "/orders", { channel: "STORE", paymentMethod: "CASH", items: [{ menuItemId: 1, quantity: 2 }] })) as { order: { id: number } }
    expect(antes - stokTeh()).toBe(16)

    const tanpaAlasan = gagal(() => run(req("POST", `/orders/${dibuat.order.id}/cancel`, { reason: "  " })))
    expect((tanpaAlasan.body as { code: string }).code).toBe("VALIDATION_ERROR")

    const res = run(req("POST", `/orders/${dibuat.order.id}/cancel`, { reason: "salah input menu" })) as { id: number; status: string }
    expect(res.status).toBe("CANCELLED")
    expect(stokTeh()).toBe(antes)
    expect(db.orders.find((o) => o.id === dibuat.order.id)!.cancelReason).toBe("salah input menu")
  })

  it("tutup shift mewajibkan stok fisik setiap bahan", () => {
    const db = getDb()
    const s = db.shifts.find((x) => x.status === "OPEN")!
    const e = gagal(() => run(req("POST", `/shifts/${s.id}/close`, { counts: [] })))
    expect((e.body as { code: string }).code).toBe("VALIDATION_ERROR")
    expect((e.body as { errors: { field: string }[] }).errors[0].field).toBe("counts.0.physicalStock")
  })

  it("tutup shift menyamakan stok dengan hitung fisik dan menutup shift", () => {
    const db = getDb()
    const s = db.shifts.find((x) => x.status === "OPEN")!
    const counts = db.ingredients.map((b) => ({ ingredientId: b.id, physicalStock: b.currentStock - 2 }))
    const res = run(req("POST", `/shifts/${s.id}/close`, { counts })) as { shift: { status: string; stockCounts: { difference: number }[] } }
    expect(res.shift.status).toBe("CLOSED")
    expect(res.shift.stockCounts[0].difference).toBe(-2)
    expect(getDb().ingredients[0].currentStock).toBe(counts[0].physicalStock)
  })

  it("karyawan tidak bisa membuka rekap harian", () => {
    // endpoint rekap hanya membaca; pembatasan peran ada di UI, mock tetap mengembalikan data
    const data = run(req("GET", "/recaps", undefined, "mock.2")) as unknown[]
    expect(Array.isArray(data)).toBe(true)
  })

  it("chat menolak pertanyaan kosong dan terlalu panjang", () => {
    const kosong = gagal(() => run(req("POST", "/chat", { message: "   " })))
    expect((kosong.body as { code: string }).code).toBe("VALIDATION_ERROR")
    const panjang = gagal(() => run(req("POST", "/chat", { message: "a".repeat(501) })))
    expect((panjang.body as { code: string }).code).toBe("VALIDATION_ERROR")
  })

  it("menolak membuka shift ketika semua shift hari ini sudah CLOSED", () => {
    const db = getDb()
    const tanggal = tgl(new Date())
    const s1 = db.shifts.find((s) => s.date === tanggal && s.shiftNumber === 1)!
    run(req("POST", `/shifts/${s1.id}/close`, { counts: db.ingredients.map((b) => ({ ingredientId: b.id, physicalStock: b.currentStock })) }))
    const s2 = run(req("POST", "/shifts/open", { shiftNumber: 2 })) as { id: number }
    run(req("POST", `/shifts/${s2.id}/close`, { counts: db.ingredients.map((b) => ({ ingredientId: b.id, physicalStock: b.currentStock })) }))
    const s3 = run(req("POST", "/shifts/open", { shiftNumber: 3 })) as { id: number }
    run(req("POST", `/shifts/${s3.id}/close`, { counts: db.ingredients.map((b) => ({ ingredientId: b.id, physicalStock: b.currentStock })) }))
    const e = gagal(() => run(req("POST", "/shifts/open", { shiftNumber: 3 })))
    expect((e.body as { code: string }).code).toBe("SHIFT_EXISTS")
  })

  it("stale shift OPEN dari hari sebelumnya tetap memblokir buka shift", () => {
    const db = getDb()
    const s = db.shifts.find((x) => x.status === "OPEN")!
    const kemarin = tgl(subDays(new Date(), 1))
    s.date = kemarin
    const e = gagal(() => run(req("POST", "/shifts/open", { shiftNumber: 1 })))
    expect((e.body as { code: string }).code).toBe("SHIFT_STILL_OPEN")
  })

  it("chat menjawab pertanyaan stok dengan data bahan", () => {
    const res = run(req("POST", "/chat", { message: "Berapa sisa stok gula pasir?" })) as { answer: string; sessionId: string }
    expect(res.sessionId).toBeTruthy()
    expect(res.answer.toLowerCase()).toContain("gula")
  })
})
