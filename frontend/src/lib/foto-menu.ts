import type { KategoriMenu } from "@/types/domain"

const FORMAT_FOTO = [".webp", ".jpg", ".jpeg", ".png"]
const NAMA_MENU_ALIAS: Record<string, string> = {
  "milk-tea": "milktea",
  "pangsit-mix": "pangsit-keju",
  "teh-original": "teh-ori",
}

function slugNamaMenu(nama: string, kategori: KategoriMenu): string {
  let slug = nama
    .replace(/\s+\([a-z]\)$/i, "")
    .replace(/\s+\d+\s*k$/i, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

  if (kategori === "jasuke") {
    slug = slug.replace(/^jasuke-/, "")
    if (slug === "ori") slug = "jasuke-ori"
    else if (slug.startsWith("ori-")) slug = `jasuke-${slug.slice(4)}`
    slug = slug.replace(/-matcha-large$/, "-matcha").replace(/-cream-cheese/g, "-creamcheese")
  }

  return NAMA_MENU_ALIAS[slug] ?? slug
}

export function fotoMenuCandidates(menu: { id?: string; fotoUrl?: string; kategori: KategoriMenu; nama?: string }): string[] {
  if (menu.fotoUrl) return [menu.fotoUrl]

  // Keep the existing bundled mock illustrations, whose IDs already match filenames.
  if (menu.id?.startsWith("m-")) {
    return FORMAT_FOTO.map((format) => `/menu/${menu.id}${format}`)
  }

  const namaFile = menu.nama ? slugNamaMenu(menu.nama, menu.kategori) : menu.id
  if (!namaFile) return []

  const namaFileKapital = namaFile
    .replace(/(^|-)([a-z])/g, (_, pemisah: string, huruf: string) => `${pemisah}${huruf.toUpperCase()}`)
    .replace(/Creamcheese/g, "CreamCheese")
  const variasiNama = [...new Set([namaFileKapital, namaFile])]
  return variasiNama.flatMap((nama) => FORMAT_FOTO.map((format) => `/menu/${nama}${format}`))
}

export function fotoMenu(menu: { id?: string; fotoUrl?: string; kategori: KategoriMenu; nama?: string }): string | null {
  return fotoMenuCandidates(menu)[0] ?? null
}
