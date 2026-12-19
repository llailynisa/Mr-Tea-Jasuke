ALTER TABLE "DailyRecap"
ADD COLUMN "dataSource" "DataSource" NOT NULL DEFAULT 'ASLI',
ADD COLUMN "revenueByPayment" JSONB,
ADD COLUMN "revenueByShift" JSONB,
ADD COLUMN "shopeeFee" INTEGER;

UPDATE "DailyRecap" AS recap
SET
  "revenueByShift" = jsonb_build_object(
    '1', COALESCE((
      SELECT SUM(shift."totalRevenue")
      FROM "Shift" AS shift
      WHERE shift."date" = recap."date" AND shift."shiftNumber" = 1
    ), 0),
    '2', COALESCE((
      SELECT SUM(shift."totalRevenue")
      FROM "Shift" AS shift
      WHERE shift."date" = recap."date" AND shift."shiftNumber" = 2
    ), 0),
    '3', COALESCE((
      SELECT SUM(shift."totalRevenue")
      FROM "Shift" AS shift
      WHERE shift."date" = recap."date" AND shift."shiftNumber" = 3
    ), 0)
  ),
  "revenueByPayment" = jsonb_build_object(
    'CASH', COALESCE((
      SELECT SUM("Order"."totalAmount")
      FROM "Order"
      JOIN "Shift" ON "Shift"."id" = "Order"."shiftId"
      WHERE "Shift"."date" = recap."date"
        AND "Order"."status" = 'COMPLETED'
        AND "Order"."paymentMethod" = 'CASH'
    ), 0),
    'QRIS', COALESCE((
      SELECT SUM("Order"."totalAmount")
      FROM "Order"
      JOIN "Shift" ON "Shift"."id" = "Order"."shiftId"
      WHERE "Shift"."date" = recap."date"
        AND "Order"."status" = 'COMPLETED'
        AND "Order"."paymentMethod" = 'QRIS'
    ), 0)
  );

ALTER TABLE "DailyRecap"
ALTER COLUMN "revenueByPayment" SET NOT NULL,
ALTER COLUMN "revenueByShift" SET NOT NULL;
