-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "cardCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "customers_cardCode_key" ON "customers"("cardCode");
