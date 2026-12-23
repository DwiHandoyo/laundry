# 04 — API Contract

Kontrak antara aplikasi mobile dan backend. Nama field mengikuti [03 — Data Model](03-data-model.md) persis.

## Konvensi

| Aspek | Aturan |
|---|---|
| Base URL | `/api/v1` |
| Format | JSON, `Content-Type: application/json` |
| Penamaan field | `camelCase` |
| Autentikasi | Header `Authorization: Bearer <accessToken>` pada semua endpoint kecuali yang ditandai publik |
| Waktu | ISO-8601 dengan offset UTC, mis. `2026-08-22T09:15:00.000Z`. Konversi ke WIB dilakukan di client |
| Uang | Integer rupiah penuh. `35000` berarti Rp 35.000. Server tidak pernah mengirim string terformat |
| Enum | Dikirim sebagai string Inggris (`RECEIVED`). Client memetakan ke label Indonesia |
| ID | UUID v4 string |

## Format error

Satu bentuk untuk **semua** error di seluruh API:

```json
{
  "statusCode": 422,
  "code": "ORDER_INVALID_TRANSITION",
  "message": "Pesanan berstatus READY tidak bisa diubah menjadi IN_PROGRESS.",
  "details": {
    "currentStatus": "READY",
    "requestedStatus": "IN_PROGRESS"
  }
}
```

- `code` adalah kunci stabil untuk logika client — **jangan** mencocokkan `message`.
- `message` sudah berbahasa Indonesia dan layak ditampilkan langsung ke staff.
- `details` opsional, berisi konteks tambahan.

### Daftar kode error

| `code` | HTTP | Kapan muncul |
|---|---|---|
| `VALIDATION_FAILED` | 400 | Bentuk payload salah. `details.fields` berisi error per field |
| `INVALID_CREDENTIALS` | 401 | Email atau password salah |
| `TOKEN_EXPIRED` | 401 | Access token kedaluwarsa — client memicu refresh |
| `TOKEN_INVALID` | 401 | Token rusak atau refresh token tidak berlaku |
| `ACCOUNT_INACTIVE` | 403 | `User.isActive = false` |
| `FORBIDDEN_ROLE` | 403 | Peran tidak berwenang untuk aksi ini |
| `RESOURCE_NOT_FOUND` | 404 | ID tidak ditemukan |
| `CUSTOMER_PHONE_TAKEN` | 409 | Nomor HP sudah dipakai pelanggan lain |
| `SERVICE_CODE_TAKEN` | 409 | `Service.code` sudah dipakai |
| `SERVICE_INACTIVE` | 422 | Ada `serviceId` nonaktif dalam pesanan baru |
| `ORDER_EMPTY_ITEMS` | 422 | Pesanan dikirim tanpa item |
| `ORDER_INVALID_TRANSITION` | 422 | Transisi status tidak diizinkan |
| `ORDER_NOT_FULLY_PAID` | 422 | Mencoba `COMPLETED` sementara `paymentStatus ≠ PAID` |
| `ORDER_ALREADY_FINAL` | 422 | Pesanan sudah `COMPLETED` / `CANCELLED` |
| `PAYMENT_EXCEEDS_TOTAL` | 422 | `paidAmount` akan melebihi `total` |
| `DISCOUNT_EXCEEDS_SUBTOTAL` | 422 | `discount` lebih besar dari `subtotal` |
| `LOYALTY_NOT_ELIGIBLE` | 422 | `items[].freeQuantity` pada layanan selain Deep Clean |
| `LOYALTY_REWARD_UNAVAILABLE` | 422 | Hadiah yang ditukar melebihi hadiah pelanggan (`details.requested`, `details.available`) |
| `LOYALTY_VOUCHER_NOTHING_TO_DISCOUNT` | 422 | Voucher dipakai pada pesanan tanpa tagihan tersisa |
| `USER_EMAIL_TAKEN` | 409 | Email akun sudah terdaftar (unik lintas organisasi) |
| `USER_PHONE_TAKEN` | 409 | Nomor HP akun sudah dipakai akun lain |
| `LAST_OWNER` | 422 | Menurunkan atau menonaktifkan pemilik aktif terakhir organisasi |
| `LOGO_INVALID` | 422 | File logo bukan PNG/JPEG/WebP (dicek dari isi file, bukan Content-Type) |
| `LOGO_TOO_LARGE` | 413 | Logo lebih dari 512 KB |
| `PAYLOAD_TOO_LARGE` | 413 | Body request melebihi batas server |
| `INTERNAL_ERROR` | 500 | Kesalahan tak terduga. `details` tidak pernah membocorkan internal |

## Otorisasi per endpoint

| Endpoint | `OWNER` | `STAFF` |
|---|---|---|
| `POST /auth/login`, `POST /auth/refresh`, `POST /auth/register` | publik | publik |
| `GET /auth/me` | ✅ | ✅ |
| `GET /services` | ✅ | ✅ |
| `POST /services`, `PATCH /services/:id` | ✅ | ❌ |
| `GET /customers`, `GET /customers/:id` | ✅ | ✅ |
| `POST /customers`, `PATCH /customers/:id` | ✅ | ✅ |
| `GET /orders`, `GET /orders/daily-counts`, `GET /orders/:id` | ✅ | ✅ |
| `POST /orders` | ✅ | ✅ |
| `POST /orders` dengan `discount > 0` | ✅ | ❌ |
| `PATCH /orders/:id/status` → `IN_PROGRESS`, `READY`, `COMPLETED` | ✅ | ✅ |
| `PATCH /orders/:id/status` → `CANCELLED` dari `RECEIVED` | ✅ | ✅ |
| `PATCH /orders/:id/status` → `CANCELLED` dari `IN_PROGRESS` | ✅ | ❌ |
| `PATCH /orders/:id/payment` | ✅ | ✅ |
| `GET /reports/daily-summary`, `GET /reports/profit`, `GET /reports/cashbook`, `GET /reports/cashbook.xlsx` | ✅ | ❌ |
| `GET /expenses` | ✅ semua | ✅ hanya catatan sendiri |
| `POST /expenses` | ✅ | ✅ |
| `PATCH /expenses/:id`, `DELETE /expenses/:id` | ✅ | ❌ |
| `GET`/`POST /labor-rates`, `DELETE /labor-rates/:id` | ✅ | ❌ |
| `PATCH /orders/:id/items/:itemId/labor`, `POST /orders` dengan `items[].laborCost`/`workerId` | ✅ | ❌ |
| `GET /users`, `POST /users`, `PATCH /users/:id` | ✅ | ❌ |
| `GET /organization`, `GET /organization/logo` | ✅ | ✅ |
| `PATCH /organization`, `PUT`/`DELETE /organization/logo`, `/organization/bank-accounts*` | ✅ | ❌ |

**Isolasi organisasi.** Setiap pengguna milik tepat satu organisasi, dan semua endpoint di atas hanya bekerja pada data organisasi pengguna tersebut — `organizationId` tidak pernah dikirim client, melainkan dibaca server dari akun yang login. Data organisasi lain yang diakses lewat ID dijawab `404 RESOURCE_NOT_FOUND` (bukan 403), supaya keberadaannya tidak bocor.

---

## Auth

### `POST /auth/login` — publik

```json
{ "email": "budi@laundry.id", "password": "rahasia123" }
```

**200**

```json
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "eyJhbGciOi...",
  "expiresIn": 900,
  "user": {
    "id": "8f14e45f-ceea-4b1f-a1d9-1c8e4e3d2b7a",
    "name": "Budi Santoso",
    "email": "budi@laundry.id",
    "role": "STAFF",
    "organization": { "id": "0b6f2c1e-6a7d-4d0a-9f3e-2b1c4d5e6f70", "name": "Laundry Sepatu Bersih" }
  }
}
```

Error: `INVALID_CREDENTIALS` (401), `ACCOUNT_INACTIVE` (403).

Email yang tidak terdaftar dan password yang salah menghasilkan respons yang **sama persis** — tidak membocorkan email mana yang terdaftar.

### `POST /auth/register` — publik

Pendaftaran mandiri: membuat **organisasi baru**, akun `OWNER` pertamanya, dan 6 layanan awal dalam satu transaksi.

```json
{
  "organizationName": "Laundry Sepatu Bersih",
  "name": "Rina Kartika",
  "email": "rina@bersih.id",
  "phone": "081298765432",
  "password": "rahasia123"
}
```

`phone` opsional. **201** — bentuk sama dengan `POST /auth/login`, sehingga client langsung masuk. Error: `USER_EMAIL_TAKEN` (409), `USER_PHONE_TAKEN` (409), `VALIDATION_FAILED` (400).

### `POST /auth/refresh` — publik

```json
{ "refreshToken": "eyJhbGciOi..." }
```

**200** — bentuk sama dengan login. Refresh token lama tidak berlaku lagi setelah dipakai (rotasi).

### `GET /auth/me`

**200**

```json
{
  "id": "8f14e45f-ceea-4b1f-a1d9-1c8e4e3d2b7a",
  "name": "Budi Santoso",
  "email": "budi@laundry.id",
  "phone": "+6281234567890",
  "role": "STAFF",
  "isActive": true
}
```

---

## Organisasi

Selalu organisasi milik pengguna yang login — tidak ada parameter `organizationId`.

### `GET /organization`

```json
{
  "id": "0b6f2c1e-6a7d-4d0a-9f3e-2b1c4d5e6f70",
  "name": "Laundry Sepatu Bersih",
  "address": "Jl. Melati No. 1, Bandung",
  "phone": "+6281211112222",
  "logoUpdatedAt": "2026-10-17T03:00:00.000Z",
  "bankAccounts": [
    { "id": "a1…", "bankName": "BCA", "accountNumber": "1234567890", "accountHolder": "Laundry Sepatu Bersih" }
  ]
}
```

`logoUpdatedAt` bernilai `null` bila belum ada logo, dan berubah setiap logo diganti — client memakainya untuk membuang cache gambar.

### `PATCH /organization` — `OWNER`

Partial update `name`, `address`, `phone` (dinormalkan ke +62). **200** — objek organisasi.

### Logo

| Endpoint | Peran | Keterangan |
|---|---|---|
| `GET /organization/logo` | semua | Byte gambar dengan `Content-Type` aslinya; `404` bila belum ada |
| `PUT /organization/logo` | `OWNER` | `multipart/form-data`, field `file`. PNG/JPEG/WebP, maks 512 KB. **200** — objek organisasi |
| `DELETE /organization/logo` | `OWNER` | **200** — objek organisasi |

Jenis gambar ditentukan dari byte awal file, bukan dari `Content-Type` kiriman client. Error: `LOGO_INVALID` (422), `LOGO_TOO_LARGE` (413). Logo disimpan di database (tabel terpisah dari `organizations`) — cukup untuk ukuran sekecil ini dan tidak butuh object storage.

### Rekening bank — `OWNER`

| Endpoint | Body | Response |
|---|---|---|
| `POST /organization/bank-accounts` | `{ bankName, accountNumber, accountHolder }` | **201** — rekening |
| `PATCH /organization/bank-accounts/:id` | sebagian field di atas | **200** — rekening |
| `DELETE /organization/bank-accounts/:id` | — | **204** |

---

## Services

### `GET /services`

Query: `category` (opsional), `isActive` (opsional, default `true`), `search` (opsional).

**200**

```json
{
  "data": [
    {
      "id": "1a2b3c4d-0000-4000-8000-000000000001",
      "code": "SHOE_WASH_REGULAR",
      "name": "Cuci Sepatu Reguler",
      "category": "SHOE_LAUNDRY",
      "unit": "PAIR",
      "price": 35000,
      "estimatedDays": 3,
      "description": "Cuci menyeluruh bagian luar dan sol",
      "isActive": true
    }
  ]
}
```

Tidak dipaginasi — jumlah layanan selalu kecil dan client menyimpannya dalam cache jangka panjang.

### `POST /services` — `OWNER`

```json
{
  "code": "REPAINT_FULL",
  "name": "Repaint Full",
  "category": "REPAINT",
  "unit": "PAIR",
  "price": 150000,
  "estimatedDays": 7,
  "description": "Pengecatan ulang seluruh permukaan"
}
```

**201** — objek `Service`. Error: `SERVICE_CODE_TAKEN` (409).

### `PATCH /services/:id` — `OWNER`

Partial update. Field yang boleh diubah: `name`, `category`, `unit`, `price`, `estimatedDays`, `description`, `isActive`. **`code` tidak bisa diubah.**

Mengubah `price` **tidak** memengaruhi pesanan yang sudah ada — lihat [snapshot harga](03-data-model.md#snapshot-nama--harga-di-orderitem).

---

## Customers

### `GET /customers`

Query: `search` (cocok pada nama **atau** nomor HP), `page` (default 1), `limit` (default 20, maks 100).

**200**

```json
{
  "data": [
    {
      "id": "c1000000-0000-4000-8000-000000000001",
      "name": "Andi Wijaya",
      "phone": "+6281234567890",
      "notes": "Sepatu putih, jangan disikat keras",
      "orderCount": 4,
      "lastOrderAt": "2026-08-19T04:20:00.000Z",
      "createdAt": "2026-05-01T02:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 137, "totalPages": 7 }
}
```

`orderCount` dan `lastOrderAt` hanya muncul di daftar dan detail pelanggan — membantu staff mengenali pelanggan berulang.

### `POST /customers`

```json
{ "name": "Andi Wijaya", "phone": "0812-3456-7890", "notes": null }
```

Server **menormalkan** nomor HP sebelum menyimpan: `0812-3456-7890` → `+6281234567890`. Client boleh mengirim format apa pun yang diketik staff.

**201** — objek `Customer`. Error: `CUSTOMER_PHONE_TAKEN` (409), dengan `details.customerId` berisi ID pelanggan yang sudah ada supaya client bisa langsung menawarkan "pakai pelanggan ini".

### `GET /customers/:id`

**200** — objek `Customer` + `recentOrders` (5 pesanan terakhir, bentuk ringkas).

### `PATCH /customers/:id`

Field yang boleh diubah: `name`, `phone`, `notes`.

---

## Orders

### `POST /orders`

Payload sengaja **tidak memuat harga apa pun**. Client mengirim niat; server menentukan angka.

```json
{
  "customerId": "c1000000-0000-4000-8000-000000000001",
  "items": [
    {
      "serviceId": "1a2b3c4d-0000-4000-8000-000000000001",
      "quantity": 2,
      "notes": "Nike AF1 putih, noda di ujung"
    },
    {
      "serviceId": "1a2b3c4d-0000-4000-8000-000000000006",
      "quantity": 1,
      "notes": null
    }
  ],
  "discount": 0,
  "notes": "Diambil hari Sabtu"
}
```

Alternatif untuk pelanggan baru — kirim `customer` inline alih-alih `customerId`, supaya staff tidak perlu dua request:

```json
{
  "customer": { "name": "Rina Kartika", "phone": "081298765432" },
  "items": [{ "serviceId": "1a2b3c4d-0000-4000-8000-000000000001", "quantity": 1 }]
}
```

Tepat salah satu dari `customerId` atau `customer` harus ada. Kalau nomor HP pada `customer` inline sudah terdaftar, server **memakai pelanggan yang ada** dan tidak mengembalikan error — ini alur yang paling sering terjadi di meja outlet.

**201**

```json
{
  "id": "o1000000-0000-4000-8000-000000000042",
  "orderNumber": "LDY-20260822-007",
  "status": "RECEIVED",
  "paymentStatus": "UNPAID",
  "paymentMethod": null,
  "customer": {
    "id": "c1000000-0000-4000-8000-000000000001",
    "name": "Andi Wijaya",
    "phone": "+6281234567890"
  },
  "items": [
    {
      "id": "i1000000-0000-4000-8000-000000000101",
      "serviceId": "1a2b3c4d-0000-4000-8000-000000000001",
      "serviceName": "Cuci Sepatu Reguler",
      "serviceUnit": "PAIR",
      "unitPrice": 35000,
      "quantity": 2,
      "subtotal": 70000,
      "notes": "Nike AF1 putih, noda di ujung"
    },
    {
      "id": "i1000000-0000-4000-8000-000000000102",
      "serviceId": "1a2b3c4d-0000-4000-8000-000000000006",
      "serviceName": "Reglue Sol",
      "serviceUnit": "PAIR",
      "unitPrice": 50000,
      "quantity": 1,
      "subtotal": 50000,
      "notes": null
    }
  ],
  "subtotal": 120000,
  "discount": 0,
  "total": 120000,
  "paidAmount": 0,
  "notes": "Diambil hari Sabtu",
  "receivedAt": "2026-08-22T02:10:00.000Z",
  "estimatedDoneAt": "2026-08-25T02:10:00.000Z",
  "completedAt": null,
  "createdBy": { "id": "8f14e45f-ceea-4b1f-a1d9-1c8e4e3d2b7a", "name": "Budi Santoso" },
  "createdAt": "2026-08-22T02:10:00.000Z"
}
```

Error: `ORDER_EMPTY_ITEMS`, `SERVICE_INACTIVE` (dengan `details.serviceIds`), `DISCOUNT_EXCEEDS_SUBTOTAL`, `FORBIDDEN_ROLE` (bila `STAFF` mengirim `discount > 0`), `RESOURCE_NOT_FOUND`.

### `GET /orders`

Query:

| Param | Nilai | Default |
|---|---|---|
| `status` | satu nilai `OrderStatus`, atau dipisah koma (`RECEIVED,IN_PROGRESS`) | semua |
| `search` | cocok pada `orderNumber`, nama pelanggan, atau nomor HP | — |
| `from` / `to` | tanggal `YYYY-MM-DD`, difilter pada `receivedAt` (batas hari WIB) | — |
| `customerId` | UUID | — |
| `page` | integer ≥ 1 | 1 |
| `limit` | 1–100 | 20 |
| `sort` | `receivedAt:desc`, `receivedAt:asc`, `estimatedDoneAt:asc` | `receivedAt:desc` |

**200** — bentuk ringkas (tanpa `items`, agar daftar tetap ringan):

```json
{
  "data": [
    {
      "id": "o1000000-0000-4000-8000-000000000042",
      "orderNumber": "LDY-20260822-007",
      "status": "RECEIVED",
      "paymentStatus": "UNPAID",
      "customer": { "id": "c1000000-0000-4000-8000-000000000001", "name": "Andi Wijaya", "phone": "+6281234567890" },
      "itemCount": 2,
      "totalQuantity": 3,
      "total": 120000,
      "receivedAt": "2026-08-22T02:10:00.000Z",
      "estimatedDoneAt": "2026-08-25T02:10:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 58, "totalPages": 3 }
}
```

**Kenapa offset pagination, bukan cursor:** daftar difilter per status dan hampir selalu pendek, dan staff butuh tahu jumlah total ("58 pesanan bulan ini"). Cursor pagination unggul pada feed panjang yang berubah cepat — bukan kasus di sini.

### `GET /orders/daily-counts`

Jumlah pesanan per tanggal masuk, untuk tampilan kalender di mobile.

Query: `from` dan `to` (wajib, `YYYY-MM-DD`, inklusif, batas hari WIB, rentang maksimal 62 hari), `status` dan `search` (opsional, arti sama dengan `GET /orders`).

**200** — hanya tanggal yang memiliki pesanan, urut naik:

```json
{
  "data": [
    { "date": "2026-10-01", "count": 2 },
    { "date": "2026-10-04", "count": 6 }
  ]
}
```

Filternya dibangun oleh fungsi yang sama dengan `GET /orders`, sehingga angka di kalender selalu cocok dengan daftar yang muncul saat tanggal itu diketuk. Error: `VALIDATION_FAILED` bila `from > to` atau rentang lebih dari 62 hari.

### `GET /orders/:id`

**200** — bentuk lengkap seperti response `POST /orders`, ditambah `statusHistory`:

```json
{
  "statusHistory": [
    {
      "id": "h1000000-0000-4000-8000-000000000201",
      "fromStatus": null,
      "toStatus": "RECEIVED",
      "note": null,
      "changedBy": { "id": "8f14e45f-ceea-4b1f-a1d9-1c8e4e3d2b7a", "name": "Budi Santoso" },
      "createdAt": "2026-08-22T02:10:00.000Z"
    },
    {
      "id": "h1000000-0000-4000-8000-000000000202",
      "fromStatus": "RECEIVED",
      "toStatus": "IN_PROGRESS",
      "note": null,
      "changedBy": { "id": "8f14e45f-ceea-4b1f-a1d9-1c8e4e3d2b7a", "name": "Budi Santoso" },
      "createdAt": "2026-08-22T06:30:00.000Z"
    }
  ],
  "allowedTransitions": ["READY", "CANCELLED"]
}
```

`allowedTransitions` dihitung server berdasarkan status saat ini **dan peran pengguna yang meminta**. Client memakainya untuk menentukan tombol mana yang ditampilkan, sehingga aturan transisi tidak perlu diduplikasi di mobile — cukup satu sumber di server.

### `PATCH /orders/:id/status`

```json
{ "status": "READY", "note": null }
```

Untuk pembatalan, `note` menjadi wajib dan disimpan sebagai `cancelReason`:

```json
{ "status": "CANCELLED", "note": "Pelanggan membatalkan, sepatu diambil kembali" }
```

**200** — objek `Order` lengkap dengan `statusHistory` dan `allowedTransitions` terbaru.

Error: `ORDER_INVALID_TRANSITION`, `ORDER_NOT_FULLY_PAID`, `ORDER_ALREADY_FINAL`, `FORBIDDEN_ROLE`, `VALIDATION_FAILED` (pembatalan tanpa `note`).

### `PATCH /orders/:id/payment`

```json
{ "amount": 60000, "method": "CASH" }
```

`amount` adalah **jumlah yang dibayarkan sekarang**, bukan total kumulatif. Server menambahkannya ke `paidAmount` dan menurunkan `paymentStatus` dari hasilnya.

**200**

```json
{
  "id": "o1000000-0000-4000-8000-000000000042",
  "total": 120000,
  "paidAmount": 60000,
  "paymentStatus": "PARTIAL",
  "paymentMethod": "CASH"
}
```

Error: `PAYMENT_EXCEEDS_TOTAL` (dengan `details.remainingAmount`), `ORDER_ALREADY_FINAL` (pesanan `CANCELLED`).

---

## Laporan

### `GET /reports/daily-summary` — `OWNER`

Query: `date` (`YYYY-MM-DD`, default hari ini menurut Asia/Jakarta).

**200**

```json
{
  "date": "2026-08-22",
  "ordersByStatus": {
    "RECEIVED": 5,
    "IN_PROGRESS": 12,
    "READY": 7,
    "COMPLETED": 9,
    "CANCELLED": 1
  },
  "newOrders": 6,
  "completedOrders": 9,
  "revenue": {
    "billed": 780000,
    "collected": 640000,
    "outstanding": 140000
  },
  "topServices": [
    { "serviceId": "1a2b3c4d-0000-4000-8000-000000000001", "serviceName": "Cuci Sepatu Reguler", "quantity": 14, "revenue": 490000 }
  ]
}
```

Definisi yang perlu tegas supaya angkanya bisa dipercaya:

| Field | Arti |
|---|---|
| `ordersByStatus` | **Foto kondisi saat ini** — jumlah pesanan yang *sekarang* berstatus itu, tanpa memandang tanggal masuk. Menjawab "berapa yang menumpuk di rak" |
| `newOrders` | Pesanan dengan `receivedAt` pada tanggal tersebut |
| `completedOrders` | Pesanan dengan `completedAt` pada tanggal tersebut |
| `revenue.billed` | Σ `total` dari pesanan yang **masuk** hari itu (tidak termasuk `CANCELLED`) |
| `revenue.collected` | Σ pembayaran yang **diterima** hari itu |
| `revenue.outstanding` | Σ `total − paidAmount` dari semua pesanan aktif yang belum lunas, **lintas tanggal** |

**Batas hari mengikuti Asia/Jakarta**, bukan UTC. Tanggal `2026-08-22` berarti rentang `2026-08-21T17:00:00Z` sampai `2026-08-22T17:00:00Z`. Kalau ini dilewatkan, pesanan sore hari akan jatuh ke tanggal yang salah pada laporan.

`revenue.collected` dihitung dari tabel `Payment` (riwayat setiap pembayaran) menurut `paidAt`, di luar pesanan `CANCELLED`. Pembayaran yang tercatat sebelum tabel itu ada dimigrasi sebagai satu pembayaran per pesanan pada `updatedAt`-nya.

### `GET /reports/profit` — `OWNER`

Laba bersih **berbasis kas** untuk rentang `from`..`to` (inklusif, `YYYY-MM-DD`, WIB, maksimal 366 hari): uang yang benar-benar diterima dikurangi pengeluaran yang dicatat.

```
GET /reports/profit?from=2026-11-01&to=2026-11-30
```

```json
{
  "from": "2026-11-01", "to": "2026-11-30",
  "income": 4250000, "expense": 1830000, "net": 2420000,
  "marginPercent": 56.9,
  "incomeByMethod": { "CASH": 1750000, "TRANSFER": 2500000 },
  "expenseByCategory": [{ "category": "RENT", "amount": 1500000 }, { "category": "SUPPLIES", "amount": 330000 }],
  "granularity": "day",
  "series": [{ "period": "2026-11-01", "income": 120000, "expense": 0 }],
  "previous": { "from": "2026-10-01", "to": "2026-10-31", "income": 3900000, "expense": 1700000, "net": 2200000 }
}
```

| Field | Arti |
|---|---|
| `income` | Σ `Payment.amount` dengan `paidAt` di rentang, di luar pesanan `CANCELLED` |
| `expense` | Σ `Expense.amount` dengan `spentOn` di rentang |
| `labor` | Σ `OrderItem.laborCost × quantity` dari pesanan `COMPLETED` dengan `completedAt` di rentang |
| `net` | `income − expense − labor` |
| `laborByWorker` | Rekap upah per karyawan (`worker: null` = biaya terisi tanpa nama) |
| `laborMissingItems` | Item dari pesanan selesai di rentang yang `laborCost`-nya masih kosong |
| `marginPercent` | `net ÷ income × 100`, 1 desimal; `null` bila `income = 0` |
| `series` | Setiap hari (bila rentang ≤ 62 hari) atau setiap bulan `YYYY-MM`, termasuk yang kosong |
| `previous` | Periode sepanjang rentang tepat sebelum `from`. Satu bulan kalender penuh dibandingkan dengan bulan kalender sebelumnya |

---

### `GET /reports/cashbook` dan `GET /reports/cashbook.xlsx` — `OWNER`

Query sama dengan `/reports/profit` (`from`, `to`, maks 366 hari). Buku kas berisi setiap uang masuk dan keluar sebagai baris, dengan aturan yang **sama persis** dengan laporan laba, sehingga `net` buku kas selalu sama dengan `net` laba bersih:

| `source` | Arah | Tanggal |
|---|---|---|
| `PAYMENT` | `IN` | `paidAt` (di luar pesanan `CANCELLED`) |
| `EXPENSE` | `OUT` | `spentOn` |
| `LABOR` | `OUT` | `completedAt` pesanan `COMPLETED`, satu baris per item yang `laborCost`-nya terisi |

Response JSON: `{ from, to, totalIn, totalOut, net, entries: CashbookEntry[] }`, urut tanggal naik.

Versi `.xlsx` (`Content-Disposition: attachment; filename="Buku-Kas_<from>_<to>.xlsx"`) berisi dua sheet:
- **Buku Kas**: Tanggal, Jenis, Kategori, Keterangan, No. Pesanan, Metode, Oleh, Masuk, Keluar, Saldo. Saldo dan baris Total berupa **rumus Excel** (dengan nilai tersimpan), jadi tetap benar kalau baris diubah. Header dibekukan dan ada filter.
- **Ringkasan**: angka yang sama dengan `/reports/profit` — uang masuk, pengeluaran, upah, laba bersih, margin, rincian per metode, kategori, dan karyawan.

## Biaya karyawan per sepatu — `OWNER`

Pilihan dropdown dikelola lewat `GET /labor-rates`, `POST /labor-rates` (`{ "amount": 17500 }`, duplikat → `409 LABOR_RATE_TAKEN`), dan `DELETE /labor-rates/:id`. Organisasi baru mendapat 10.000, 12.500, dan 15.000.

Setiap item pesanan menyimpan **nominalnya sendiri** (`laborCost`, per satuan) dan `workerId` (akun dari Kelola Staff), jadi mengubah daftar pilihan tidak mengubah pesanan lama. Nilainya diisi:

- saat `POST /orders` lewat `items[].laborCost` dan `items[].workerId` — hanya OWNER, staff → `403 FORBIDDEN_ROLE`;
- atau belakangan lewat `PATCH /orders/:id/items/:itemId/labor` dengan `{ "laborCost": 12500 | null, "workerId": "<uuid>" | null }`. Boleh setelah pesanan selesai; pesanan `CANCELLED` → `422 ORDER_ALREADY_FINAL`.

`laborCost` dan `worker` pada item **hanya dikirim ke OWNER** — response untuk staff tidak memuat field-nya sama sekali.

---

## Kartu stempel (loyalty)

Setiap pesanan selesai (total > 0) = 1 stempel; 10 stempel = 1 hadiah: **gratis 1 pasang Deep Clean** (kode `SHOE_WASH_DEEP`) atau **voucher Rp50.000**. Perhitungannya di [03 — Data Model](03-data-model.md#kartu-stempel-dihitung-dari-riwayat-tanpa-saldo-tersimpan).

- `GET /customers/:id` dan `GET /orders/:id` memuat `loyalty`:
  `{ "stamps": 3, "target": 10, "rewardsAvailable": 1, "earnedStamps": 13, "redeemedRewards": 0, "freeServiceName": "Deep Clean", "voucherValue": 50000 }`. `freeServiceName` `null` bila organisasi tidak punya layanan Deep Clean (hanya voucher).
- Menukar hadiah di `POST /orders` (OWNER dan STAFF), tiap satuan = 1 hadiah:
  - `items[].freeQuantity` pada item Deep Clean — `freeQuantity > quantity` → `400`; layanan lain → `422 LOYALTY_NOT_ELIGIBLE`;
  - `voucherCount` (0–20) — memotong `min(voucherCount × 50.000, subtotal − discount)`; tidak ada tagihan tersisa → `422 LOYALTY_VOUCHER_NOTHING_TO_DISCOUNT`.
  - Melebihi hadiah pelanggan → `422 LOYALTY_REWARD_UNAVAILABLE`.
- Response pesanan memuat `voucherCount`, `voucherDiscount`, dan `items[].freeQuantity`; `total = subtotal − discount − voucherDiscount`.

### Halaman publik kartu pelanggan

Halaman HTML tanpa login, di luar prefix `/api/v1` supaya link-nya pendek:

- `GET /kartu`: formulir isian kode; `GET /kartu?kode=XXXXX-XXXXX` → `303` ke `/kartu/XXXXXXXXXX` (kode tak valid → `400`).
- `GET /kartu/:kode`: kartu stempel + 50 pesanan terbaru (nomor, tanggal, status, item, total). Tidak memuat nomor HP, catatan, nama staff, atau biaya karyawan. Kode tidak ada → `404`. Lebih dari 30 permintaan per IP per 10 menit → `429`.
- Header: `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, CSP ketat (tanpa script).

Kode: 10 karakter acak dari `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (50 bit), ditampilkan `XXXXX-XXXXX`, huruf kecil/tanda hubung diterima. Dibuat saat pertama dibutuhkan dan ikut di `GET /customers/:id` (`cardCode`) serta `GET /orders/:id` (`customerCardCode`, untuk invoice). `POST /customers/:id/card-code` (OWNER dan STAFF) mengganti kode; link lama langsung `404`.

---

## Expenses

Kategori tetap: `SUPPLIES`, `SALARY`, `RENT`, `UTILITIES`, `EQUIPMENT`, `TRANSPORT`, `MARKETING`, `OTHER`.

### `GET /expenses`

Query: `from`, `to` (`YYYY-MM-DD`, inklusif), `category`, `page`, `limit` (maks 100, default 50). Diurutkan `spentOn` terbaru. `STAFF` hanya menerima catatan yang ia buat sendiri. Response berbentuk `Paginated<Expense>` ditambah `totalAmount` — jumlah seluruh hasil filter, bukan hanya halaman ini.

### `POST /expenses`

```json
{ "category": "SUPPLIES", "amount": 45000, "spentOn": "2026-11-29", "description": "Sabun & sikat" }
```

`amount` ≥ 1. `spentOn` adalah tanggal uang dikeluarkan dan tidak boleh di masa depan (WIB) → `400 VALIDATION_FAILED`.

### `PATCH /expenses/:id`, `DELETE /expenses/:id` — `OWNER`

Field `PATCH` sama dengan `POST`, semuanya opsional; `description: null` mengosongkan keterangan. `DELETE` menjawab `204`.

---

## Users — `OWNER`

`GET /users`, `POST /users`, `PATCH /users/:id`.

`POST /users` menerima `{ name, email, phone?, password, role }`. `passwordHash` **tidak pernah** ada dalam response mana pun. `PATCH` bisa mengubah `name`, `phone`, `role`, `isActive`; penggantian password memakai endpoint terpisah.

Akun tidak bisa dihapus, hanya `isActive = false`, agar `Order.createdById` dan riwayat status tetap utuh.

---

## Health

`GET /health` → `{ "status": "ok" }` — proses hidup.
`GET /health/ready` → `{ "status": "ok", "database": "ok" }` — database terjangkau. Dipakai orkestrator sebelum mengarahkan trafik.

Keduanya publik dan tidak dipaginasi maupun diautentikasi.

---

## Versioning

Base URL memuat `v1`. Aturan perubahan:

**Boleh tanpa naik versi** (client lama tetap jalan):

- Menambah field opsional pada response
- Menambah field opsional pada request
- Menambah endpoint baru
- Menambah nilai enum baru — **dengan syarat** client menangani nilai tak dikenal dengan aman (lihat catatan di bawah)

**Wajib naik ke `v2`:**

- Menghapus atau me-rename field
- Mengubah tipe atau arti field
- Menambah field wajib pada request
- Mengubah aturan otorisasi menjadi lebih ketat

**Catatan enum:** client mobile harus memperlakukan nilai enum tak dikenal sebagai keadaan netral (tampilkan kode mentah, jangan crash), karena perangkat outlet tidak selalu langsung diperbarui setelah backend di-deploy. Ini juga alasan `allowedTransitions` dihitung di server.

Dokumentasi Swagger interaktif tersedia di `/api/docs` pada lingkungan non-produksi.

---

Sebelumnya: [03 — Data Model](03-data-model.md) · Lanjut ke [05 — Mobile App](05-mobile-app.md).
