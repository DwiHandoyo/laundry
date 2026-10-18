-- Multi-tenant: setiap data operasional dimiliki tepat satu organisasi.
-- Data yang sudah ada dipindahkan ke satu organisasi bawaan, sehingga tidak ada yang hilang.

-- 1. Tabel organisasi dan turunannya
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organization_bank_accounts" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "accountHolder" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_bank_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organization_logos" (
    "organizationId" UUID NOT NULL,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_logos_pkey" PRIMARY KEY ("organizationId")
);

CREATE INDEX "organization_bank_accounts_organizationId_idx" ON "organization_bank_accounts"("organizationId");

ALTER TABLE "organization_bank_accounts" ADD CONSTRAINT "organization_bank_accounts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "organization_logos" ADD CONSTRAINT "organization_logos_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. Kolom organizationId, sementara boleh NULL supaya baris lama bisa diisi dulu
ALTER TABLE "users" ADD COLUMN "organizationId" UUID;
ALTER TABLE "customers" ADD COLUMN "organizationId" UUID;
ALTER TABLE "services" ADD COLUMN "organizationId" UUID;
ALTER TABLE "orders" ADD COLUMN "organizationId" UUID;
ALTER TABLE "order_sequences" ADD COLUMN "organizationId" UUID;

-- 3. Organisasi bawaan untuk data lama — hanya dibuat kalau memang ada data
DO $$
DECLARE
  default_org UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM "users")
     OR EXISTS (SELECT 1 FROM "customers")
     OR EXISTS (SELECT 1 FROM "services")
     OR EXISTS (SELECT 1 FROM "orders")
     OR EXISTS (SELECT 1 FROM "order_sequences") THEN
    default_org := gen_random_uuid();
    INSERT INTO "organizations" ("id", "name", "updatedAt") VALUES (default_org, 'Laundry Outlet', CURRENT_TIMESTAMP);

    UPDATE "users" SET "organizationId" = default_org;
    UPDATE "customers" SET "organizationId" = default_org;
    UPDATE "services" SET "organizationId" = default_org;
    UPDATE "orders" SET "organizationId" = default_org;
    UPDATE "order_sequences" SET "organizationId" = default_org;
  END IF;
END $$;

-- 4. Setelah terisi, kolom menjadi wajib
ALTER TABLE "users" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "customers" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "services" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "orders" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "order_sequences" ALTER COLUMN "organizationId" SET NOT NULL;

-- 5. Keunikan dan indeks lama (global) diganti versi per organisasi
DROP INDEX "customers_phone_key";
DROP INDEX "customers_name_idx";
DROP INDEX "services_code_key";
DROP INDEX "services_isActive_category_idx";
DROP INDEX "orders_orderNumber_key";
DROP INDEX "orders_status_createdAt_idx";
DROP INDEX "orders_createdAt_idx";
DROP INDEX "orders_receivedAt_idx";

ALTER TABLE "order_sequences" DROP CONSTRAINT "order_sequences_pkey",
ADD CONSTRAINT "order_sequences_pkey" PRIMARY KEY ("organizationId", "date");

CREATE INDEX "users_organizationId_idx" ON "users"("organizationId");
CREATE INDEX "customers_organizationId_name_idx" ON "customers"("organizationId", "name");
CREATE UNIQUE INDEX "customers_organizationId_phone_key" ON "customers"("organizationId", "phone");
CREATE INDEX "services_organizationId_isActive_category_idx" ON "services"("organizationId", "isActive", "category");
CREATE UNIQUE INDEX "services_organizationId_code_key" ON "services"("organizationId", "code");
CREATE INDEX "orders_organizationId_status_createdAt_idx" ON "orders"("organizationId", "status", "createdAt" DESC);
CREATE INDEX "orders_organizationId_receivedAt_idx" ON "orders"("organizationId", "receivedAt" DESC);
CREATE UNIQUE INDEX "orders_organizationId_orderNumber_key" ON "orders"("organizationId", "orderNumber");

ALTER TABLE "users" ADD CONSTRAINT "users_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "customers" ADD CONSTRAINT "customers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "services" ADD CONSTRAINT "services_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_sequences" ADD CONSTRAINT "order_sequences_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
