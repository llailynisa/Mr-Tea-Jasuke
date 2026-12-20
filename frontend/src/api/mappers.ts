/**
 * Pemetaan DTO OpenAPI backend <-> tipe domain UI. Semua konversi HTTP terjadi di sini
 * (keputusan migrasi T5.x): API client & mock memakai bentuk OpenAPI (ID integer, enum UPPERCASE,
 * field camelCase backend), UI memakai domain.ts (ID string, enum Indonesia) dan konversi
 * dibatasi di boundary agar komponen tidak berubah.
 */

import type {
  Bahan,
  BarisStokShift,
  DampakFitur,
  Halaman,
  Kanal,
  MetrikModel,
  MutasiStok,
  NamaShift,
  Pesanan,
  Perkiraan,
  Peran,
  PesanChat,
  PratinjauBukaShift,
  RekapHarian,
  RekapShift,
  RiwayatPemakaian,
  RingkasanRekapHarian,
  RisikoStok,
  Shift,
  StatusStok,
  TutupShiftInput,
} from "@/types/domain"

/* ------------------------------------------------------------------ */
/* Enum backend (UPPERCASE) <-> domain (Indonesia lowercase)           */
/* ------------------------------------------------------------------ */

const PERAN_DED: Record<string, Peran> = { OWNER: "pemilik", EMPLOYEE: "karyawan" }

const KANAL_DED: Record<string, Kanal> = { STORE: "toko", SHOPEE_FOOD: "shopee_food" }
const KANAL_API: Record<Kanal, string> = { toko: "STORE", shopee_food: "SHOPEE_FOOD" }

const STOK_DED: Record<string, StatusStok> = { AMAN: "aman", WASPADA: "hampir_habis", KRITIS: "habis" }

const NAMA_API: Record<string, NamaShift> = { "1": "pagi", "2": "siang", "3": "malam" }

const STATUS_SHIFT_DED: Record<string, "aktif" | "ditutup"> = { OPEN: "aktif", CLOSED: "ditutup" }

const PEMBAYARAN_DED: Record<string, "tunai" | "qris"> = { CASH: "tunai", QRIS: "qris" }
const PEMBAYARAN_API: Record<"tunai" | "qris", string> = { tunai: "CASH", qris: "QRIS" }

const JENIS_DED: Record<string, "masuk" | "terpakai" | "penyesuaian"> = { INCOMING: "masuk", SALE: "terpakai", ADJUSTMENT: "penyesuaian" }

const MODEL_DED: Record<string, "gemini" | "lokal" | "template"> = { GEMINI: "gemini", OLLAMA: "lokal" }

/* ------------------------------------------------------------------ */
/* DTO OpenAPI (subset field yang benar-benar dipakai FE)              */
/* ------------------------------------------------------------------ */

export interface UserDto { id: number; name: string; username: string; role: string }
export interface MenuItemDto {
  id: number
  code?: string
  name: string
  category: string
  price: number
  isActive: boolean
  priceSource?: "ASLI" | "ASUMSI"
  recipeSource?: "ASUMSI_RESEP" | "KONFIRMASI_PIC"
}
export interface RecipeItemDto {
  ingredientId: number
  quantity: number
  ingredient?: { id: number; name: string; unit: string; currentStock: number }
}
export interface IngredientDto {
  id: number
  code?: string
  name: string
  unit: string
  currentStock: number
  minStock: number
  criticalStock: number
  isLow: boolean
  status: string
  defaultOpeningStock?: number
}
export interface LowStockItemDto extends Omit<IngredientDto, "isLow"> { id: number; status: string }
export interface StockMovementDto {
  id: number
  ingredientId: number
  ingredientName?: string
  type: string
  quantity: number
  orderId?: number | null
  shiftId?: number | null
  note?: string | null
  createdAt: string
}
export interface DailyStockLogDto {
  date: string
  ingredientId: number
  ingredientName: string
  unit: string
  openingStock: number
  incomingStock: number
  usedStock: number
  closingStockSystem: number
  closingStockPhysical: number | null
  difference: number | null
  status: string
}
export interface OrderItemDto {
  id: number
  menuItemId: number
  menuName?: string | null
  quantity: number
  unitPrice: number
  subtotal: number
}
export interface OrderDto {
  id: number
  shiftId: number
  createdById?: number
  channel: string
  paymentMethod: string
  status?: "COMPLETED" | "CANCELLED"
  totalAmount: number
  cancelledAt?: string | null
  createdAt: string
  items: OrderItemDto[]
}
export interface ShiftStockCountDto {
  id: number
  shiftId: number
  ingredientId: number
  ingredientName?: string
  unit?: string
  openingStock: number
  incomingStock: number
  usedStock: number
  expectedStock: number
  physicalStock?: number
  difference?: number
}
export interface ShiftDto {
  id: number
  date: string
  shiftNumber: number
  status: string
  openedById?: number
  openedByName?: string
  openedAt?: string
  closedAt?: string | null
  totalRevenue?: number
  totalOrders?: number
  stockCounts?: ShiftStockCountDto[]
}
export interface DailyRecapDto {
  id: number
  date: string
  totalRevenue: number
  totalOrders: number
  revenueByChannel: Record<string, number>
  revenueByPayment?: Record<string, number>
  revenueByShift?: Record<string, number>
  topMenu?: { menuItemId: number; name: string; totalQty: number; totalRevenue: number }[]
  totalStockDifference?: number
  shopeeFee?: number | null
}
export interface ForecastResultDto {
  targetDate: string
  warnings?: string[]
  modelVersion?: string
  selectedModel?: string
  metrics?: MetrikModelApi
  modelComparison?: MetrikModelApi[]
  predictions: {
    ingredientId: number
    ingredientName: string
    unit: string
    predictedQty: number
    currentStock: number
    minStock: number
    recommendedRestock: number
  }[]
}
export interface MetrikModelApi { name: string; mae: number; rmse: number; features?: string[]; type?: "BASELINE" | "MODEL" }
export interface ChatResponseDto {
  sessionId: string
  answer: string
  intent?: string | null
  refused: boolean
  sources?: { type: string; title: string; section?: string | null }[]
  provider?: string
  latencyMs?: number
}
export interface InferenceLogDto {
  id: number
  type: "CHAT" | "FORECAST"
  sessionId?: string | null
  userId: number
  question?: string | null
  answer?: string | null
  intent?: string | null
  refused?: boolean
  sources?: { type: string; title: string; section?: string | null }[]
  provider?: string | null
  modelVersion?: string | null
  latencyMs?: number
  createdAt: string
}

/* ------------------------------------------------------------------ */
/* Util ID: integer backend <-> string UI (boundary)                    */
/* ------------------------------------------------------------------ */

/** Prefix per tipe untuk tetap bisa membaca sumber data (user, menu, bahan, shift, order, mutasi, log) */
const PREFIX = { user: "u", menu: "m", bahan: "b", shift: "s", order: "o", mutasi: "mv", log: "i", chat: "c" } as const
export const idUser = (id: number) => `${PREFIX.user}-${id}`
export const idMenu = (id: number) => `${PREFIX.menu}-${id}`
export const idBahan = (id: number) => `${PREFIX.bahan}-${id}`
export const idShift = (id: number) => `${PREFIX.shift}-${id}`
export const idOrder = (id: number) => `${PREFIX.order}-${id}`
export const idMutasi = (id: number) => `${PREFIX.mutasi}-${id}`

/** Ambil angka ID integer dari string berprefix ("b-1", "s-12", "12") atau 0 bila tak valid */
export function parseNumericId(id: string | number): number {
  if (typeof id === "number") return Number.isFinite(id) ? id : 0
  const m = String(id).match(/(\d+)$/)
  return m ? Number(m[1]) : 0
}

export function menuIdFromCode(code: string | number | undefined | null, fallback?: string): string {
  if (typeof code === "string" && code.trim()) return code
  if (typeof code === "number") return idMenu(code)
  return fallback ?? idMenu(0)
}

/* ------------------------------------------------------------------ */
/* Auth                                                                 */
/* ------------------------------------------------------------------ */

export function mapUser(u: UserDto): { id: string; nama: string; username: string; peran: Peran } {
  return {
    id: idUser(u.id),
    nama: u.name,
    username: u.username,
    peran: PERAN_DED[u.role] ?? "karyawan",
  }
}

export interface LoginPayload { username: string; password: string }
export interface LoginResponseDto { token: string; user: UserDto }

/* ------------------------------------------------------------------ */
/* Katalog: menu, bahan, resep, mutasi, risiko                         */
/* ------------------------------------------------------------------ */

export interface MenuDtoForApi extends MenuItemDto {
  /** Field tambahan yang FE simpan di mock untuk perilaku PoS (sumber takaran, foto, gula, harga per kanal).
   *  Backend OpenAPI tidak mengirim field ini; hanya dipakai saat mode mock. */
  hargaShopee?: number | null
  takaranApi?: RecipeItemDto[]
  bisaAturGula?: boolean
  fotoUrl?: string
}

function namaMenuUntukUi(nama: string): string {
  return nama.replace(/\bNutrisari Ri Tea\b/gi, "Nutrisari Tea")
}

/**
 * Konversi DTO menu ke domain UI. `tersedia` dipaksa true di daftar PoS (keputusan oracle gate):
 * backend tidak mengirim takaran di /menu-items, jadi menghitung ketersediaan per-menu akan N+1
 * di jalur panas kasir. Detail resep tetap diambil saat master edit via /menu-items/{id}/recipe.
 */
export function mapMenu(dto: MenuDtoForApi, bahanById?: Map<string, Bahan>): import("@/types/domain").Menu {
  const takaran = (dto.takaranApi ?? []).map((r) => {
    const b = bahanById?.get(idBahan(r.ingredientId))
    return {
      bahanId: idBahan(r.ingredientId),
      namaBahan: r.ingredient?.name ?? b?.nama ?? "(bahan dihapus)",
      satuan: r.ingredient?.unit ?? b?.satuan ?? "",
      jumlahPerPorsi: r.quantity,
    }
  })
  return {
    id: menuIdFromCode(dto.code, idMenu(dto.id)),
    nama: namaMenuUntukUi(dto.name),
    kategori: kategoriUi(dto.category),
    harga: { toko: dto.price, shopee_food: dto.hargaShopee ?? null },
    aktif: dto.isActive,
    sumberTakaran: (dto.recipeSource as "ASUMSI_RESEP" | "KONFIRMASI_PIC" | undefined) === "KONFIRMASI_PIC" ? "pic" : "asumsi",
    takaran,
    tersedia: true,
    bisaAturGula: dto.bisaAturGula ?? false,
    fotoUrl: dto.fotoUrl,
  }
}

/** Kategori backend (7) dipetakan ke 3 kategori UI untuk label/ikon.
 *  Catatan: kategori UI lebih sederhana; backend sumber truth-nya. */
const KATEGORI_UI: Record<string, "teh" | "jasuke" | "lainnya"> = {
  MINUMAN_REGULER: "teh",
  MINUMAN_JUMBO: "teh",
  MINUMAN_VARIAN: "teh",
  MINUMAN_VARIAN_JUMBO: "teh",
  JASUKE: "jasuke",
  SNACK_MAKANAN: "lainnya",
  LAIN_LAIN: "lainnya",
}
export function kategoriUi(category: string): "teh" | "jasuke" | "lainnya" {
  return KATEGORI_UI[category] ?? "lainnya"
}
export function kategoriApi(k: "teh" | "jasuke" | "lainnya"): string {
  if (k === "jasuke") return "JASUKE"
  if (k === "teh") return "MINUMAN_REGULER"
  return "LAIN_LAIN"
}

export function mapBahan(dto: IngredientDto): Bahan {
  return {
    id: idBahan(dto.id),
    nama: dto.name,
    satuan: dto.unit as Bahan["satuan"],
    presisi: dto.unit === "gram" || dto.unit === "ml" ? 0 : dto.unit === "pcs" ? 0 : 1,
    stokSaatIni: dto.currentStock,
    stokMinimum: dto.minStock,
    toleransiSelisih: Math.max(dto.minStock - dto.criticalStock, 0),
    status: STOK_DED[ dto.status ] ?? (dto.currentStock <= 0 ? "habis" : dto.isLow ? "hampir_habis" : "aman"),
    aktif: true,
  }
}

export function mapRisiko(dto: { ingredientId: number; riskLevel: string; probability?: number }): RisikoStok {
  return { bahanId: idBahan(dto.ingredientId), risiko: STOK_DED[dto.riskLevel] === "habis" ? "kritis" : STOK_DED[dto.riskLevel] === "hampir_habis" ? "waspada" : "aman", skor: dto.probability }
}

export function mapMutasi(m: StockMovementDto, menuNama?: Record<string, string>): MutasiStok {
  const jenis = JENIS_DED[m.type] ?? "penyesuaian"
  const label =
    m.type === "SALE"
      ? (menuNama?.[String(m.orderId)] ?? `Pemakaian ${m.note ?? ""}`.trim()) || "Penjualan"
      : m.type === "INCOMING"
        ? `Barang masuk${m.note ? ` (${m.note})` : ""}`
        : `Penyesuaian stok${m.note ? ` (${m.note})` : ""}`
  return {
    id: idMutasi(m.id),
    bahanId: idBahan(m.ingredientId),
    jenis,
    jumlah: Math.abs(m.quantity),
    referensi: m.orderId ? { tipe: "pesanan", id: idOrder(m.orderId), label } : m.shiftId ? { tipe: "shift", id: idShift(m.shiftId), label } : { tipe: "barang_masuk", id: "", label },
    waktu: m.createdAt,
    shiftId: m.shiftId != null ? idShift(m.shiftId) : undefined,
  }
}

/* ------------------------------------------------------------------ */
/* Shift & tutup shift                                                 */
/* ------------------------------------------------------------------ */

export function mapShift(dto: ShiftDto): Shift {
  return {
    id: idShift(dto.id),
    tanggal: dto.date,
    nama: NAMA_API[String(dto.shiftNumber)] ?? "pagi",
    status: STATUS_SHIFT_DED[dto.status] ?? "aktif",
    dibukaOleh: { id: dto.openedById ? idUser(dto.openedById) : "", nama: dto.openedByName ?? "" },
    dibukaPada: dto.openedAt ?? dto.date,
    ditutupPada: dto.closedAt ?? undefined,
  }
}

/** Konversi stokCounts shift ke baris UI. `bahanById` dipakai melengkapi presisi/toleransi/nama. */
export function mapBarisStokShift(
  counts: ShiftStockCountDto[] | undefined,
  bahanById: Map<string, Bahan>,
): BarisStokShift[] {
  return (counts ?? [])
    .map((c) => {
      const b = bahanById.get(idBahan(c.ingredientId))
      const fisik = c.physicalStock ?? null
      const tercatat = c.expectedStock
      const selisih = c.difference != null ? c.difference : fisik == null ? null : fisik - tercatat
      return {
        bahanId: idBahan(c.ingredientId),
        namaBahan: c.ingredientName ?? b?.nama ?? "(bahan dihapus)",
        satuan: c.unit ?? b?.satuan ?? "",
        presisi: b?.presisi ?? 0,
        awal: c.openingStock,
        masuk: c.incomingStock,
        terpakai: c.usedStock,
        tercatat,
        fisik,
        selisih,
        toleransi: b?.toleransiSelisih ?? 0,
        melewatiToleransi: selisih != null && Math.abs(selisih) > (b?.toleransiSelisih ?? 0),
      }
    })
}

export interface PratinjauDto {
  tanggal: string
  shiftNumberUsulan?: number
  bisaDibuka: boolean
  sumber?: { shiftId: number; shiftNumber: number; date: string; closedByName: string } | null
  stokAwal: { ingredientId: number; name: string; unit: string; quantity: number }[]
  shiftTerbuka?: ShiftDto | null
}

export function mapPratinjau(dto: PratinjauDto): PratinjauBukaShift {
  return {
    tanggal: dto.tanggal,
    namaShiftUsulan: dto.shiftNumberUsulan != null ? NAMA_API[String(dto.shiftNumberUsulan)] ?? "pagi" : undefined,
    bisaDibuka: dto.bisaDibuka,
    sumber: dto.sumber
      ? { shiftId: idShift(dto.sumber.shiftId), nama: NAMA_API[String(dto.sumber.shiftNumber)] ?? "pagi", tanggal: dto.sumber.date, ditutupOleh: dto.sumber.closedByName }
      : null,
    stokAwal: dto.stokAwal.map((s) => ({
      bahanId: idBahan(s.ingredientId),
      namaBahan: s.name,
      satuan: s.unit,
      presisi: 0,
      jumlah: s.quantity,
    })),
    shiftTerbuka: dto.shiftTerbuka ? mapShift(dto.shiftTerbuka) : null,
  }
}

export function buildTutupPayload(input: TutupShiftInput): { counts: { ingredientId: number; physicalStock: number }[] } {
  return {
    counts: input.stokFisik.map((s) => ({
      ingredientId: parseNumericId(s.bahanId),
      physicalStock: s.jumlah,
    })),
  }
}

/* ------------------------------------------------------------------ */
/* Pesanan                                                             */
/* ------------------------------------------------------------------ */

export function mapPesanan(dto: OrderDto, menuNama?: Record<string, string>): Pesanan {
  const kanal = KANAL_DED[dto.channel] ?? "toko"
  const items = (dto.items ?? []).map((it) => {
    const m = menuNama?.[String(it.menuItemId)] ?? it.menuName ?? ""
    return {
      menuId: idMenu(it.menuItemId),
      namaMenu: namaMenuUntukUi(m),
      jumlah: it.quantity,
      hargaSatuan: it.unitPrice,
      subtotal: it.subtotal,
    }
  })
  return {
    id: idOrder(dto.id),
    nomor: `#${dto.id}`,
    shiftId: idShift(dto.shiftId),
    kanal,
    items,
    total: dto.totalAmount,
    dibuatOleh: { id: dto.createdById ? idUser(dto.createdById) : "", nama: "" },
    dibuatPada: dto.createdAt,
    status: dto.status ?? "COMPLETED",
    metodePembayaran: PEMBAYARAN_DED[dto.paymentMethod] ?? "tunai",
  }
}

export interface CreateOrderPayload {
  channel: string
  paymentMethod: string
  items: { menuItemId: number; quantity: number }[]
}

/** Payload POST /orders (OpenAPI). FE tidak mengirim total, tingkatGula, atau clientRequestId. */
export interface BuatPesananInputUi {
  kanal: import("@/types/domain").Kanal
  metodePembayaran: "tunai" | "qris"
  items: { menuId: string; jumlah: number }[]
}

export function buildOrderPayload(input: BuatPesananInputUi, menuIdMap: Record<string, number>): CreateOrderPayload {
  return {
    channel: KANAL_API[input.kanal],
    paymentMethod: PEMBAYARAN_API[input.metodePembayaran ?? "tunai"],
    items: input.items.map((it) => ({ menuItemId: menuIdMap[it.menuId] ?? parseNumericId(it.menuId), quantity: it.jumlah })),
  }
}

/* ------------------------------------------------------------------ */
/* Rekap & perkiraan                                                   */
/* ------------------------------------------------------------------ */

export function mapRekapRingkas(d: DailyRecapDto): RingkasanRekapHarian {
  return {
    tanggal: d.date,
    status: "lengkap",
    omzet: d.totalRevenue,
    jumlahPesanan: d.totalOrders,
    selisihTotal: d.totalStockDifference ?? 0,
  }
}

export function mapRekapHarian(d: DailyRecapDto, shifts: ShiftDto[], bahanById?: Map<string, Bahan>): RekapHarian {
  const perShift: RekapShift[] = (shifts ?? [])
    .filter((s) => s.date === d.date)
    .map((s) => mapRekapShift(s, bahanById))
  const menuTerjual = (d.topMenu ?? []).map((m) => ({
    menuId: menuIdFromCode(m.menuItemId),
    namaMenu: namaMenuUntukUi(m.name),
    jumlah: m.totalQty,
    omzet: m.totalRevenue,
  }))
  const stokHarian: RekapHarian["stokHarian"] = []
  return {
    tanggal: d.date,
    status: "lengkap",
    omzet: d.totalRevenue,
    omzetPerKanal: { toko: d.revenueByChannel?.STORE ?? 0, shopee_food: d.revenueByChannel?.SHOPEE_FOOD ?? 0 },
    omzetPerPembayaran: { tunai: d.revenueByPayment?.CASH ?? 0, qris: d.revenueByPayment?.QRIS ?? 0 },
    jumlahPesanan: d.totalOrders,
    perShift,
    menuTerjual,
    stokHarian,
  }
}

export function mapRekapShift(s: ShiftDto, bahanById?: Map<string, Bahan>): RekapShift {
  const s2 = mapShift(s)
  const stock = mapBarisStokShift(s.stockCounts, bahanById ?? new Map())
  return {
    shiftId: s2.id,
    nama: s2.nama,
    tanggal: s2.tanggal,
    status: s2.status,
    dibukaOleh: s2.dibukaOleh.nama,
    dibukaPada: s2.dibukaPada,
    ditutupPada: s.closedAt ?? undefined,
    jumlahPesanan: s.totalOrders ?? 0,
    omzet: s.totalRevenue ?? 0,
    omzetPerKanal: { toko: 0, shopee_food: 0 },
    barangMasuk: [],
    stok: stock,
    rekapHarianDibuat: s.shiftNumber === 3,
  }
}

export function mapPerkiraan(dto: ForecastResultDto, bahanById?: Map<string, Bahan>): Perkiraan {
  const model = (dto.modelComparison ?? []).map((m) => ({
    nama: m.name,
    konfigurasi: (m.features ?? []).join(", ") || "Baseline",
    mae: m.mae,
    rmse: m.rmse,
    terbaik: m.name === dto.metrics?.name,
  }))
  const evaluasi = dto.modelComparison ? { model, dampakFitur: mapDampakFitur(dto.modelComparison) } : undefined
  return {
    untukTanggal: dto.targetDate,
    peringatan: dto.warnings ?? [],
    versiModel: dto.modelVersion ?? dto.selectedModel ?? "n/a",
    dibuatPada: new Date().toISOString(),
    sumberData: "simulasi",
    items: dto.predictions.map((p) => {
      const b = bahanById?.get(idBahan(p.ingredientId))
      return {
        bahanId: idBahan(p.ingredientId),
        namaBahan: p.ingredientName,
        satuan: b?.satuan ?? (p.unit as Bahan["satuan"]),
        presisi: b?.presisi ?? 0,
        perkiraanKebutuhan: p.predictedQty,
        stokSaatIni: p.currentStock,
        saranBeli: p.recommendedRestock,
      }
    }),
    evaluasi,
  }
}

export function mapMetrik(m: MetrikModelApi): MetrikModel {
  return {
    nama: m.name,
    konfigurasi: (m.features ?? []).join(", "),
    mae: m.mae,
    rmse: m.rmse,
    terbaik: false, // dihitung di UI berdasarkan nilai terkecil
  }
}

export function mapDampakFitur(comparison: MetrikModelApi[]): DampakFitur[] {
  const baseline = comparison.find((m) => (m.type ?? "MODEL") === "BASELINE")
  const byFeature = new Map<DampakFitur["fitur"], { base?: MetrikModelApi; with?: MetrikModelApi }>()
  const jenisFitur = (fitur: string): DampakFitur["fitur"] =>
    fitur.includes("day_of_week") ? "hari_dalam_minggu" : fitur.includes("channel") || fitur.includes("kanal") ? "kanal" : "lag"
  for (const m of comparison) {
    for (const f of m.features ?? []) {
      const jenis = jenisFitur(f)
      const cur = byFeature.get(jenis) ?? {}
      if ((m.type ?? "MODEL") === "BASELINE") byFeature.set(jenis, { ...cur, base: m })
      else byFeature.set(jenis, { ...cur, with: m })
    }
  }
  return [...byFeature.entries()].map(([fitur, v]) => ({
    fitur,
    maeTanpa: (v.base ?? baseline)?.mae ?? 0,
    maeDengan: v.with?.mae ?? 0,
    rmseTanpa: (v.base ?? baseline)?.rmse ?? 0,
    rmseDengan: v.with?.rmse ?? 0,
  }))
}

export function mapRiwayatPemakaian(usageByDate: Record<string, number>): RiwayatPemakaian[] {
  return Object.entries(usageByDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tanggal, aktual]) => ({ tanggal, aktual }))
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

export function mapPesanChat(log: InferenceLogDto): PesanChat[] {
  const result: PesanChat[] = []
  if (log.question) {
    result.push({
      id: `${log.id}-q`,
      sesiId: log.sessionId ?? "",
      peran: "pengguna",
      isi: log.question,
      waktu: log.createdAt,
    })
  }
  if (log.answer) {
    result.push({
      id: `${log.id}-a`,
      sesiId: log.sessionId ?? "",
      peran: "asisten",
      isi: log.answer,
      waktu: log.createdAt,
      intent: log.intent ?? undefined,
      sumber: log.sources?.map((s) => ({ judul: s.title, bagian: s.section ?? undefined })),
      model: log.provider ? MODEL_DED[log.provider] : undefined,
      ditolak: log.refused ?? false,
      latensiMs: log.latencyMs ?? undefined,
    })
  }
  return result
}

export interface SendChatPayload {
  message: string
  sessionId?: string
}

/* ------------------------------------------------------------------ */
/* Halaman (paginasi)                                                  */
/* ------------------------------------------------------------------ */

export function mapHalaman<T, R>(items: R[], page: number, limit: number, total: number, map: (r: R) => T): Halaman<T> {
  return { items: items.map(map), page, limit, total }
}

/* ------------------------------------------------------------------ */
/* Helper untuk query key                                              */
/* ------------------------------------------------------------------ */

export const apiErrorCodes = {
  noActiveShift: "NO_ACTIVE_SHIFT",
  shiftStillOpen: "SHIFT_STILL_OPEN",
  shiftClosed: "SHIFT_ALREADY_CLOSED",
  aiUnavailable: "AI_UNAVAILABLE",
  featureDisabled: "FEATURE_DISABLED",
  stockInsufficient: "STOCK_INSUFFICIENT",
  invalidCredentials: "INVALID_CREDENTIALS",
  notFound: "NOT_FOUND",
  validationError: "VALIDATION_ERROR",
  duplicateRequest: "DUPLICATE_REQUEST",
} as const
export type ApiErrorCode = (typeof apiErrorCodes)[keyof typeof apiErrorCodes]
