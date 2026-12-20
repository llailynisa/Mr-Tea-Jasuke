import { describe, expect, it } from "vitest"
import { fotoMenu, fotoMenuCandidates } from "../foto-menu"

describe("fotoMenu", () => {
  it("mengutamakan fotoUrl dari mock/backend", () => {
    expect(fotoMenu({ fotoUrl: "https://cdn.example.com/foto.jpg", kategori: "teh" })).toBe("https://cdn.example.com/foto.jpg")
    expect(fotoMenu({ id: "m-teh-ori", fotoUrl: "https://cdn.example.com/foto.jpg", kategori: "teh" })).toBe("https://cdn.example.com/foto.jpg")
  })

  it("memakai path lokal per menuId bila tanpa fotoUrl", () => {
    expect(fotoMenu({ id: "m-jasuke-keju", kategori: "jasuke" })).toBe("/menu/m-jasuke-keju.webp")
    expect(fotoMenu({ id: "m-paket", kategori: "lainnya" })).toBe("/menu/m-paket.webp")
  })

  it("memakai slug nama untuk menu backend agar aset tidak bergantung pada ID acak", () => {
    expect(fotoMenu({ id: "MNU-123456", nama: "Teh Lemon Jumbo", kategori: "teh" })).toBe("/menu/Teh-Lemon-Jumbo.webp")
    expect(fotoMenu({ id: "MNU-123456", nama: "Jasuke Keju (Spesial)", kategori: "jasuke" })).toBe("/menu/Jasuke-Keju-Spesial.webp")
  })

  it("mencoba format foto umum dengan basename menu yang sama", () => {
    expect(fotoMenuCandidates({ id: "MNU-123456", nama: "Jasuke Keju", kategori: "jasuke" })).toEqual([
      "/menu/Jasuke-Keju.webp",
      "/menu/Jasuke-Keju.jpg",
      "/menu/Jasuke-Keju.jpeg",
      "/menu/Jasuke-Keju.png",
      "/menu/jasuke-keju.webp",
      "/menu/jasuke-keju.jpg",
      "/menu/jasuke-keju.jpeg",
      "/menu/jasuke-keju.png",
    ])
  })

  it("mengabaikan harga dan varian serta mencocokkan nama lama dengan aset minuman", () => {
    const tehOri = fotoMenuCandidates({ id: "MNU-01", nama: "Teh Ori 3K", kategori: "teh" })
    expect(tehOri).toContain("/menu/Teh-Ori.png")

    const tehOriVarian = fotoMenuCandidates({ id: "MNU-01", nama: "Teh Ori (A)", kategori: "teh" })
    expect(tehOriVarian).toContain("/menu/Teh-Ori.png")

    const nutrisariTea = fotoMenuCandidates({ id: "MNU-05", nama: "Nutrisari Tea (A)", kategori: "teh" })
    expect(nutrisariTea).toContain("/menu/Nutrisari-Tea.png")

    const milkTea = fotoMenuCandidates({ id: "MNU-14", nama: "Milk Tea 6K", kategori: "teh" })
    expect(milkTea).toContain("/menu/Milktea.png")
  })

  it("mencocokkan semua nama Jasuke di database dengan aset yang tersedia", () => {
    const menuDanFoto = [
      ["Jasuke Ori", "Jasuke-Ori"],
      ["Ori Coklat", "Jasuke-Coklat"],
      ["Ori Matcha", "Jasuke-Matcha"],
      ["Ori Cream Cheese", "Jasuke-CreamCheese"],
      ["Ori Taro", "Jasuke-Taro"],
      ["Ori Tiramisu", "Jasuke-Tiramisu"],
      ["Jasuke Moza Ori", "Moza-Ori"],
      ["Moza Coklat", "Moza-Coklat"],
      ["Moza Matcha Large", "Moza-Matcha"],
      ["Moza Cream Cheese", "Moza-CreamCheese"],
      ["Moza Taro", "Moza-Taro"],
      ["Moza Tiramisu", "Moza-Tiramisu"],
    ]

    for (const [nama, file] of menuDanFoto) {
      expect(fotoMenuCandidates({ id: "MNU-25", nama, kategori: "jasuke" })).toContain(`/menu/${file}.png`)
    }
  })

  it("memakai foto Pangsit Keju untuk Pangsit Mix", () => {
    expect(fotoMenuCandidates({ id: "MNU-39", nama: "Pangsit Mix", kategori: "lainnya" })).toContain("/menu/Pangsit-Keju.png")
  })

  it("null menuId tanpa fotoUrl agar ilustrasi kategori tampil", () => {
    expect(fotoMenu({ kategori: "teh" })).toBeNull()
    expect(fotoMenu({ kategori: "jasuke" })).toBeNull()
  })
})
