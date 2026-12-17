import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { http } from "@/lib/axios"
import { isoTanggal } from "@/lib/format"
import {
  buildOrderPayload,
  buildTutupPayload,
  mapBahan,
  mapMutasi,
  mapPesanan,
  mapRekapHarian,
  mapRekapRingkas,
  mapRekapShift,
  mapShift,
  parseNumericId,
  type DailyRecapDto,
  type IngredientDto,
  type OrderDto,
  type ShiftDto,
  type StockMovementDto,
} from "@/api/mappers"
import type {
  Bahan,
  BarangMasukInput,
  BuatPesananInput,
  Halaman,
  Kanal,
  MetodePembayaran,
  NamaShift,
  Pesanan,
  PratinjauBukaShift,
  RekapHarian,
  RekapShift,
  RingkasanRekapHarian,
  TutupShiftInput,
} from "@/types/domain"
import { qk } from "./query-keys"

/** Ambil bahan sekali untuk melengkapi baris stok shift (toleransi/presisi/nama). */
const ambilBahan = () => http.get<IngredientDto[]>("/ingredients").then((r) => r.data.map(mapBahan))
const bahanMap = (list: Bahan[]) => new Map(list.map((b) => [b.id, b]))

const NAMA_SHIFT: NamaShift[] = ["pagi", "siang", "malam"]

export function useActiveShift() {
  return useQuery({
    queryKey: qk.shiftActive,
    queryFn: () => http.get<ShiftDto | null>("/shifts/current").then((r) => (r.data ? mapShift(r.data) : null)),
    staleTime: 15_000,
  })
}

export function useShifts(f: { tanggal?: string; status?: "OPEN" | "CLOSED" } = {}) {
  return useQuery({
    queryKey: [...qk.shiftsAll, f] as const,
    queryFn: () =>
      http
        .get<ShiftDto[]>("/shifts", { params: { date: f.tanggal, status: f.status } })
        .then((r) => r.data.map(mapShift)),
  })
}

/**
 * Pratinjau buka shift diturunkan dari /stock + /shifts (OpenAPI tidak punya endpoint pratinjau).
 * Usulan shift = shift berikutnya setelah shift terakhir hari ini.
 */
export function useOpeningPreview(enabled = true) {
  return useQuery({
    queryKey: [...qk.shiftsAll, "opening-preview"] as const,
    queryFn: async (): Promise<PratinjauBukaShift> => {
      const tanggal = isoTanggal(new Date())
      const [bahan, shifts, shiftTerbuka] = await Promise.all([
        ambilBahan(),
        http.get<ShiftDto[]>("/shifts", { params: { date: tanggal } }).then((r) => r.data),
        http.get<ShiftDto | null>("/shifts/current").then((r) => (r.data ? mapShift(r.data) : null)),
      ])
      const hariIni = shifts.filter((s) => s.date === tanggal)
      const terakhir = hariIni.sort((a, b) => b.shiftNumber - a.shiftNumber)[0]
      const bisaDibuka = (terakhir?.shiftNumber ?? 0) < 3
      const berikut = bisaDibuka ? (terakhir?.shiftNumber ?? 0) + 1 : undefined
      return {
        tanggal,
        namaShiftUsulan: berikut ? NAMA_SHIFT[berikut - 1] : undefined,
        bisaDibuka,
        sumber: terakhir
          ? {
              shiftId: mapShift(terakhir).id,
              nama: NAMA_SHIFT[terakhir.shiftNumber - 1] ?? "pagi",
              tanggal: terakhir.date,
              ditutupOleh: terakhir.openedByName ?? "",
            }
          : null,
        stokAwal: bahan.map((b) => ({
          bahanId: b.id,
          namaBahan: b.nama,
          satuan: b.satuan,
          presisi: b.presisi,
          jumlah: b.stokSaatIni,
        })),
        shiftTerbuka: shiftTerbuka,
      }
    },
    enabled,
  })
}

export function useOpenShift() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: { shiftNumber: 1 | 2 | 3 }) =>
      http.post<ShiftDto>("/shifts/open", { shiftNumber: b.shiftNumber }).then((r) => mapShift(r.data)),
    onSuccess: (shift) => {
      qc.setQueryData(qk.shiftActive, shift)
      qc.invalidateQueries({ queryKey: qk.shiftsAll })
      qc.invalidateQueries({ queryKey: qk.ordersAll })
      qc.invalidateQueries({ queryKey: qk.recapsAll })
    },
  })
}

/** Detail satu shift + baris stok. Bahan diambil sekali untuk toleransi/presisi/nama. */
export function useShiftDetail(id: string | undefined) {
  return useQuery({
    queryKey: qk.shiftDetail(id ?? ""),
    queryFn: async (): Promise<RekapShift> => {
      const [shift, bahan] = await Promise.all([http.get<ShiftDto>(`/shifts/${parseNumericId(id!)}`), ambilBahan()])
      return mapRekapShift(shift.data, bahanMap(bahan))
    },
    enabled: !!id,
  })
}

export const useShiftSummary = useShiftDetail
export const useShiftRecap = useShiftDetail

export function useCloseShift() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: TutupShiftInput }): Promise<RekapShift> => {
      const res = await http.post<{ shift: ShiftDto }>(`/shifts/${parseNumericId(id)}/close`, buildTutupPayload(data))
      const bahan = qc.getQueryData<Bahan[]>(qk.ingredients) ?? []
      return mapRekapShift(res.data.shift, bahanMap(bahan))
    },
    onSuccess: (rekap) => {
      qc.setQueryData(qk.shiftActive, null)
      qc.setQueryData(qk.shiftDetail(rekap.shiftId), rekap)
      qc.invalidateQueries({ queryKey: qk.shiftsAll })
      qc.invalidateQueries({ queryKey: qk.ingredients })
      qc.invalidateQueries({ queryKey: qk.menusAll })
      qc.invalidateQueries({ queryKey: qk.recapsAll })
    },
  })
}

export interface DaftarPesanan extends Halaman<Pesanan> {
  ringkasan?: { jumlahPesanan: number; omzet: number; omzetPerKanal: Record<Kanal, number> }
}

interface OrdersResponseDto {
  items: OrderDto[]
  pagination: { page: number; limit: number; total: number }
}

export function useOrders(
  f: { shiftId?: string; tanggal?: string; kanal?: Kanal; metodePembayaran?: MetodePembayaran; page?: number; limit?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: qk.orders(f),
    queryFn: async (): Promise<DaftarPesanan> => {
      const res = await http.get<OrdersResponseDto>("/orders", {
        params: {
          limit: f.limit ?? 20,
          page: f.page,
          date: f.tanggal,
          shiftId: f.shiftId ? parseNumericId(f.shiftId) : undefined,
          channel: f.kanal === "shopee_food" ? "SHOPEE_FOOD" : f.kanal === "toko" ? "STORE" : undefined,
          paymentMethod: f.metodePembayaran === "qris" ? "QRIS" : f.metodePembayaran === "tunai" ? "CASH" : undefined,
        },
      })
      const items = res.data.items.map((o) => mapPesanan(o))
      const omzetPerKanal: Record<Kanal, number> = { toko: 0, shopee_food: 0 }
      for (const o of items) omzetPerKanal[o.kanal] += o.total
      return {
        items,
        page: res.data.pagination.page,
        limit: res.data.pagination.limit,
        total: res.data.pagination.total,
        ringkasan: { jumlahPesanan: res.data.pagination.total, omzet: omzetPerKanal.toko + omzetPerKanal.shopee_food, omzetPerKanal },
      }
    },
    placeholderData: keepPreviousData,
    enabled,
  })
}

function invalidasiSetelahMutasiStok(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: qk.ingredients })
  qc.invalidateQueries({ queryKey: qk.menusAll })
  qc.invalidateQueries({ queryKey: qk.shiftsAll })
  qc.invalidateQueries({ queryKey: qk.risk })
  qc.invalidateQueries({ queryKey: qk.recapsAll })
}

export interface CreateOrderArgs {
  input: BuatPesananInput
  /** Peta ID menu UI (kode/id string) ke ID integer backend, dibangun dari daftar menu PoS. */
  menuIdMap: Record<string, number>
}

export function useCreateOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ input, menuIdMap }: CreateOrderArgs): Promise<Pesanan> => {
      const res = await http.post<{ order: OrderDto }>("/orders", buildOrderPayload(input, menuIdMap))
      return mapPesanan(res.data.order)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.ordersAll })
      invalidasiSetelahMutasiStok(qc)
    },
  })
}

export interface CancelOrderArgs {
  pesananId: string
  /** Backend mewajibkan alasan 1..500 karakter dan menyimpannya sebagai audit. */
  alasan: string
}

/** POST /orders/:id/cancel (OWNER). Hanya saat shift pesanan masih OPEN. */
export function useCancelOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ pesananId, alasan }: CancelOrderArgs) =>
      http
        .post<OrderDto>(`/orders/${parseNumericId(pesananId)}/cancel`, { reason: alasan })
        .then((r) => mapPesanan(r.data)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.ordersAll })
      invalidasiSetelahMutasiStok(qc)
      qc.invalidateQueries({ queryKey: ["stock", "daily"] })
    },
  })
}

export function useStockIn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: BarangMasukInput) =>
      http
        .post<StockMovementDto[]>("/stock/incoming", {
          items: b.items.map((it) => ({ ingredientId: parseNumericId(it.bahanId), quantity: it.jumlah, note: it.catatan })),
        })
        .then((r) => r.data.map((m) => mapMutasi(m))),
    onSuccess: () => invalidasiSetelahMutasiStok(qc),
  })
}

export function useRecaps(from: string, to: string) {
  return useQuery({
    queryKey: qk.recaps(from, to),
    queryFn: () =>
      http
        .get<DailyRecapDto[]>("/recaps", { params: { startDate: from, endDate: to } })
        .then((r) => r.data.map(mapRekapRingkas)),
    staleTime: 60_000,
  })
}

export function useRecap(tanggal: string | undefined) {
  return useQuery({
    queryKey: qk.recap(tanggal ?? ""),
    queryFn: async (): Promise<RekapHarian> => {
      const [recap, shifts, bahan] = await Promise.all([
        http.get<DailyRecapDto>(`/recaps/${tanggal}`),
        http.get<ShiftDto[]>("/shifts", { params: { date: tanggal } }).then((r) => r.data),
        ambilBahan(),
      ])
      return mapRekapHarian(recap.data, shifts, bahanMap(bahan))
    },
    enabled: !!tanggal,
  })
}

export type { RingkasanRekapHarian }
