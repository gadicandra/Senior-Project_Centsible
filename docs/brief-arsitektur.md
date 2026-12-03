---
title: Ringkasan Arsitektur
---

# Brief Arsitektur Centsible

Ringkasan arsitektur repo ini untuk dibaca cepat: komponen, lapisan kode, dan alur setiap API/aksi.
Detail keputusan desain ada di [`arsitektur.md`](arsitektur.md); skema dan RLS di [`database.md`](database.md).

---

## 1. Gambaran besar

```mermaid
flowchart LR
  U[Pengguna<br/>Browser / PWA] -- HTTPS --> C[Caddy<br/>reverse proxy + TLS]
  subgraph VM[Azure VM · Docker Compose]
    C --> N[Next.js 16<br/>halaman · API · server action]
  end
  N -- gpt-4.1-mini / whisper --> F[Azure Foundry]
  N -- Auth --> SA[Supabase Auth]
  N -- Prisma + withRls --> DB[(Supabase Postgres<br/>RLS)]
  G[GitHub Actions<br/>Senin 06.00 WIB] -- Bearer CRON_SECRET --> N
```

| Komponen | Peran | Kenapa |
|---|---|---|
| **Caddy** | Satu-satunya pintu masuk (80/443), HTTPS Let's Encrypt otomatis | Tanpa konfigurasi sertifikat manual |
| **Next.js 16** (App Router) | UI (React 19) + API Route Handler + Server Action dalam satu proses | Kunci AI dan DB hanya ada di server |
| **Azure Foundry** | `parse` = gpt-4.1-mini (kalimat → JSON), `stt` = whisper (suara → teks) | Paham slang, murah, kuota mahasiswa |
| **Supabase** | Auth (email + Google) dan Postgres | RLS bawaan Postgres untuk isolasi data |
| **GitHub Actions** | Cron ringkasan mingguan, CI (lint, typecheck, test, build) | Azure for Students tidak mendukung Container Apps Jobs |

---

## 2. Lapisan kode

```
src/
├─ proxy.ts                 ① Gerbang setiap request: segarkan sesi, arahkan ke /login bila perlu
├─ app/
│  ├─ (auth)/               halaman login, register, reset & update password
│  ├─ (app)/                halaman utama: / (beranda), transaksi, anggaran, ringkasan, pengaturan, akun
│  ├─ auth/callback|confirm ② Route OAuth Google & konfirmasi email
│  └─ api/                  ③ Route Handler (JSON): ai/parse, ai/transcribe, sync, export, cron/weekly, health
├─ server/
│  ├─ actions/              ④ Server Action (form): transaksi, anggaran, pengaturan, auth
│  ├─ services/             ⑤ Logika bisnis + query (semua lewat withRls / asService)
│  ├─ ai/                   ⑥ Provider AI, prompt, normalisasi, draft token, transkripsi
│  ├─ db/                   ⑦ Prisma client, withRls(), asService(), mapping error Postgres
│  └─ auth/                 sesi (getClaims), cek origin/CSRF
├─ lib/                     ⑧ Kode murni & bisa dites: skema Zod, uang, tanggal, anggaran, anomali, CSV, outbox
└─ components/              UI per fitur (ai-input, transaksi, anggaran, ringkasan, …)
prisma/                     skema + migrasi SQL (tabel, RLS, grant, fungsi kuota)
public/sw.js                Service Worker (PWA)
deploy/vm/                  compose.yaml + Caddyfile untuk Azure VM
```

**Aturan alur:** `components` → `actions` / `fetch(/api/…)` → `services` → `db` (withRls). `lib/` tidak boleh mengimpor `server/`.

---

## 3. Keamanan: tiga gerbang yang dilewati setiap request

```mermaid
flowchart LR
  R[Request] --> P{proxy.ts<br/>ada sesi?}
  P -- tidak, halaman --> L[redirect /login]
  P -- tidak, /api --> E[401 JSON]
  P -- ya --> H{Route / Action<br/>getClaims + cek Origin}
  H -- gagal --> X[401 / 403]
  H -- lolos --> W[withRls(claims)]
  W --> D[(Postgres: SET ROLE authenticated<br/>+ request.jwt.claims → policy RLS)]
```

1. **`proxy.ts`**: menyegarkan cookie sesi Supabase di setiap request. Halaman tanpa sesi diarahkan ke `/login?next=…`; API tanpa sesi dijawab **401 JSON** (bukan redirect HTML).
2. **Route/Action**: tetap memanggil `getClaims()` sendiri (proxy bukan satu-satunya pengaman). Route Handler yang menulis data juga mengecek **Origin sama host** (`isSameOriginRequest`) sebagai perlindungan CSRF; Server Action sudah punya cek bawaan Next.
3. **`withRls(claims, fn)`**: setiap query pengguna berjalan dalam satu transaksi Postgres yang `set local role authenticated` + menyetel klaim JWT. **Policy RLS** di database yang memutuskan baris mana yang terlihat. Role aplikasi `centsible_app` tidak punya hak tabel langsung, jadi query yang lupa memakai `withRls` **gagal**, bukan bocor.

Job terjadwal memakai `asService()` (role `service_role`) dan wajib memfilter `userId` secara eksplisit.

---

## 4. Alur setiap API dan aksi

### 4.1 `POST /api/ai/parse`: kalimat → usulan transaksi
Dipanggil dari `components/ai-input/ai-capture.tsx`. **Tidak pernah menyimpan transaksi.**

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as /api/ai/parse
  participant S as services/ai-parse
  participant DB as Postgres (RLS)
  participant AI as Azure Foundry
  B->>R: { text: "beli bensin gocap kemarin" }
  R->>R: Origin? sesi? JSON? ≤4 KB? skema Zod (1–500 char)
  R->>S: parseTransactionText(claims, text)
  S->>DB: kategori & dompet aktif, zona waktu, consume_ai_quota('parse')
  S->>AI: prompt + daftar kategori/dompet (deadline 8 dtk)
  AI-->>S: JSON { amount, type, category, wallet, date, confidence }
  S->>S: normalize(): cek ulang nominal dari teks, cocokkan kategori/dompet, hitung "kemarin"
  S->>S: signDraft(): token HMAC berisi hasil AI (berlaku 30 menit)
  S-->>B: { proposal, flags, draft }  → kartu konfirmasi
```

| Langkah | Detail |
|---|---|
| Validasi request | 403 origin beda · 401 tanpa sesi · 415 bukan JSON · 413 > 4 KB · 400 skema |
| Kuota | `consume_ai_quota()` di Postgres; habis → **429** + `prefill` untuk form manual |
| Cek silang | `extractAmounts()` membaca nominal dari teks asli (gocap, 25rb, 1,5jt). Beda dengan AI → `flags.amount = "mismatch"` dan pilihan nominal |
| Confidence < 0,2 | **422** `ai_not_understood` |
| AI gagal | 503 sibuk/tidak tersedia · 504 timeout · 502 output tidak valid. Selalu disertai `prefill` dari kode deterministik, jadi pengguna bisa lanjut lewat form manual |

### 4.2 Server Action `saveAiTransaction`: menyimpan dari kartu konfirmasi
`server/actions/transactions.ts` → `services/transactions.createTransactionFromAi`

1. `requireClaims()` → validasi form dengan **skema yang sama** dengan form manual (`transactionSchema`).
2. `verifyDraft()`: token HMAC harus valid, milik pengguna yang sama, dan belum kedaluwarsa. Metadata AI (teks asli, hasil AI, confidence, model) **hanya** diambil dari token, tidak dari field form, jadi browser tidak bisa memalsukannya.
3. Dalam **satu transaksi RLS**: insert `transactions` (`source='text'`) + insert `ai_extractions` (hasil AI + **selisih koreksi pengguna**). Gagal salah satu → keduanya batal.
4. `revalidatePath("/", "/transaksi", "/pengaturan")` supaya saldo dan ringkasan langsung berubah.

### 4.3 `POST /api/ai/transcribe`: suara → teks
Dipanggil dari `components/ai-input/voice-button.tsx` (multipart, field `audio`).

```
Origin + sesi → STT terkonfigurasi? → ukuran ≤ 2 MB & tipe audio/* → consume_ai_quota('transcribe')
→ Whisper (Azure, rute per-deployment) → teks (maks 300 char) → { ok, text }
```
Teks hasilnya dimasukkan ke kolom input lalu dikirim ke **`/api/ai/parse`** seperti ketikan, jadi tetap berakhir di kartu konfirmasi. **Audio tidak disimpan dan tidak dicatat.** Teks kosong → 422 "Suara tidak terdengar jelas".

### 4.4 Server Action `saveTransaction` / `removeTransaction`: form manual
`requireClaims()` → `transactionSchema(today)` → `createTransaction` / `updateTransaction` / `deleteTransaction` lewat `withRls`. Dompet & kategori dicek masih aktif dan milik pengguna. Nominal disimpan sebagai `BigInt` rupiah utuh.

### 4.5 `POST /api/sync`: antrean form manual
Dipanggil `components/offline/offline-sync.tsx` saat halaman dimuat / event `online`. Body maksimal 50 item `{ clientId, values }`.
- Tiap item divalidasi ulang dengan skema form, lalu `createTransaction(claims, input, clientId)`.
- `clientId` UNIQUE → kirim ulang item yang sama tidak membuat transaksi dobel (`done`).
- Item tidak valid → `rejected` + pesan; error DB → berhenti, sisanya dicoba lagi nanti.

### 4.6 `GET /api/export`: unduh CSV
Sesi → filter sama dengan halaman Transaksi (`from`, `to`, `type`, `categoryId`, `walletId`) → `exportTransactions` → `toCsv()` (UTF-8 + BOM, penangkal *formula injection*) → file `centsible-transaksi-….csv`.

### 4.7 `GET /api/cron/weekly`: ringkasan mingguan
Dipanggil GitHub Actions (`.github/workflows/weekly-summary.yml`) dengan header `Authorization: Bearer CRON_SECRET` (dibandingkan *timing-safe*).

```
asService: pengguna dengan transaksi 40 hari terakhir
  untuk tiap pengguna:
    minggu lalu (Senin–Minggu, zona waktu pengguna)
    sudah ada insight dedupe_key "weekly_summary:<tanggal>"? → lewati (idempoten)
    statistik dihitung kode (total, kategori teratas, anggaran)
    summarizeWeek(stats) → AI merangkai kalimat + 1 saran   (gagal → templateSummary)
    insert insights(kind='weekly_summary')
```
Angka selalu dari kode; AI hanya merangkai kalimat. Panggilan AI di luar transaksi DB supaya koneksi tidak tertahan.

### 4.8 `GET /api/health`
Status sederhana `{ status: "ok", time }` untuk healthcheck Docker Compose dan pemantauan.

### 4.9 Auth
| Alur | Jalur |
|---|---|
| Email + password | Server Action `signIn` / `signUp` → Supabase Auth → cookie sesi |
| Google | `signInWithGoogle` → Google → **`/auth/callback`** tukar `code` PKCE jadi sesi |
| Konfirmasi email / reset | Link email → **`/auth/confirm`** (verifikasi OTP) → `/update-password` |
| Keluar / hapus akun | `signOut`, `deleteAccount` (data ikut terhapus berantai) |

Redirect memakai `requestOrigin()` yang membaca `X-Forwarded-Host/Proto`, karena di balik Caddy URL request berisi `0.0.0.0:3000`.

### 4.10 Server Action lain
| Action | Service | Catatan |
|---|---|---|
| `saveBudget`, `removeBudget` | `services/budgets` | Satu anggaran per kategori per periode (mingguan/bulanan) |
| `saveWallet`, `makeDefaultWallet`, `archiveWallet`, `removeWallet` | `services/wallets` | Dompet utama tidak bisa dihapus; dompet yang sudah dipakai transaksi hanya bisa diarsipkan |
| `saveCategory`, `archiveCategory`, `removeCategory` | `services/categories` | Kategori yang sudah dipakai transaksi hanya bisa diarsipkan; minimal satu kategori aktif per jenis |

---

## 5. Alur baca (halaman)

Halaman di `app/(app)` adalah **Server Component**: memanggil service langsung (tanpa API), hasilnya dirender di server.

| Halaman | Service | Logika di `lib/` |
|---|---|---|
| `/` Beranda | `getSummary`, `getBudgetOverview`, `getAnomalies`, insight terbaru | `summary.ts` |
| `/transaksi` | `listTransactions(filter)` (paginasi) | `schemas/transaction.ts` |
| `/anggaran` | `getBudgetOverview` | `budget.ts`: **≥ 80% → Hampir habis, ≥ 100% → Melebihi** |
| `/ringkasan` | `getSummary(month)` | `summary.ts`: total, per kategori, tren harian |
| Peringatan | `getAnomalies` | `anomaly.ts`: minggu ini vs **8 minggu sebelumnya**, median + MAD (nominal & frekuensi) |

---

## 6. Data

| Tabel | Isi | Catatan |
|---|---|---|
| `users` | profil, `timezone` | dibuat trigger saat daftar |
| `wallets` | tunai/bank/e-wallet, saldo awal | saldo = saldo awal + transaksi (view) |
| `categories` | pemasukan / pengeluaran | kategori bawaan untuk mahasiswa |
| `transactions` | nominal `BigInt`, tanggal, `source` (text/voice/manual), `client_id` | `client_id` UNIQUE untuk sync |
| `ai_extractions` | teks asli, hasil AI, koreksi pengguna, confidence, model, latensi | bahan ukur akurasi AI |
| `budgets` | batas per kategori per periode | |
| `insights` | ringkasan mingguan (`dedupe_key`) | idempoten |
| `ai_usage_daily` | pemakaian AI per hari | hanya diubah lewat `consume_ai_quota()` |

Semua tabel punya **RLS**: pengguna hanya bisa membaca/menulis barisnya sendiri.

---

## 7. Deploy dan operasional

```
Laptop: docker build → docker save | ssh centsible-vm docker load
VM:     docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env up -d --no-build
```
- `compose.yaml`: service `app` (Next.js, healthcheck `/api/health`) + `caddy` (DOMAIN, ACME_EMAIL).
- Secret (`.env`): kunci Supabase, `DATABASE_URL`, kunci Azure Foundry, `AI_DRAFT_SECRET`, `CRON_SECRET`.
- CI (`.github/workflows/main.yml`): lint → typecheck → test + coverage → build di setiap PR.
- Langkah lengkap dan masalah yang pernah terjadi: [`migrasi-azure.md`](migrasi-azure.md).

---

## 8. Batas dan angka penting

| Hal | Nilai | Sumber |
|---|---|---|
| Panjang kalimat UI / body API | 300 karakter / 4 KB | `lib/ai/limits.ts` |
| Deadline panggilan AI | 8 detik | `AI_DEADLINE_MS` |
| Ambang "tidak paham" | confidence < 0,2 | `NOT_UNDERSTOOD_CONFIDENCE` |
| Masa berlaku draft token | 30 menit | `DRAFT_TTL_SECONDS` |
| Rekaman suara | ≤ 2 MB (±30 dtk) | `api/ai/transcribe` |
| Item per sync | 50 | `api/sync` |
| Kuota AI harian | `AI_DAILY_LIMIT` (env) | `consume_ai_quota()` |
