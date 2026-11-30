-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "laborCost" INTEGER,
ADD COLUMN     "workerId" UUID;

-- CreateTable
CREATE TABLE "labor_rates" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "labor_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "labor_rates_organizationId_amount_key" ON "labor_rates"("organizationId", "amount");

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "labor_rates" ADD CONSTRAINT "labor_rates_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_labor_cost_non_negative" CHECK ("laborCost" IS NULL OR "laborCost" >= 0);
ALTER TABLE "labor_rates"
  ADD CONSTRAINT "labor_rates_amount_positive" CHECK ("amount" > 0);

-- Pilihan bawaan untuk organisasi yang sudah ada (organisasi baru diisi saat pendaftaran).
INSERT INTO "labor_rates" ("id", "organizationId", "amount")
SELECT gen_random_uuid(), o."id", r.amount
FROM "organizations" o
CROSS JOIN (VALUES (10000), (12500), (15000)) AS r(amount);
