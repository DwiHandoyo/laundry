-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "voucherCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "voucherDiscount" INTEGER NOT NULL DEFAULT 0;

-- Voucher kartu stempel: tidak negatif, dan bersama diskon tidak boleh melebihi subtotal.
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_voucher_non_negative" CHECK ("voucherCount" >= 0 AND "voucherDiscount" >= 0);
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_discounts_not_exceed_subtotal" CHECK ("discount" + "voucherDiscount" <= "subtotal");
