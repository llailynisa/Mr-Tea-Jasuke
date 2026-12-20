import { fotoMenuCandidates } from "@/lib/foto-menu"
import { cn } from "@/lib/utils"
import { useState } from "react"
import type { KategoriMenu } from "@/types/domain"
import KategoriIlustrasi from "./KategoriIlustrasi"

interface Props {
  id?: string
  fotoUrl?: string
  kategori: KategoriMenu
  nama: string
  className?: string
}

export function MenuPhoto({ id, fotoUrl, kategori, nama, className }: Props) {
  const candidates = fotoMenuCandidates({ id, fotoUrl, kategori, nama })
  const candidatesKey = candidates.join("|")
  const [gagalState, setGagalState] = useState<{ key: string; count: number }>()
  const gagal = gagalState?.key === candidatesKey ? gagalState.count : 0
  const src = candidates[gagal]
  const habis = candidates.length > 0 && !src
  const ilustrasiAi = habis || candidates.length === 0 || (!fotoUrl && id?.startsWith("m-"))
  const tampilIlustrasi = !src

  return (
    <div className={cn("relative aspect-[4/3] overflow-hidden rounded-lg bg-muted", className)}>
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          width={640}
          height={480}
          className="size-full object-cover"
          onError={() => setGagalState({ key: candidatesKey, count: gagal + 1 })}
        />
      )}
      {tampilIlustrasi && <KategoriIlustrasi kategori={kategori} className="size-full" />}
      {ilustrasiAi && (
        <span className="absolute bottom-2 left-2 rounded bg-kartu/85 px-2 py-1 text-xs font-medium text-foreground">
          Ilustrasi AI
        </span>
      )}
    </div>
  )
}
