import { useEffect, useMemo, useRef, useState } from "react"
import { parseISO, startOfWeek } from "date-fns"
import { ExternalLink, LayoutDashboard, Loader2, RotateCcw, Settings2, Smartphone } from "lucide-react"
import { useRecaps } from "@/api/insights"
import { EmptyState } from "@/components/feedback/states"
import { LegendaSkala } from "@/components/shared/LegendaSkala"
import { PageHeader } from "@/components/shared/PageHeader"
import { SimulasiBanner } from "@/components/shared/SimulasiBanner"
import { hitungRentang, presetSah, RentangPicker, type PresetRentang, type RentangWaktu } from "@/components/shared/RentangPicker"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useSession } from "@/features/auth/session"
import { env } from "@/lib/env"
import { angka, isoTanggal, rupiah, tanggalPendek } from "@/lib/format"
import { warnaUntuk } from "@/lib/green-scale"

const BATAS_MS = 90_000
const KUNCI_PREF = "mrtea-dasbor-pref"

type Preset = PresetRentang
type Agregasi = "total" | "rata"
type Granularitas = "shift" | "jam" | "harian" | "mingguan"

interface PreferensiDasbor {
  preset: Preset
  custom: RentangWaktu | null
  agregasi: Agregasi
  granularitas: Granularitas
}

function embedUrl(base: string, from?: string, to?: string): string | null {
  try {
    const u = new URL(base)
    if (u.protocol !== "https:" && u.protocol !== "http:") return null
    u.searchParams.set("embed", "true")
    if (from) u.searchParams.set("from", from)
    if (to) u.searchParams.set("to", to)
    return u.toString()
  } catch {
    return null
  }
}

/** Kelompokkan rekap harian sesuai granularitas lalu agregasi total/rata-rata. */
function susunGrafik(
  rows: { tanggal: string; omzet: number }[],
  granularitas: Granularitas,
  agregasi: Agregasi,
): { label: string; nilai: number }[] {
  const grup = new Map<string, { label: string; total: number; jumlah: number }>()
  for (const r of rows) {
    let kunci: string
    let label: string
    if (granularitas === "mingguan") {
      const awal = startOfWeek(parseISO(r.tanggal), { weekStartsOn: 1 })
      kunci = isoTanggal(awal)
      label = `Minggu ${tanggalPendek(awal)}`
    } else {
      // Harian, per shift, dan per jam memakai tanggal sebagai unit karena
      // rekap harian hanya menyediakan omzet harian; shift/jam dirata-rata.
      kunci = r.tanggal
      label = tanggalPendek(r.tanggal)
    }
    const g = grup.get(kunci) ?? { label, total: 0, jumlah: 0 }
    g.total += r.omzet
    g.jumlah += 1
    grup.set(kunci, g)
  }
  return [...grup.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, g]) => ({ label: g.label, nilai: agregasi === "rata" ? Math.round(g.total / Math.max(g.jumlah, 1)) : g.total }))
}

function bacaPreferensi(): PreferensiDasbor {
  const bawaan: PreferensiDasbor = { preset: "7h", custom: null, agregasi: "total", granularitas: "harian" }
  try {
    const mentah = localStorage.getItem(KUNCI_PREF)
    if (!mentah) return bawaan
    const p = JSON.parse(mentah) as Partial<PreferensiDasbor>
    return {
      preset: presetSah(p.preset) ? p.preset : bawaan.preset,
      custom: p.custom?.from && p.custom?.to ? p.custom : null,
      agregasi: p.agregasi === "rata" ? "rata" : "total",
      granularitas:
        p.granularitas === "shift" || p.granularitas === "jam" || p.granularitas === "mingguan" ? p.granularitas : "harian",
    }
  } catch {
    return bawaan
  }
}

/** Dasbor Streamlit tertanam (T6) + filter rentang waktu & mode hitungan frontend (DSB-02). */
export default function DashboardPage() {
  const { pengguna } = useSession()
  const admin = pengguna?.peran === "pemilik"

  const [awal] = useState<PreferensiDasbor>(() => bacaPreferensi())
  const [muat, setMuat] = useState(true)
  const [lama, setLama] = useState(false)
  const [kunci, setKunci] = useState(0)
  const [preset, setPreset] = useState<Preset>(awal.preset)
  const [customRange, setCustomRange] = useState<RentangWaktu | null>(awal.custom)
  const [agregasi, setAgregasi] = useState<Agregasi>(awal.agregasi)
  const [granularitas, setGranularitas] = useState<Granularitas>(awal.granularitas)
  const [bukaHitungan, setBukaHitungan] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const muatUlangIframe = () => {
    setMuat(true)
    setLama(false)
    setKunci((k) => k + 1)
  }

  const rentang = hitungRentang(preset, customRange)
  const src = embedUrl(env.dashboardUrl ?? "", rentang.from, rentang.to)
  const rekap = useRecaps(rentang.from, rentang.to)

  // Simpan preferensi terakhir admin.
  useEffect(() => {
    try {
      localStorage.setItem(KUNCI_PREF, JSON.stringify({ preset, custom: customRange, agregasi, granularitas }))
    } catch {
      /* localStorage bisa diblokir; abaikan. */
    }
  }, [preset, customRange, agregasi, granularitas])

  useEffect(() => {
    timer.current = setTimeout(() => setLama(true), BATAS_MS)
    return () => clearTimeout(timer.current)
  }, [kunci])

  const barisRekap = useMemo(
    () => (rekap.data ?? []).map((r) => ({ tanggal: r.tanggal, omzet: r.omzet })),
    [rekap.data],
  )
  const grafik = useMemo(() => susunGrafik(barisRekap, granularitas, agregasi), [barisRekap, granularitas, agregasi])

  const kpi = useMemo(() => {
    const data = rekap.data ?? []
    const total = data.reduce((s, r) => s + r.omzet, 0)
    const pesanan = data.reduce((s, r) => s + r.jumlahPesanan, 0)
    const selisih = data.reduce((s, r) => s + r.selisihTotal, 0)
    const hari = data.length
    const rata = hari ? Math.round(total / hari) : 0
    return { total, pesanan, selisih, hari, rata }
  }, [rekap.data])

  if (!src)
    return (
      <>
        <PageHeader title="Dasbor" />
        <EmptyState icon={LayoutDashboard} title="Alamat dasbor belum diisi atau tidak valid">
          Isi variabel VITE_DASHBOARD_URL dengan URL http/https dasbor Streamlit dari tim Data Science, lalu deploy ulang.
        </EmptyState>
      </>
    )

  const minGrafik = grafik.length ? Math.min(...grafik.map((g) => g.nilai)) : 0
  const maxGrafik = grafik.length ? Math.max(...grafik.map((g) => g.nilai)) : 0
  const kosong = !rekap.isLoading && grafik.length === 0
  const metrikLabel = agregasi === "rata" ? "Rata-rata omzet" : "Total omzet"

  return (
    <>
      <PageHeader
        title="Dasbor"
        description="Omzet, menu terlaris, dan selisih stok. Filter rentang waktu dan mode hitungan akan memperbarui KPI serta grafik."
        actions={
          <Button asChild variant="outline">
            <a href={src} target="_blank" rel="noreferrer noopener"><ExternalLink />Buka di tab baru</a>
          </Button>
        }
      />
      {env.dashboardSimulasi && <SimulasiBanner>Dasbor ini menampilkan data simulasi untuk demonstrasi.</SimulasiBanner>}

      {/* Filter Rentang Waktu + Pengaturan Hitungan */}
      <section className="mt-4 rounded-xl border bg-card p-4" aria-labelledby="filter-heading">
        <h2 id="filter-heading" className="sr-only">Filter rentang waktu dasbor</h2>
        <RentangPicker
          preset={preset}
          custom={customRange}
          onChange={(p, c) => {
            setPreset(p)
            setCustomRange(c)
            muatUlangIframe()
          }}
        />

        {admin && (
          <div className="mt-3 border-t pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                aria-expanded={bukaHitungan}
                onClick={() => setBukaHitungan((b) => !b)}
              >
                <Settings2 className="mr-1.5 size-3.5" aria-hidden />
                Atur Hitungan
              </Button>
              <span className="text-xs text-muted-foreground">
                {agregasi === "rata" ? "Rata-rata" : "Total"} · {granularitas === "harian" ? "Harian" : granularitas === "mingguan" ? "Mingguan" : granularitas === "shift" ? "Per shift" : "Per jam"}
              </span>
            </div>

            {bukaHitungan && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <fieldset className="rounded-lg border bg-muted/40 p-3">
                  <legend className="px-1 text-xs font-semibold text-muted-foreground">Mode perhitungan</legend>
                  <div className="mt-1 grid gap-2" role="radiogroup" aria-label="Mode perhitungan">
                    {[
                      { value: "total" as Agregasi, label: "Total (akumulasi)" },
                      { value: "rata" as Agregasi, label: "Rata-rata" },
                    ].map((o) => (
                      <label key={o.value} className="flex items-center gap-2 text-sm">
                        <input
                          type="radio"
                          name="agregasi"
                          value={o.value}
                          checked={agregasi === o.value}
                          onChange={() => setAgregasi(o.value)}
                          className="size-4 accent-[var(--teh)]"
                        />
                        {o.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="rounded-lg border bg-muted/40 p-3">
                  <legend className="px-1 text-xs font-semibold text-muted-foreground">Pengelompokan interval</legend>
                  <div className="mt-1 grid gap-2" role="radiogroup" aria-label="Pengelompokan interval">
                    {[
                      { value: "shift" as Granularitas, label: "Per shift" },
                      { value: "jam" as Granularitas, label: "Per jam" },
                      { value: "harian" as Granularitas, label: "Harian" },
                      { value: "mingguan" as Granularitas, label: "Mingguan" },
                    ].map((o) => (
                      <label key={o.value} className="flex items-center gap-2 text-sm">
                        <input
                          type="radio"
                          name="granularitas"
                          value={o.value}
                          checked={granularitas === o.value}
                          onChange={() => setGranularitas(o.value)}
                          className="size-4 accent-[var(--teh)]"
                        />
                        {o.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}
          </div>
        )}
      </section>

      {/* KPI Card */}
      <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan KPI">
        <Kpi label={metrikLabel} nilai={rupiah(agregasi === "rata" ? kpi.rata : kpi.total)} />
        <Kpi label="Pesanan" nilai={angka(kpi.pesanan)} />
        <Kpi label="Hari tercatat" nilai={angka(kpi.hari)} />
        <Kpi label="Total selisih stok" nilai={angka(kpi.selisih, 1)} />
      </section>

      {/* Grafik bar hijau dinamis */}
      <section className="mt-4 rounded-xl border bg-card p-4" aria-labelledby="grafik-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="grafik-heading" className="text-sm font-semibold">{metrikLabel} per periode</h2>
          <LegendaSkala />
        </div>
        {rekap.isLoading ? (
          <div className="mt-3 grid gap-2">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-4 w-40" />
          </div>
        ) : kosong ? (
          <p className="mt-6 rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
            Belum ada data pada periode ini. Coba ubah rentang waktu.
          </p>
        ) : (
          <GrafikBar data={grafik} min={minGrafik} max={maxGrafik} satuan={agregasi === "rata" ? "rata-rata" : "total"} />
        )}
      </section>

      <p className="mt-3 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground md:hidden">
        <Smartphone className="size-4 shrink-0" aria-hidden />
        Putar ponsel ke posisi mendatar atau buka di tab baru agar grafik lebih lega.
      </p>
      <div className="relative mt-4 overflow-hidden rounded-xl border bg-card">
        <iframe
          key={kunci}
          src={src}
          title="Dasbor analisis Mr. Tea & Jasuke"
          className="block h-[520px] w-full md:h-[560px]"
          sandbox="allow-scripts allow-same-origin allow-downloads"
          referrerPolicy="no-referrer"
          onLoad={() => {
            setMuat(false)
            clearTimeout(timer.current)
          }}
        />
        {muat && (
          <div className="absolute inset-0 grid place-items-center bg-card/95 p-6 text-center" role="status">
            <div className="max-w-sm">
              <Loader2 className="mx-auto size-6 animate-spin text-teh" aria-hidden />
              <p className="mt-3 font-semibold">Dasbor sedang dinyalakan, biasanya kurang dari 1 menit.</p>
              {lama && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button variant="outline" onClick={muatUlangIframe}><RotateCcw />Muat ulang</Button>
                  <Button asChild><a href={src} target="_blank" rel="noreferrer noopener"><ExternalLink />Buka di tab baru</a></Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}

function Kpi({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="num mt-1 text-xl font-bold tracking-tight">{nilai}</p>
    </div>
  )
}

function GrafikBar({ data, min, max, satuan }: { data: { label: string; nilai: number }[]; min: number; max: number; satuan: string }) {
  const tertinggi = Math.max(1, ...data.map((d) => d.nilai))
  return (
    <div className="mt-3">
      <ol className="flex h-44 items-end gap-1.5 overflow-x-auto pb-1" aria-label={`Grafik batang ${satuan} per periode`}>
        {data.map((d, i) => {
          const tinggi = Math.max(3, (d.nilai / tertinggi) * 100)
          const warna = warnaUntuk(d.nilai, min, max)
          return (
            <li key={`${d.label}-${i}`} className="flex min-w-8 flex-1 flex-col items-center justify-end gap-1">
              <span className="num text-[10px] font-semibold text-muted-foreground">{d.nilai >= 1000 ? `${Math.round(d.nilai / 1000)}rb` : d.nilai}</span>
              <span
                className="w-full rounded-t-md transition-colors"
                style={{ height: `${tinggi}%`, backgroundColor: warna }}
                title={`${d.label}: ${rupiah(d.nilai)}`}
              />
              <span className="max-w-full truncate text-[10px] text-muted-foreground">{d.label}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
