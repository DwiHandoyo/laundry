-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "freeQuantity" INTEGER NOT NULL DEFAULT 0;

-- Kartu stempel: satuan gratis tidak boleh negatif dan tidak boleh melebihi jumlah item.
ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_free_quantity_range"
  CHECK ("freeQuantity" >= 0 AND "freeQuantity" <= "quantity");
