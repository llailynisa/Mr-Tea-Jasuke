DO $$
BEGIN
  CREATE TYPE "PriceSource" AS ENUM ('ASLI', 'ASUMSI');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE "MenuCategory" AS ENUM ('MINUMAN_REGULER', 'MINUMAN_JUMBO', 'MINUMAN_VARIAN', 'MINUMAN_VARIAN_JUMBO', 'JASUKE', 'SNACK_MAKANAN', 'LAIN_LAIN');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE "RecipeSource" AS ENUM ('ASUMSI_RESEP', 'KONFIRMASI_PIC');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE "DataSource" AS ENUM ('ASLI', 'ASUMSI', 'SIMULASI');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE "Ingredient"
ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Bahan Utama',
ADD COLUMN "code" TEXT,
ADD COLUMN "criticalStock" DECIMAL(10,2),
ADD COLUMN "dataSource" "DataSource" NOT NULL DEFAULT 'ASUMSI',
ADD COLUMN "defaultOpeningStock" DECIMAL(10,2),
ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

UPDATE "Ingredient"
SET
  "code" = 'BHN-' || CASE WHEN "id" < 100 THEN LPAD("id"::TEXT, 2, '0') ELSE "id"::TEXT END,
  "criticalStock" = "minStock" * 0.5,
  "dataSource" = CASE WHEN "isAssumed" THEN 'ASUMSI'::"DataSource" ELSE 'ASLI'::"DataSource" END,
  "defaultOpeningStock" = "currentStock";

ALTER TABLE "Ingredient"
ALTER COLUMN "code" SET NOT NULL,
ALTER COLUMN "criticalStock" SET NOT NULL,
ALTER COLUMN "defaultOpeningStock" SET NOT NULL,
DROP COLUMN "isAssumed";

ALTER TABLE "MenuItem"
ADD COLUMN "code" TEXT,
ADD COLUMN "priceSource" "PriceSource" NOT NULL DEFAULT 'ASUMSI',
ADD COLUMN "recipeSource" "RecipeSource" NOT NULL DEFAULT 'ASUMSI_RESEP';

UPDATE "MenuItem"
SET
  "code" = 'MNU-' || CASE WHEN "id" < 100 THEN LPAD("id"::TEXT, 2, '0') ELSE "id"::TEXT END,
  "priceSource" = CASE WHEN "isAssumed" THEN 'ASUMSI'::"PriceSource" ELSE 'ASLI'::"PriceSource" END;

ALTER TABLE "MenuItem"
ALTER COLUMN "category" TYPE "MenuCategory"
USING (
  CASE
    WHEN "category" = 'MINUMAN' AND "name" IN ('Teh Ori (A)', 'Teh Kampul (A)', 'Jeruk Peras (A)', 'Jeruk Nipis (A)')
      THEN 'MINUMAN_REGULER'
    WHEN "category" = 'MINUMAN' AND "name" IN ('Teh Ori (B)', 'Teh Kampul (B)', 'Jeruk Peras (B)', 'Jeruk Nipis (B)')
      THEN 'MINUMAN_JUMBO'
    WHEN "category" = 'MINUMAN' AND "name" IN ('Nutrisari Ri Tea (A)', 'Soda Gembira (A)', 'Nutrisari (A)', 'Milk Tea (A)', 'Milo (A)', 'Susu Putih (A)', 'Susu Coklat (A)', 'Kopi (A)')
      THEN 'MINUMAN_VARIAN'
    WHEN "category" = 'MINUMAN' AND "name" IN ('Nutrisari Ri Tea (B)', 'Soda Gembira (B)', 'Nutrisari (B)', 'Milk Tea (B)', 'Milo (B)', 'Susu Putih (B)', 'Susu Coklat (B)', 'Kopi (B)')
      THEN 'MINUMAN_VARIAN_JUMBO'
    WHEN "category" = 'MAKANAN' AND "name" IN ('Pangsit Ayam', 'Pangsit Keju', 'Pangsit Mix', 'Cilok')
      THEN 'SNACK_MAKANAN'
    WHEN "category" = 'MAKANAN'
      THEN 'JASUKE'
    ELSE "category"
  END
)::"MenuCategory";

ALTER TABLE "MenuItem"
ALTER COLUMN "code" SET NOT NULL,
DROP COLUMN "isAssumed";

CREATE UNIQUE INDEX "Ingredient_code_key" ON "Ingredient"("code");
CREATE UNIQUE INDEX "MenuItem_code_key" ON "MenuItem"("code");
