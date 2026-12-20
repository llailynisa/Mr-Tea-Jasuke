import { describe, expect, it } from "vitest"
import {
  buildOrderPayload,
  mapBahan,
  mapMenu,
  mapMutasi,
  mapPerkiraan,
  mapPesanChat,
  mapPesanan,
  mapRekapHarian,
  mapRekapShift,
  mapShift,
  mapUser,
} from "../mappers"

describe("OpenAPI boundary mappers", () => {
  it("memetakan user ke domain berprefix u-", () => {
    const raw = { id: 1, name: "Owner Name", username: "owner", role: "OWNER" }
    expect(mapUser(raw)).toEqual({
      id: "u-1",
      nama: "Owner Name",
      username: "owner",
      peran: "pemilik",
    })
  })

  it("memetakan bahan beserta status dan toleransi", () => {
    const raw = {
      id: 2,
      name: "Gula",
      unit: "kg",
      currentStock: 10,
      minStock: 2,
      criticalStock: 1,
      isLow: false,
      status: "AMAN",
    }
    expect(mapBahan(raw)).toMatchObject({
      id: "b-2",
      nama: "Gula",
      satuan: "kg",
      stokSaatIni: 10,
      stokMinimum: 2,
      toleransiSelisih: 1,
      status: "aman",
      aktif: true,
    })
  })

  it("memetakan menu beserta kategori dan sumber takaran", () => {
    const raw = {
      id: 5,
      name: "Jasuke Manis",
      category: "JASUKE",
      price: 8000,
      isActive: true,
      recipeSource: "ASUMSI_RESEP" as const,
    }
    expect(mapMenu(raw)).toMatchObject({
      id: "m-5",
      nama: "Jasuke Manis",
      kategori: "jasuke",
      harga: { toko: 8000, shopee_food: null },
      sumberTakaran: "asumsi",
      tersedia: true,
    })
  })

  it("menormalkan ejaan lama nama menu untuk tampilan frontend", () => {
    const raw = {
      id: 5,
      name: "Nutrisari Ri Tea (A)",
      category: "MINUMAN_VARIAN",
      price: 6000,
      isActive: true,
    }
    expect(mapMenu(raw).nama).toBe("Nutrisari Tea (A)")
  })

  it("memetakan mutasi stok dengan prefix mv- dan b-", () => {
    const raw = {
      id: 11,
      ingredientId: 2,
      type: "INCOMING",
      quantity: 5,
      createdAt: "2026-11-20T00:00:00.000Z",
    }
    expect(mapMutasi(raw)).toMatchObject({
      id: "mv-11",
      bahanId: "b-2",
      jenis: "masuk",
      jumlah: 5,
    })
  })

  it("memetakan shift dengan prefix s- dan nama shift", () => {
    const raw = {
      id: 7,
      date: "2026-11-22",
      shiftNumber: 1,
      status: "OPEN",
      openedById: 2,
      openedByName: "Kasir",
      openedAt: "2026-11-22T08:00:00.000Z",
    }
    expect(mapShift(raw)).toMatchObject({
      id: "s-7",
      nama: "pagi",
      status: "aktif",
      dibukaOleh: { id: "u-2", nama: "Kasir" },
    })
  })

  it("memetakan rekap harian beserta menu terjual", () => {
    const raw = {
      id: 1,
      date: "2026-11-22",
      totalRevenue: 100000,
      totalOrders: 10,
      revenueByChannel: { STORE: 70000, SHOPEE_FOOD: 30000 },
      revenueByPayment: { CASH: 60000, QRIS: 40000 },
      topMenu: [{ menuItemId: 1, name: "Teh Ori", totalQty: 5, totalRevenue: 15000 }],
      totalStockDifference: -5,
    }
    expect(mapRekapHarian(raw, [])).toMatchObject({
      tanggal: "2026-11-22",
      omzet: 100000,
      jumlahPesanan: 10,
      omzetPerKanal: { toko: 70000, shopee_food: 30000 },
      omzetPerPembayaran: { tunai: 60000, qris: 40000 },
      menuTerjual: [{ menuId: "m-1", namaMenu: "Teh Ori", jumlah: 5, omzet: 15000 }],
    })
  })

  it("memetakan perkiraan beserta saran beli", () => {
    const raw = {
      targetDate: "2026-11-23",
      modelVersion: "v1",
      predictions: [
        {
          ingredientId: 1,
          ingredientName: "Teh",
          unit: "gram",
          predictedQty: 250,
          currentStock: 100,
          minStock: 50,
          recommendedRestock: 150,
        },
      ],
    }
    expect(mapPerkiraan(raw).items[0]).toMatchObject({
      bahanId: "b-1",
      namaBahan: "Teh",
      perkiraanKebutuhan: 250,
      stokSaatIni: 100,
      saranBeli: 150,
    })
  })

  it("memetakan pesan chat dari log inferensi (setiap log punya question + answer)", () => {
    const raw = {
      id: 42,
      type: "CHAT" as const,
      sessionId: "sess-1",
      userId: 1,
      question: "Stok teh berapa?",
      answer: "Sisa stok teh 2000 gram.",
      intent: "CEK_STOK",
      refused: false,
      sources: [{ type: "DATABASE", title: "Database Stok Real-Time" }],
      provider: "GEMINI",
      latencyMs: 900,
      createdAt: "2026-11-22T10:00:00.000Z",
    }
    const pesan = mapPesanChat(raw)
    expect(pesan).toHaveLength(2)
    expect(pesan[0]).toMatchObject({
      id: "42-q",
      sesiId: "sess-1",
      peran: "pengguna",
      isi: "Stok teh berapa?",
      waktu: "2026-11-22T10:00:00.000Z",
    })
    expect(pesan[1]).toMatchObject({
      id: "42-a",
      sesiId: "sess-1",
      peran: "asisten",
      isi: "Sisa stok teh 2000 gram.",
      intent: "CEK_STOK",
      sumber: [{ judul: "Database Stok Real-Time" }],
      model: "gemini",
      ditolak: false,
      latensiMs: 900,
    })
  })

  it("memetakan pesan chat yang hanya punya question (tanpa answer) menjadi satu gelembung", () => {
    const raw = {
      id: 43,
      type: "CHAT" as const,
      sessionId: "sess-1",
      userId: 1,
      question: "Stok teh berapa?",
      answer: null,
      createdAt: "2026-11-22T10:00:00.000Z",
    }
    const pesan = mapPesanChat(raw)
    expect(pesan).toHaveLength(1)
    expect(pesan[0]).toMatchObject({ peran: "pengguna", isi: "Stok teh berapa?" })
  })

  it("memetakan evaluasi model dan dampak fitur dari respons POST /forecast", () => {
    const raw = {
      targetDate: "2026-11-23",
      modelVersion: "v1",
      selectedModel: "Regresi Ridge",
      metrics: { name: "Regresi Ridge", mae: 29.4, rmse: 38.9, features: ["lag", "day_of_week"], type: "MODEL" as const },
      modelComparison: [
        { name: "Moving average 7 hari", mae: 41.8, rmse: 55.2, features: ["lag"], type: "BASELINE" as const },
        { name: "Regresi Ridge", mae: 29.4, rmse: 38.9, features: ["lag", "day_of_week"], type: "MODEL" as const },
      ],
      predictions: [
        {
          ingredientId: 1,
          ingredientName: "Teh",
          unit: "gram",
          predictedQty: 250,
          currentStock: 100,
          minStock: 50,
          recommendedRestock: 150,
        },
      ],
    }
    const perkiraan = mapPerkiraan(raw)
    expect(perkiraan.versiModel).toBe("v1")
    expect(perkiraan.evaluasi?.model).toHaveLength(2)
    expect(perkiraan.evaluasi?.model[1]).toMatchObject({ nama: "Regresi Ridge", mae: 29.4, rmse: 38.9, terbaik: true })
    expect(perkiraan.evaluasi?.model[0]).toMatchObject({ nama: "Moving average 7 hari", terbaik: false })
    expect(perkiraan.evaluasi?.dampakFitur).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fitur: "lag", maeTanpa: 41.8, maeDengan: 29.4, rmseTanpa: 55.2, rmseDengan: 38.9 }),
        expect.objectContaining({ fitur: "hari_dalam_minggu", maeTanpa: 41.8, maeDengan: 29.4, rmseTanpa: 55.2, rmseDengan: 38.9 }),
      ]),
    )
  })

  it("menggabungkan lag_1 dan lag_7 menjadi satu baris dampak fitur", () => {
    const perkiraan = mapPerkiraan({
      targetDate: "2026-11-23",
      modelVersion: "v1",
      selectedModel: "terpilih_per_bahan",
      metrics: { name: "terpilih_per_bahan", mae: 20, rmse: 30, features: ["lag_1", "lag_7", "day_of_week", "channel"], type: "MODEL" as const },
      modelComparison: [
        { name: "baseline_ma7", mae: 40, rmse: 50, features: [], type: "BASELINE" as const },
        { name: "linear_dasar", mae: 35, rmse: 45, features: ["lag_1"], type: "MODEL" as const },
        { name: "ridge_t8", mae: 25, rmse: 35, features: ["lag_1", "lag_7", "day_of_week", "channel"], type: "MODEL" as const },
        { name: "terpilih_per_bahan", mae: 20, rmse: 30, features: ["lag_1", "lag_7", "day_of_week", "channel"], type: "MODEL" as const },
      ],
      predictions: [],
    })
    const dampak = perkiraan.evaluasi?.dampakFitur ?? []
    expect(dampak.filter((item) => item.fitur === "lag")).toHaveLength(1)
    expect(dampak.find((item) => item.fitur === "lag")).toMatchObject({ maeTanpa: 40, maeDengan: 20, rmseTanpa: 50, rmseDengan: 30 })
  })

  it("tidak membuat evaluasi bila modelComparison tidak ada di respons", () => {
    const raw = {
      targetDate: "2026-11-23",
      predictions: [
        {
          ingredientId: 1,
          ingredientName: "Teh",
          unit: "gram",
          predictedQty: 250,
          currentStock: 100,
          minStock: 50,
          recommendedRestock: 150,
        },
      ],
    }
    const perkiraan = mapPerkiraan(raw)
    expect(perkiraan.evaluasi).toBeUndefined()
  })

  it("memetakan pesanan beserta metode pembayaran", () => {
    const raw = {
      id: 10,
      shiftId: 2,
      createdById: 3,
      channel: "STORE",
      paymentMethod: "QRIS",
      status: "COMPLETED" as const,
      totalAmount: 16000,
      createdAt: "2026-11-22T10:00:00.000Z",
      items: [
        { id: 1, menuItemId: 1, menuName: "Teh Ori", quantity: 2, unitPrice: 3000, subtotal: 6000 },
        { id: 2, menuItemId: 2, menuName: "Jasuke Manis", quantity: 1, unitPrice: 10000, subtotal: 10000 },
      ],
    }
    expect(mapPesanan(raw)).toMatchObject({
      id: "o-10",
      nomor: "#10",
      shiftId: "s-2",
      kanal: "toko",
      metodePembayaran: "qris",
      total: 16000,
      items: [
        { menuId: "m-1", namaMenu: "Teh Ori", jumlah: 2, hargaSatuan: 3000, subtotal: 6000 },
        { menuId: "m-2", namaMenu: "Jasuke Manis", jumlah: 1, hargaSatuan: 10000, subtotal: 10000 },
      ],
    })
  })

  it("memetakan stokCounts shift ke RekapShift.stok", () => {
    const raw = {
      id: 5,
      date: "2026-11-22",
      shiftNumber: 1,
      status: "CLOSED",
      openedById: 2,
      openedByName: "Kasir",
      openedAt: "2026-11-22T08:00:00.000Z",
      closedAt: "2026-11-22T16:00:00.000Z",
      totalRevenue: 145000,
      totalOrders: 18,
      stockCounts: [
        {
          id: 1,
          shiftId: 5,
          ingredientId: 3,
          ingredientName: "Cup M",
          unit: "pcs",
          openingStock: 200,
          incomingStock: 50,
          usedStock: 40,
          expectedStock: 210,
          physicalStock: 208,
          difference: -2,
        },
      ],
    }
    const rekap = mapRekapShift(raw)
    expect(rekap.stok).toHaveLength(1)
    expect(rekap.stok[0]).toMatchObject({
      bahanId: "b-3",
      namaBahan: "Cup M",
      satuan: "pcs",
      awal: 200,
      masuk: 50,
      terpakai: 40,
      tercatat: 210,
      fisik: 208,
      selisih: -2,
    })
  })

  it("buildOrderPayload hanya mengirim channel, paymentMethod, items", () => {
    const payload = buildOrderPayload(
      { kanal: "shopee_food", metodePembayaran: "qris", items: [{ menuId: "m-3", jumlah: 2 }] },
      { "m-3": 3 },
    )
    expect(payload).toEqual({
      channel: "SHOPEE_FOOD",
      paymentMethod: "QRIS",
      items: [{ menuItemId: 3, quantity: 2 }],
    })
    expect(payload).not.toHaveProperty("clientRequestId")
    expect(payload).not.toHaveProperty("tingkatGula")
  })
})
