import { useId, useState } from "react"
import { subDays } from "date-fns"
import { Calendar, CalendarDays, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { isoTanggal } from "@/lib/format"

export type PresetRentang = "1h" | "3h" | "7h" | "30h" | "365h" | "custom"

export interface RentangWaktu {
  from: string
  to: string
}

export const PRESET_RENTANG: { value: Exclude<PresetRentang, "custom">; label: string; hari: number }[] = [
  { value: "1h", label: "1 Hari", hari: 1 },
  { value: "3h", label: "3 Hari", hari: 3 },
  { value: "7h", label: "7 Hari", hari: 7 },
  { value: "30h", label: "Sebulan", hari: 30 },
  { value: "365h", label: "Setahun", hari: 365 },
]

export function presetSah(v: unknown): v is PresetRentang {
  return v === "custom" || PRESET_RENTANG.some((p) => p.value === v)
}

export function hitungRentang(preset: PresetRentang, custom?: RentangWaktu | null): RentangWaktu {
  const hariIni = new Date()
  hariIni.setHours(0, 0, 0, 0)
  const to = isoTanggal(hariIni)

  if (preset === "custom" && custom?.from && custom?.to) return custom

  const pilihan = PRESET_RENTANG.find((p) => p.value === preset) ?? PRESET_RENTANG[2]
  return { from: isoTanggal(subDays(hariIni, pilihan.hari - 1)), to }
}

interface Props {
  preset: PresetRentang
  custom: RentangWaktu | null
  onChange: (preset: PresetRentang, custom: RentangWaktu | null) => void
  className?: string
}

/** Pilihan rentang waktu bersama untuk dasbor dan beranda pemilik. */
export function RentangPicker({ preset, custom, onChange, className }: Props) {
  const id = useId()
  const [buka, setBuka] = useState(preset === "custom")
  const [draft, setDraft] = useState<RentangWaktu | null>(custom)
  const rentang = hitungRentang(preset, custom)
  const tampil = draft ?? rentang

  const pilih = (p: PresetRentang) => {
    setBuka(false)
    setDraft(null)
    onChange(p, null)
  }

  const terapkan = () => {
    if (draft?.from && draft?.to && draft.to >= draft.from) {
      setBuka(false)
      onChange("custom", draft)
    }
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset rentang waktu">
          {PRESET_RENTANG.map((p) => (
            <Button
              key={p.value}
              variant={preset === p.value ? "default" : "outline"}
              size="xs"
              className="rounded-full"
              onClick={() => pilih(p.value)}
            >
              {p.label}
            </Button>
          ))}
          <Button
            variant={preset === "custom" || buka ? "default" : "outline"}
            size="xs"
            className="rounded-full"
            aria-expanded={buka}
            onClick={() => {
              setDraft(custom ?? rentang)
              setBuka((b) => !b)
            }}
          >
            <CalendarDays aria-hidden />
            Custom
          </Button>
        </div>

        <div className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          <Calendar className="size-3.5 shrink-0" aria-hidden />
          <span className="num">{rentang.from}</span>
          <span className="mx-1">s/d</span>
          <span className="num">{rentang.to}</span>
        </div>
      </div>

      {buka && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2" role="group" aria-label="Rentang kustom">
          <label htmlFor={`${id}-mulai`} className="text-xs text-muted-foreground">Dari</label>
          <input
            id={`${id}-mulai`}
            type="date"
            max={tampil.to}
            value={tampil.from}
            onChange={(e) => setDraft({ ...tampil, from: e.target.value })}
            className="num w-[150px] rounded-md border bg-background px-3 py-1.5 text-sm"
          />
          <label htmlFor={`${id}-akhir`} className="text-xs text-muted-foreground">Sampai</label>
          <input
            id={`${id}-akhir`}
            type="date"
            min={tampil.from}
            max={rentang.to}
            value={tampil.to}
            onChange={(e) => setDraft({ ...tampil, to: e.target.value })}
            className="num w-[150px] rounded-md border bg-background px-3 py-1.5 text-sm"
          />
          <Button
            size="xs"
            className="rounded-full"
            disabled={!draft?.from || !draft?.to || draft.to < draft.from}
            onClick={terapkan}
          >
            Terapkan
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            className="rounded-full"
            aria-label="Tutup rentang kustom"
            onClick={() => {
              setBuka(false)
              setDraft(null)
            }}
          >
            <X aria-hidden />
          </Button>
        </div>
      )}
    </div>
  )
}
