# 08 — Deployment (gratis)

API di **Render** (paket free, Docker, Singapura) dan database di **Supabase** (paket free, Singapura). Biaya Rp0.

```
HP (APK) ──HTTPS──► Render: laundry-api (Docker) ──Session Pooler──► Supabase Postgres
                        ▲                                                  │
   cron-job.org: ping /api/v1/health tiap 10 menit, 06.00–22.00 WIB        ▼
                                          GitHub Actions: backup terenkripsi tiap hari 01.00 WIB
```

| File | Fungsi |
|---|---|
| [`apps/api/Dockerfile`](../apps/api/Dockerfile) | Image produksi. Saat start: `prisma migrate deploy` lalu API |
| [`.dockerignore`](../.dockerignore) | `.env`, `node_modules`, aplikasi mobile, dan test tidak ikut ke image |
| [`render.yaml`](../render.yaml) | Blueprint Render: region, paket, health check, environment |
| [`.github/workflows/backup-db.yml`](../.github/workflows/backup-db.yml) | Backup harian `pg_dump`, dienkripsi, disimpan 14 hari |

## Batas paket gratis yang perlu diingat

- **Render free** tidur setelah 15 menit tanpa request; request pertama setelahnya menunggu ±1 menit. Ping cron-job.org di jam operasional mencegahnya. Kuota 750 jam/bulan cukup untuk satu layanan menyala terus.
- **Supabase free**: database 500 MB, server selalu menyala (tidak ada kuota jam). Proyek **dijeda bila 7 hari tanpa aktivitas** — backup harian ikut menyentuh database, jadi ini tercegah selama workflow backup berjalan. Tidak ada backup otomatis di paket free, karena itu ada workflow backup.
- **Migrasi saat start** aman karena hanya ada satu instance. Kalau nanti di-scale ke lebih dari satu instance, pindahkan `prisma migrate deploy` ke langkah terpisah (lihat [06-backend-structure.md](06-backend-structure.md)).

> **Repo ini publik.** Jangan pernah commit `.env`, connection string, atau secret apa pun. Semua secret hanya diisi di dashboard Render dan GitHub Secrets. Pertimbangkan menjadikan repo privat (gratis di GitHub; Render tetap bisa men-deploy repo privat).

---

## Langkah 1 — Supabase: buat database

1. Buka **supabase.com** › *Start your project* › login (bisa dengan GitHub).
2. *New project*:
   - **Name**: `laundry`
   - **Database Password**: klik *Generate a password*, lalu **simpan** di password manager. Password ini tidak bisa dilihat lagi.
   - **Region**: *Southeast Asia (Singapore)*
   - Paket: **Free**
3. Tunggu ±2 menit sampai proyek siap.
4. Klik tombol **Connect** (atas halaman) › tab **Connection String** › pilih **Session pooler**.
   - Jangan pakai *Direct connection*: di paket free hanya IPv6, sedangkan Render hanya IPv4.
   - Bentuknya: `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`
5. Ganti `[YOUR-PASSWORD]` dengan password dari langkah 2. Inilah **`DATABASE_URL`**. Simpan, dipakai di langkah 2 dan 4.

Tabel tidak perlu dibuat manual — migrasi berjalan otomatis saat API pertama kali start.

## Langkah 2 — Render: deploy API

Prasyarat: semua perubahan sudah di-push ke branch `main` di GitHub (Render men-deploy dari GitHub).

Produksi saat ini: **`https://laundry-xsvc.onrender.com`** (layanan dibuat manual).

> **Akun:** daftar Render dengan **email/Google pribadi**, bukan "Sign in with GitHub" — kalau email GitHub adalah email kantor, Render bisa memaksa login SSO kantor. Hubungkan GitHub belakangan hanya untuk akses repo.
>
> **Jalur manual, bukan Blueprint:** jalur Blueprint meminta kartu kredit; Web Service manual dengan instance **Free** tidak. `render.yaml` tetap di repo sebagai catatan konfigurasi, tapi tidak dipakai.

1. Dashboard › **New +** › **Web Service** › *Build and deploy from a Git repository* › pilih repo `laundry` (izinkan akses repo itu saja).
2. Isi:

   | Kolom | Isi |
   |---|---|
   | Language | **Docker** |
   | Branch | `main` |
   | Region | **Singapore** |
   | Root Directory | *(kosong)* |
   | Instance Type | **Free** |
   | *Advanced* › Dockerfile Path | `./apps/api/Dockerfile` |
   | *Advanced* › Docker Build Context Directory | `.` |
   | *Advanced* › Health Check Path | `/api/v1/health/ready` |

3. **Environment Variables** (bisa tempel sekaligus lewat *Add from .env*):

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `APP_TIMEZONE` | `Asia/Jakarta` |
   | `DATABASE_URL` | connection string Session Pooler (port **5432**) dari langkah 1 |
   | `JWT_ACCESS_SECRET` | acak ≥ 32 karakter |
   | `JWT_REFRESH_SECRET` | acak ≥ 32 karakter, berbeda |

   Buat secret acak: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` (jalankan dua kali). **Jangan pernah diganti** setelah dipakai — semua pengguna akan ter-logout.
4. **Deploy Web Service**. Build pertama ±5–10 menit. Tanda berhasil di tab *Logs*:
   ```
   All migrations have been successfully applied.
   Nest application successfully started
   ```
5. Cek: `https://<url-render>/api/v1/health/ready` → `{"status":"ok","database":"ok"}`.
6. Opsional, *Settings* › **Build Filters** › Included Paths: `apps/api/**`, `packages/shared/**`, `package.json`, `package-lock.json` — supaya perubahan yang hanya menyentuh aplikasi mobile tidak memicu deploy API.

Setiap push ke `main` otomatis di-deploy ulang. Kalau deploy baru gagal health check, versi lama tetap jalan.

## Langkah 3 — cron-job.org: cegah API tidur

1. Buka **cron-job.org** › daftar gratis › *Create cronjob*.
2. **URL**: `https://<url-render>/api/v1/health` (endpoint ini tidak menyentuh database).
3. **Execution schedule**: *Custom* › setiap **10 menit**, jam **6–22**.
4. Di pengaturan jadwal, pilih zona waktu **Asia/Jakarta**.
5. *Create*. Setelah beberapa menit, riwayat eksekusi harus menunjukkan status **200**.

## Langkah 4 — GitHub: backup harian

1. Buat kata sandi enkripsi backup yang panjang (mis. dari password manager) dan **simpan di tempat aman** — tanpa ini backup tidak bisa dibuka.
2. Repo di GitHub › **Settings** › **Secrets and variables** › **Actions** › *New repository secret*:
   - `DATABASE_URL` = connection string Session Pooler (sama dengan langkah 1)
   - `BACKUP_PASSPHRASE` = kata sandi enkripsi dari poin 1
3. Tab **Actions** › *Backup database* › **Run workflow** untuk uji sekali. Harus hijau, dan di halaman run ada artifact `db-backup-…`.

Selanjutnya berjalan otomatis tiap hari pukul 01.00 WIB.

**Memulihkan backup** (mis. ke proyek Supabase baru):

```bash
gpg --decrypt backup.dump.gpg > backup.dump
docker run --rm -i postgres:18-alpine pg_restore --clean --if-exists --no-owner \
  -d "<DATABASE_URL tujuan tanpa ?query>" < backup.dump
```

## Langkah 5 — Akun pemilik pertama

Database produksi mulai kosong. Daftar lewat layar **Daftar Usaha** di aplikasi setelah aplikasi diarahkan ke URL Render (tahap EAS Build), atau langsung lewat API:

```bash
curl -X POST https://<url-render>/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"organizationName":"Nama Laundry","name":"Nama Anda","email":"anda@contoh.id","password":"minimal-8-karakter"}'
```

Usaha baru otomatis mendapat layanan default dan pilihan biaya karyawan (10.000 / 12.500 / 15.000).

## Langkah 6 — Aplikasi Android (EAS Build)

APK dibuat di server Expo (gratis: 15 build Android/bulan) dan dipasang langsung di HP — tidak lewat Play Store.

| File | Fungsi |
|---|---|
| [`apps/mobile/eas.json`](../apps/mobile/eas.json) | Profil `preview` & `production` (APK, distribusi internal) dengan `EXPO_PUBLIC_API_URL` produksi |
| `apps/mobile/package.json` › `eas-build-post-install` | Membangun `@laundry/shared` di server EAS (folder `dist`-nya tidak ada di git) |

Alamat API **ditanam saat build** dari `env` di `eas.json` — `.env` lokal (IP laptop) tidak ikut terunggah. Kalau URL Render berubah, ubah `eas.json` lalu build ulang.

Sekali saja:

1. Buat akun di **expo.dev** (pakai email pribadi).
2. Dari folder `apps/mobile`:
   ```bash
   npx eas-cli login
   npx eas-cli init        # menautkan proyek; menulis extra.eas.projectId ke app.json
   ```
   Commit perubahan `app.json` yang dibuat `eas init`.

Setiap kali build:

```bash
cd apps/mobile
npx eas-cli build --platform android --profile production
```

Pertama kali, jawab **Yes** saat ditanya membuat Android keystore baru (disimpan aman oleh Expo — jangan dihapus, APK berikutnya harus ditandatangani dengan keystore yang sama agar bisa meng-update tanpa uninstall). Build ±10–20 menit (antrean gratis). Di akhir muncul **link dan QR code**: buka di HP › unduh APK › pasang (izinkan "Instal dari sumber tidak dikenal").

`production` menaikkan `versionCode` otomatis, jadi APK baru bisa dipasang menimpa yang lama tanpa kehilangan data login.

---

## Uji lokal image produksi

```bash
docker build -f apps/api/Dockerfile -t laundry-api:local .
docker run --rm -p 3999:10000 -e PORT=10000 -e NODE_ENV=production \
  -e DATABASE_URL="postgresql://laundry:laundry@host.docker.internal:5433/<db-kosong>?schema=public" \
  -e JWT_ACCESS_SECRET=<min-32-karakter> -e JWT_REFRESH_SECRET=<min-32-karakter> \
  laundry-api:local
# http://localhost:3999/api/v1/health/ready
```

## Masalah yang sering muncul

| Gejala | Penyebab & solusi |
|---|---|
| Log: `Can't reach database server` | `DATABASE_URL` memakai *Direct connection* (IPv6). Ganti ke **Session pooler**. |
| Log: `password authentication failed` | Password salah, atau `[YOUR-PASSWORD]` belum diganti. Reset password di Supabase › Project Settings › Database. |
| Aplikasi lambat ±1 menit di pagi hari | API tidur; cek cron-job.org berjalan dan URL-nya benar. |
| Supabase: proyek *paused* | 7 hari tanpa aktivitas. *Restore* dari dashboard Supabase; cek workflow backup tetap berjalan. |
| Workflow backup: `server version mismatch` | Server lebih baru dari `pg_dump`. Naikkan tag image `postgres:<versi>-alpine` di workflow. |
