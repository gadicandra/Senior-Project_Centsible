---
title: Migrasi ke Azure (Fase 2)
---

# Migrasi ke Azure (Fase 2): seluruh aplikasi di Azure

Target migrasi ini adalah **Tingkat B**: aplikasi Next.js, AI Parse (LLM), dan AI STT berjalan di Azure. Supabase tetap menjadi database dan auth.

> **Hosting yang dipilih: Azure VM + Docker Compose (bagian 5A).** Container Apps (5.6–5.7 / 6.6–6.7) tetap didokumentasikan sebagai alternatif, tetapi di Azure for Students environment-nya dipaksa Express (tanpa jobs, tanpa managed identity, ACR Tasks diblokir). VM lebih sederhana: satu mesin, `docker compose`, HTTPS otomatis lewat Caddy.

Migrasi dilakukan dalam **dua tahap** dengan langkah yang sama, hanya nilainya berbeda:

| Tahap | Langganan | Tujuan |
|---|---|---|
| **Tahap 1: uji coba** | **Azure for Students** (pribadi) | Membuktikan semua langkah berjalan, memakai Supabase **dev** |
| **Tahap 2: produksi** | **DTETI-LabIT** (departemen) | Menjalankan aplikasi untuk pengguna, memakai Supabase **production** |

Setiap tahap bisa dikerjakan lewat salah satu dari dua alur yang hasilnya sama:
- **[Alur Portal](#5-alur-portal-web)**: browser, https://portal.azure.com dan https://ai.azure.com
- **[Alur CLI](#6-alur-azure-cli)**: Azure CLI, bisa disalin sebagai skrip

> **Kode aplikasi tidak perlu diubah.** Model AI di-deploy di **Microsoft Foundry resource**, yang menyediakan endpoint Azure OpenAI **API v1** yang kompatibel dengan OpenAI (`https://<resource>.openai.azure.com/openai/v1/`), dan Centsible sudah memakai jalur `openai-compatible` untuk AI teks dan Whisper. Yang ditambahkan hanya berkas Docker (bagian 3). Jangan isi `AI_TEXT_PROVIDER=azure`; nilai itu dicadangkan untuk login tanpa kunci dan belum diimplementasikan.

## Daftar isi

1. [Hasil pengecekan langganan Azure](#1-hasil-pengecekan-langganan-azure)
2. [Arsitektur & keputusan](#2-arsitektur--keputusan)
3. [Persiapan repo (sekali)](#3-persiapan-repo-sekali)
4. [Nilai per tahap](#4-nilai-per-tahap)
5. [Alur Portal (web)](#5-alur-portal-web)
   - [5A. Hosting di VM (disarankan)](#5a-hosting-di-vm-disarankan)
6. [Alur Azure CLI](#6-alur-azure-cli)
7. [Uji coba setelah deploy](#7-uji-coba-setelah-deploy)
8. [Pindah ke produksi (Tahap 2) & cutover dari Vercel](#8-pindah-ke-produksi-tahap-2--cutover-dari-vercel)
9. [Update versi aplikasi](#9-update-versi-aplikasi)
10. [Biaya & pengaman](#10-biaya--pengaman)
11. [Masalah umum](#11-masalah-umum)
12. [Rollback & bersih-bersih](#12-rollback--bersih-bersih)
13. [Sumber & verifikasi](#13-sumber--verifikasi)

---

## 1. Hasil pengecekan langganan Azure

Dicek dengan Azure CLI 2.93.0 pada **27 November 2026**. Akun kampus terhubung ke dua langganan di dua tenant berbeda.

### 1.1 Azure for Students (Tahap 1)

| Cek | Hasil |
|---|---|
| Status | Enabled; akun = pemilik langganan (boleh membuat *role assignment*) |
| Kredit | ±US$100, dipotong oleh semua pemakaian. Kalau habis, resource dihentikan (tidak ditagih) |
| Policy region | **Dibatasi** ke `indonesiacentral`, `centralindia`, `eastasia`, `japaneast`, `uaenorth`. Region lain ditolak `RequestDisallowedByPolicy` |
| Resource provider | Saat dicek pertama, keempat provider (`Microsoft.CognitiveServices`, `Microsoft.App`, `Microsoft.ContainerRegistry`, `Microsoft.OperationalInsights`) **NotRegistered**; daftarkan dulu (gratis) |
| Resource lain | RG `passgo-rg`: App Service plan **B1** + 2 web app (`indonesiacentral`). B1 memotong kredit tiap bulan; hapus kalau tidak dipakai |
| Quota tier | **Free Tier** (dicek 28 Nov 2026). Tidak bisa mengajukan tambah kuota |

| Region yang diizinkan | `gpt-4.1-mini` (parse) | Model STT |
|---|---|---|
| `japaneast` | ✅ Standard, Global Standard | ❌ (`whisper` terdaftar tanpa SKU) |
| **`uaenorth`** | ✅ Global Standard | ✅ `whisper` Standard; `gpt-4o-mini-transcribe`, `gpt-4o-transcribe`, `gpt-transcribe` Global Standard |
| `eastasia`, `centralindia` | Hanya Provisioned (mahal) | ❌ |
| `indonesiacentral` | Azure OpenAI tidak tersedia | ❌ |

**Kuota nyata di `uaenorth`** (`az cognitiveservices usage list`, satuan ribu token/menit, 28 Nov 2026):

| Kuota | Limit | Dipakai untuk |
|---|---|---|
| `GlobalStandard.gpt4.1-mini` | **200** | ✅ deployment `parse` |
| `GlobalStandard.gpt-4o-transcribe` | **400** | ✅ deployment `stt` |
| `Standard.whisper` | 3 | cadangan `stt` |
| `GlobalStandard.gpt-5-mini` | 500 | tidak (model *reasoning*, butuh ubah kode) |
| `GlobalStandard.gpt-4o-mini-transcribe`, `gpt-transcribe`, `gpt-4o-mini`, `gpt-5.4-mini` | **0** | ❌ tidak bisa di-deploy |

> Model tersedia di region (bagian atas) **belum tentu** ada kuotanya di langganan. Selalu cek kuota sebelum memilih model.

### 1.2 DTETI-LabIT (Tahap 2)

| Cek | Hasil |
|---|---|
| Status | Enabled |
| Akses akun | Hanya di resource group **`Resource_Group_25-27`** (lokasi RG `japanwest`). Di dalam RG semua aksi boleh, **kecuali** membuat/menghapus *role assignment* dan menghapus RG itu sendiri. Tidak ada izin level langganan |
| Isi RG | Kosong |
| Resource provider | Keempat provider di atas **sudah Registered** |
| Policy region | Tidak ada, semua region boleh |
| Quota tier & kuota | **Tidak bisa dibaca** (butuh izin level langganan); ketahuan saat deploy |

| Region | `gpt-4.1-mini` | Model STT |
|---|---|---|
| `japaneast` | ✅ Standard, Global Standard | ❌ |
| `southeastasia` | ✅ Global Standard | ❌ |
| `japanwest` | ❌ | ❌ |
| **`southindia`** | ✅ Standard, Global Standard | ✅ `whisper` Standard; `gpt-4o-mini-transcribe`, `gpt-4o-transcribe`, `gpt-transcribe` Global Standard |
| `eastus2`, `swedencentral` | ✅ | ✅ |

### 1.3 Catatan dari dokumentasi Microsoft

- **Kredit ≠ kuota.** Kredit membayar pemakaian; kuota (token per menit) membatasi berapa banyak yang boleh di-deploy per model per region. Kuota 0 → deploy gagal (`InsufficientQuota`) walaupun kredit masih ada. Nama kuota di CLI tanpa tanda hubung setelah `gpt`, mis. `OpenAI.GlobalStandard.gpt4.1-mini`.
- Langganan berbasis kredit bisa berada di **quota tier "Free tier" (Tier 0)**. Tabel Tier 0 mencantumkan `gpt-4.1-mini` Global Standard 200K TPM; Tier 0 **tidak bisa** mengajukan tambah kuota.
- Model Claude di Foundry tidak tersedia untuk langganan *student/credit-based* (Centsible tidak memakainya di Azure).
- Jadwal pensiun: `whisper 001` 26 Feb 2027 · `gpt-4o-transcribe 2025-03-20` 26 Feb 2027 · `gpt-4.1-mini 2025-04-14` 14 Apr 2027 · `gpt-4o-mini-transcribe 2025-12-15` 15 Jun 2027 · `gpt-transcribe 2026-07-28` 1 Feb 2028.

---

## 2. Arsitektur & keputusan

```
Browser ─► Container App "centsible" (japaneast) ──► Supabase (Tokyo)
                 │
                 └──► Foundry resource (uaenorth / southindia), endpoint …openai.azure.com/openai/v1/
                        ├─ deployment "parse"  (gpt-4.1-mini)       ◄── juga dipakai ringkasan mingguan
                        └─ deployment "stt"    (gpt-4o-transcribe)

GitHub Actions "Ringkasan mingguan" (cron 0 23 * * 0 UTC = Senin 06:00 WIB) ─► https://<centsible>/api/cron/weekly
Container Registry "centsibleacr…" ─► image centsible:<tag>
```

| Keputusan | Pilihan | Alasan |
|---|---|---|
| Jenis resource AI | **Foundry resource** (`kind: AIServices`) + satu *project* | Tipe utama Microsoft untuk resource baru. Tetap punya endpoint `https://<nama>.openai.azure.com/openai/v1/`, jadi env Centsible sama. Azure OpenAI resource biasa (`kind: OpenAI`) masih jalan, tetapi hanya bisa dibuka di Foundry *(classic)*, bukan portal Foundry baru |
| Hosting aplikasi | **Azure VM** (Ubuntu 24.04, B2ats v2 / B1s) + **Docker Compose** + **Caddy** (HTTPS Let's Encrypt) di `japaneast`. Alternatif: Container Apps | Kendali penuh, tanpa batasan Express. B1s/B2ats v2 termasuk layanan gratis 750 jam/bulan selama 12 bulan untuk akun yang berhak. Image dibangun langsung di VM, jadi **ACR tidak perlu** |
| Hosting (alternatif) | **Azure Container Apps**, environment **standar (workload profiles, plan Consumption)** di `japaneast`, **bukan Express** | Satu region dengan Supabase; aplikasi sangat sering bolak-balik ke database |
| Region Azure OpenAI | Tahap 1 **`uaenorth`**, Tahap 2 **`southindia`** | Satu-satunya region yang (diizinkan dan) punya model parse **dan** STT, jadi cukup satu resource dan satu kunci. Tambahan latensi ±100–200 ms, jauh di bawah timeout 8 detik |
| Model parse | **`gpt-4.1-mini` 2025-04-14**, Global Standard | Bukan model *reasoning*, jadi `temperature`/`max_tokens` di kode tetap valid; mendukung *structured outputs* |
| Model STT | **`gpt-4o-transcribe` 2025-03-20**, Global Standard (cadangan `whisper` Standard) | Satu-satunya model transkripsi GPT yang **punya kuota** di Free Tier (400K TPM; `gpt-4o-mini-transcribe` = 0). Lebih akurat dari Whisper untuk bahasa campuran, dan menerima `language`, `prompt`, `response_format` yang sama, jadi kode tidak berubah |
| Build image | **`docker build` di laptop + `docker push`** ke ACR (utama); `az acr build` hanya bila ACR Tasks diizinkan | Azure for Students menolak ACR Tasks (`TasksOperationsNotAllowed`, dicek 28 Nov 2026). Push biasa tidak memakai ACR Tasks |
| Tarik image dari ACR | Tahap 1: **managed identity** (`--registry-identity system`) di alur CLI, admin user di alur Portal · Tahap 2: **admin user ACR** | Managed identity butuh *role assignment* `AcrPull`, yang tidak boleh dibuat di DTETI-LabIT |
| Rahasia | **Container Apps secrets** + `secretref:` | Nilai rahasia tidak tampil di konfigurasi. Key Vault bisa ditambahkan nanti |
| Autentikasi ke Foundry | **API key** (KEY 1) untuk sekarang; target berikutnya **keyless (Entra ID + managed identity)** | Kode Centsible baru mendukung API key. Keyless butuh perubahan kode dan *role assignment*; lihat bagian 2.1 |
| Observabilitas | Satu **Log Analytics workspace** untuk Foundry (diagnostic settings) dan Container Apps | Semua log permintaan AI dan aplikasi bisa dicari di satu tempat |
| Tipe environment | Diminta **workload profiles** lewat CLI; di Azure for Students hasilnya tetap diperlakukan sebagai **Express** | Express tidak mendukung Container Apps jobs, Azure Monitor logging, system-assigned identity, dan custom domain. Aplikasi web tetap jalan normal |
| Cron | **GitHub Actions `schedule`** (`.github/workflows/weekly-summary.yml`) yang memanggil `/api/cron/weekly` dengan `CRON_SECRET` | Container Apps Job ditolak di environment Express (`ExpressEnvironmentResourceNotSupported`). GitHub Actions gratis, ada di repo, bisa dijalankan manual. Endpoint idempoten, jadi jadwal yang terlambat beberapa menit tidak masalah |

### 2.1 Best practice Foundry yang diterapkan

Diringkas dari dokumentasi Microsoft Foundry. Kolom terakhir menjelaskan apa yang dilakukan di tutorial ini.

| Praktik | Diterapkan? | Di tutorial |
|---|---|---|
| Pakai **Foundry resource** (`kind: AIServices`) + **project**, bukan Azure OpenAI resource lama | ✅ | 5.2 / 6.2 |
| Aktifkan **managed identity** di resource (`--assign-identity`) | ✅ | 6.2; wajib untuk project management |
| Satu resource per lingkungan, nama dan **tag** jelas (`app`, `env`) | ✅ | Tabel 4; T1 dan T2 terpisah |
| Deployment dengan **TPM rate limit** kecil (bukan kuota penuh) | ✅ | 5.4–5.5 / 6.4–6.5 |
| **Guardrails** (content filter) bawaan `DefaultV2` dibiarkan aktif | ✅ | Jangan dimatikan saat deploy |
| **Diagnostic settings** → Log Analytics (log permintaan + metrik) | ✅ | 5.3a / 6.3a |
| Kunci disimpan sebagai **secret**, tidak di kode/riwayat; **rotasi** KEY 1/KEY 2 | ✅ | Tabel 4, bagian 9 |
| **Budget alert** per resource group | ✅ | 5.9 / 6.9 |
| **Keyless auth** (Entra ID) lalu `disableLocalAuth=true` | ⏳ belum | Butuh perubahan kode + role *Cognitive Services OpenAI User*; di T2 role hanya bisa dibuat admin. Langkahnya di bawah |
| Private endpoint / tutup akses publik | ❌ tidak | Vercel dan Container Apps Consumption memanggil lewat internet publik |

**Rencana keyless (setelah migrasi stabil):**
1. Kode: di jalur `openai-compatible`, ganti `apiKey` dengan token dari `@azure/identity`:
   ```ts
   import { DefaultAzureCredential, getBearerTokenProvider } from "@azure/identity";
   const token = getBearerTokenProvider(new DefaultAzureCredential(), "https://cognitiveservices.azure.com/.default");
   const client = new OpenAI({ baseURL: AI_TEXT_BASE_URL, apiKey: token });
   ```
   Nilai `AI_TEXT_PROVIDER=azure` yang sudah dicadangkan di `src/server/env.ts` dipakai untuk mode ini.
2. Container App: `az containerapp identity assign -g $RG -n centsible --system-assigned`.
3. Role (T1 bisa sendiri; **T2 minta admin lab**):
   ```bash
   az role assignment create --role "Cognitive Services OpenAI User" \
     --assignee-object-id <principalId container app> --assignee-principal-type ServicePrincipal \
     --scope $(az cognitiveservices account show -g $RG -n $AI --query id -o tsv)
   ```
4. Setelah aplikasi terbukti jalan tanpa kunci: `az resource update --ids <id resource Foundry> --set properties.disableLocalAuth=true`, lalu hapus secret `ai-key`.

---

## 3. Persiapan repo (sekali)

Lakukan lewat PR biasa sebelum Tahap 1, lalu merge ke `main`.


**a. `next.config.ts`**: tambahkan `output: "standalone"` supaya image Docker kecil:
```ts
const nextConfig: NextConfig = {
  output: "standalone",
  async headers() { /* … tetap … */ },
};
```

**b. `Dockerfile`** di root repo (pola resmi Next.js *with-docker*, disesuaikan untuk pnpm + Prisma):
```dockerfile
ARG NODE_VERSION=22-slim

FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN corepack enable pnpm && pnpm install --frozen-lockfile

FROM node:${NODE_VERSION} AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* dibaca saat BUILD, jadi wajib diberikan sebagai build arg (bukan rahasia).
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
    NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN corepack enable pnpm && pnpm db:generate && pnpm build

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=builder --chown=node:node /app/public ./public
RUN mkdir .next && chown node:node .next
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

**c. `.dockerignore`**: jangan sampai rahasia ikut masuk image:
```
node_modules
.next
.git
.env*
!.env.example
.agents
coverage
eval/results
```

Cek di laptop dulu. Nilai `NEXT_PUBLIC_*` diambil langsung dari `.env.local`, jadi tidak ada yang perlu diketik ulang:
```bash
env_val() { grep -E "^$1=" .env.local | tail -1 | cut -d= -f2- | tr -d "\"'"; }

docker build -t centsible:local \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="$(env_val NEXT_PUBLIC_SUPABASE_URL)" \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$(env_val NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)" .

docker run --rm -p 3000:3000 --env-file .env.local centsible:local
```
Buka http://localhost:3000, lalu login dan catat satu transaksi.

> **Jangan menyalin `<…>` apa adanya.** Di seluruh tutorial, `<ref>`, `<inisial>`, `<KEY 1>`, dan sejenisnya adalah placeholder yang harus diganti **beserta tanda kurungnya**. Kalau tertinggal, bash membaca `<` sebagai redirect file (`bash: ref: No such file or directory`), build tidak jalan, lalu `docker run` gagal dengan `pull access denied for centsible`.
>
> `--env-file` Docker tidak membuang tanda kutip. Kalau nilai di `.env.local` ditulis `KEY="nilai"`, kutipnya ikut terbaca, jadi hapus kutipnya untuk tes ini. Di dalam container, `localhost` adalah container itu sendiri, jadi Speaches lokal (`AI_STT_BASE_URL=http://localhost:8000/v1`) tidak terjangkau. Untuk tes ini matikan STT (`-e AI_STT_ENABLED=false`) atau pakai `http://host.docker.internal:8000/v1` dengan tambahan `--add-host=host.docker.internal:host-gateway`.

**d. `vercel.json`** tidak diubah dulu. Blok `crons` baru dihapus saat cutover (bagian 8), supaya Vercel tetap jalan selama uji coba.

---

## 4. Nilai per tahap

Nama Foundry resource dipakai sebagai subdomain (`<nama>.openai.azure.com`) sehingga harus **unik global, lintas langganan**. Karena itu T1 dan T2 memakai nama berbeda. Ganti `<angka>` dengan angka acak untuk nama ACR.

| Nilai | Tahap 1: Azure for Students | Tahap 2: DTETI-LabIT |
|---|---|---|
| Langganan | `Azure for Students` | `DTETI-LabIT` |
| Resource group | `rg-centsible` (**buat baru**, Japan East) | `Resource_Group_25-27` (**sudah ada**, jangan buat baru) |
| Daftarkan resource provider | **Ya** (langkah 5.1 / 6.1) | Tidak perlu |
| Foundry resource | `centsible` di **UAE North** (**sudah dibuat**, endpoint `https://centsible.openai.azure.com/`) | `centsible-ai-ga-prod` di **South India** |
| Tag resource | `app=centsible env=trial` | `app=centsible env=prod` |
| Log Analytics workspace | `law-centsible` (Japan East) | `law-centsible` (Japan East) |
| Foundry project | `centsible` | `centsible` |
| Container Registry | `centsibletrial<angka>` (Japan East, Basic) | `centsibleacr<angka>` (Japan East, Basic) |
| Container Apps environment | `cae-centsible` (Japan East) | `cae-centsible` (Japan East) |
| Container App | `centsible` | `centsible` |
| Cron | GitHub Actions, variable `APP_URL` = URL T1 | GitHub Actions, variable `APP_URL` = URL T2 |
| Supabase | Project **dev** | Project **production** |
| Min replicas aplikasi | `0` (hemat kredit; permintaan pertama ±beberapa detik) | `1` (tanpa *cold start*) |

**Env aplikasi** (sama untuk kedua tahap, nilainya dari tabel di atas dan dari Supabase):

| Env | Nilai | Rahasia (secret) |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` (juga build arg) | |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (juga build arg) | |
| `DATABASE_URL` | Connection string Supabase (pooler) | ✅ `database-url` |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` | ✅ `supabase-secret` |
| `AI_TEXT_PROVIDER` | `openai-compatible` | |
| `AI_TEXT_BASE_URL` | `https://<nama-foundry-resource>.openai.azure.com/openai/v1/` | |
| `AI_TEXT_MODEL` | `parse` (nama **deployment**) | |
| `AI_TEXT_API_KEY` | KEY 1 Foundry resource | ✅ `ai-key` |
| `AI_STT_ENABLED` | `true` | |
| `AI_STT_BASE_URL` | sama dengan `AI_TEXT_BASE_URL` | |
| `AI_STT_MODEL` | `stt` (nama **deployment**) | |
| `AI_STT_API_KEY` | KEY 1 Foundry resource | ✅ `ai-key` |
| `AI_STT_API_VERSION` | `2024-10-21` (**wajib untuk Azure**; kosongkan untuk Speaches lokal) | |
| `AI_DRAFT_SECRET` | acak ≥ 32 karakter (`openssl rand -base64 32`) | ✅ `draft-secret` |
| `AI_PARSE_DAILY_LIMIT` | `100` | |
| `CRON_SECRET` | acak ≥ 16 karakter (`openssl rand -hex 24`) | ✅ `cron-secret` |

`DIRECT_URL` tidak dibutuhkan saat runtime (hanya untuk `prisma migrate` dari laptop).

---

## 5. Alur Portal (web)

Ikuti dari atas ke bawah. Langkah bertanda **[T1]** hanya untuk Tahap 1, **[T2]** hanya untuk Tahap 2.

### 5.1 Pilih langganan & siapkan

1. Buka https://portal.azure.com, login dengan akun `@365.ugm.ac.id`.
2. ⚙️ **Settings → Directories + subscriptions** → pilih direktori langganan tahap ini.
3. **[T1] Daftarkan resource provider:** cari **Subscriptions** → *Azure for Students* → **Settings → Resource providers** → cari dan **Register** satu per satu: `Microsoft.CognitiveServices`, `Microsoft.App`, `Microsoft.ContainerRegistry`, `Microsoft.OperationalInsights`. Tunggu status *Registered*.
4. **[T1] Buat resource group:** **Resource groups → Create** → `rg-centsible`, Region **Japan East** → **Review + create → Create**.
5. **[T2]** Pastikan **Resource groups** menampilkan `Resource_Group_25-27`.

### 5.2 Foundry resource & project

1. Buka https://ai.azure.com (Microsoft Foundry) dan pastikan toggle **New Foundry** menyala.
2. **Create new** (atau dari pemilih project di kiri atas: **Create new project**):
   - Project name: `centsible`
   - **Advanced options:** Subscription dan Resource group dari tabel 4 · Foundry resource: **Create new** → nama dari tabel 4 · Region: **UAE North** [T1] / **South India** [T2]
3. **Create**, tunggu ±1–2 menit. Foundry membuat *resource* dan *project* sekaligus.
   - Lalu di Portal Azure → resource Foundry → **Tags** → tambahkan `app=centsible` dan `env=trial` [T1] / `env=prod` [T2].
   - Cek **Identity** → *System assigned* = **On** (dibuat otomatis untuk project; nyalakan kalau Off).
4. Ambil kunci: Portal Azure → resource Foundry (tipe *Foundry*) → **Resource Management → Keys and Endpoint**. Catat **KEY 1** (rahasia: simpan di password manager, jangan di-commit, jangan ditempel di chat).
   - Di halaman yang sama ada beberapa endpoint. Yang dipakai Centsible adalah tab **OpenAI** / **Azure OpenAI**: `https://<nama>.openai.azure.com/`. Base URL = endpoint itu + `openai/v1/`.

> Alternatif lewat Portal Azure: cari **Microsoft Foundry → Create** (bukan "Azure OpenAI"). Isian sama: resource group, region, nama, lalu buat project di tab berikutnya.
>
> **Sudah terlanjur membuat Azure OpenAI resource?** Tidak perlu dihapus. Portal Azure → resource → **Overview** → banner *"Want to try the latest industry models and Agents?"* → **Get Started** → konfirmasi. Tipe resource berubah menjadi Foundry; endpoint dan kunci tetap. Setelah itu buat project lewat https://ai.azure.com.

### 5.3 Cek kuota

1. Di Foundry, buka halaman **Quota** (letaknya di menu manajemen/*Operate*; nama menu bisa sedikit berbeda antar versi portal).
2. Halaman ini awalnya menampilkan **"No deployments available"** karena hanya menunjukkan kuota yang sedang dipakai. Nyalakan **Show all**.
3. Filter region resource, lalu cari `gpt-4.1-mini` dan `gpt-4o-transcribe` (Global Standard). Limit harus > 0.
4. Kalau STT 0, pakai `whisper` (Standard). Kalau keduanya 0, pakai region lain (T2: `eastus2`/`swedencentral`).
5. Tombol **Request quota** tidak berlaku untuk langganan **Free Tier** (T1).

### 5.3a Log Analytics & diagnostic settings

1. Cari **Log Analytics workspaces → Create** → resource group dari tabel 4, Name `law-centsible`, Region **Japan East** → Create.
2. Resource Foundry → **Monitoring → Diagnostic settings → Add diagnostic setting**:
   - Name `to-law` · Logs: centang **allLogs** · Metrics: **AllMetrics**
   - Destination: **Send to Log Analytics workspace** → `law-centsible` → **Save**.
3. Workspace ini dipakai environment Container Apps di 5.7 c (CLI).

### 5.4 Deploy AI Parse (LLM)

1. Foundry → **Model catalog** → cari **`gpt-4.1-mini`** → **Deploy → Custom settings**:
   - **Deployment name:** `parse` · **Deployment type:** Global Standard · **Model version:** `2025-04-14`
   - **Tokens per Minute Rate Limit:** 50K (T1 boleh 10K)
   - **Guardrails:** biarkan bawaan (**DefaultV2**)
2. **Deploy**. Kalau kuota tidak cukup, turunkan TPM.
3. Uji di **Playground** dengan deployment `parse`: ketik "Balas: ok".

### 5.5 Deploy AI STT

1. **Model catalog** → **`gpt-4o-transcribe`** → **Deploy → Custom settings**:
   - **Deployment name:** `stt` · **Deployment type:** Global Standard · **Version:** `2025-03-20` · TPM kecil (mis. 10K)
2. Gagal karena kuota → deploy **`whisper`** (Deployment type **Standard**) dengan nama sama `stt`.
3. Uji dengan curl di [7.1](#71-uji-ai-langsung).

### 5A. Hosting di VM (disarankan)

Berkas siap pakai di repo: `deploy/vm/compose.yaml` (app + Caddy), `deploy/vm/Caddyfile`, `deploy/vm/cloud-init.yaml` (Docker + swap + update keamanan otomatis). Langkah 5.6–5.7 (ACR & Container App) **tidak dipakai** di jalur ini.

**5A.1 Daftarkan provider (T1, sekali)**
Portal → Subscriptions → *Azure for Students* → **Resource providers** → Register `Microsoft.Compute` dan `Microsoft.Network`. CLI:
```bash
az account set --subscription "Azure for Students"
az provider register -n Microsoft.Compute --wait
az provider register -n Microsoft.Network --wait
```

**5A.2 Buat VM**

*Portal:* **Virtual machines → Create → Azure virtual machine**
- Resource group `rg-centsible` · Name `vm-centsible` · Region **Japan East** · Image **Ubuntu Server 24.04 LTS (x64)**
- Size **Standard_B2ats_v2** (2 vCPU, 1 GiB, gratis 750 jam/bulan bila berhak) atau **Standard_B2s** (4 GiB, berbayar, lebih lega untuk build). Kalau kuota/ukuran tidak tersedia, pilih B-series lain yang muncul.
- Authentication **SSH public key** · Username `azureuser` · *Generate new key pair* (unduh `.pem`, simpan baik-baik)
- Inbound ports: **SSH (22)**, **HTTP (80)**, **HTTPS (443)**
- Tab **Advanced → Custom data**: tempel isi `deploy/vm/cloud-init.yaml`
- Tab **Networking**: Public IP baru (Standard). Formulir pembuatan VM **tidak** punya isian DNS name label; diatur setelah VM jadi (di bawah).
- Tag `app=centsible env=trial` → **Review + create**
- **Setelah VM jadi — DNS name label:** VM → **Properties** → di *Public IP address \ DNS name label* klik alamat IP → **Settings → Configuration** → **DNS name label** `centsible-ga` → **Save**. (Atau VM → **Overview** → *DNS name: Not configured* → **Configure**.) Domain jadi `centsible-ga.japaneast.cloudapp.azure.com`; label harus unik di region (huruf kecil, angka, `-`).

*CLI* (dari root repo):
```bash
az vm create -g rg-centsible -n vm-centsible -l japaneast \
  --image Ubuntu2404 --size Standard_B2ats_v2 \
  --admin-username azureuser --generate-ssh-keys \
  --public-ip-sku Standard --public-ip-address-dns-name centsible-ga \
  --custom-data deploy/vm/cloud-init.yaml \
  --tags app=centsible env=trial
az vm open-port -g rg-centsible -n vm-centsible --port 80,443 --priority 900
az vm show -d -g rg-centsible -n vm-centsible --query "{ip:publicIps, fqdn:fqdns}" -o table
```
Menambah/mengubah DNS label untuk VM yang sudah ada:
```bash
IP=$(az network nic show --ids $(az vm show -g rg-centsible -n vm-centsible --query "networkProfile.networkInterfaces[0].id" -o tsv) \
      --query "ipConfigurations[0].publicIPAddress.id" -o tsv)
az network public-ip update --ids "$IP" --dns-name centsible-ga
az network public-ip show --ids "$IP" --query dnsSettings.fqdn -o tsv
```
`--generate-ssh-keys` memakai/membuat `~/.ssh/id_rsa`. Port 22 dibuka otomatis; untuk lebih aman, batasi sumbernya ke IP kamu di NSG (Portal → VM → **Networking** → aturan SSH → *Source* = *My IP address*).

**5A.3 Siapkan aplikasi di VM**
```bash
ssh azureuser@centsible-ga.japaneast.cloudapp.azure.com      # portal: ssh -i ~/Downloads/<nama>_key.pem …
hostname                            # WAJIB "vm-centsible". Kalau nama laptop, kamu belum masuk VM
cloud-init status --wait            # tunggu Docker selesai terpasang (±3–5 menit)
docker version                      # kalau "permission denied", logout lalu ssh lagi
                                    # kalau "Command 'docker' not found": Custom data tidak terpakai → pasang manual (di bawah)

git clone https://github.com/gadicandra/Senior-Project_Centsible.git ~/centsible
cd ~/centsible
nano deploy/vm/.env                 # isi seperti contoh di bawah
chmod 600 deploy/vm/.env
```
**Docker belum ada?** (Custom data kosong saat membuat VM) Pasang manual, isinya sama dengan `cloud-init.yaml`:
```bash
sudo apt-get update && sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin unattended-upgrades
sudo usermod -aG docker azureuser
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
exit                                 # lalu ssh lagi supaya grup docker berlaku
```

Isi `deploy/vm/.env` (file ini di-ignore git, **jangan di-commit**):
```env
DOMAIN=centsible-ga.japaneast.cloudapp.azure.com
ACME_EMAIL=<email kamu>

NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
DATABASE_URL=<connection string pooler>
SUPABASE_SECRET_KEY=sb_secret_…

AI_TEXT_PROVIDER=openai-compatible
AI_TEXT_BASE_URL=https://centsible.openai.azure.com/openai/v1/
AI_TEXT_MODEL=parse
AI_TEXT_API_KEY=<KEY 1 Foundry>

AI_STT_ENABLED=true
AI_STT_BASE_URL=https://centsible.openai.azure.com/
AI_STT_MODEL=stt
AI_STT_API_KEY=<KEY 1 Foundry>
AI_STT_API_VERSION=2024-10-21

AI_DRAFT_SECRET=<openssl rand -base64 32>
AI_PARSE_DAILY_LIMIT=100
CRON_SECRET=<openssl rand -hex 24>
```
> Tulis nilai **tanpa tanda kutip** (Docker `env_file` tidak membuang kutip). `AI_STT_API_VERSION` wajib untuk Azure, karena rute audio v1 menjawab 404 (lihat Masalah umum).

**5A.4 Jalankan**
```bash
docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env up -d --build      # build pertama ±5–10 menit di B-series
docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env ps                 # app "healthy", caddy "running"
docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env logs -f caddy      # tunggu "certificate obtained successfully"
curl -s https://centsible-ga.japaneast.cloudapp.azure.com/api/health
```
Caddy meminta sertifikat Let's Encrypt otomatis begitu port 80/443 terbuka dan DNS label aktif.

**5A.5 Login & cron**
1. Supabase → **Authentication → URL Configuration → Redirect URLs** → tambahkan `https://centsible-ga.japaneast.cloudapp.azure.com/**`.
2. GitHub → variable `APP_URL` = `https://centsible-ga.japaneast.cloudapp.azure.com`, secret `CRON_SECRET` = nilai di `.env` VM (5.8).

**5A.6 Update versi**
```bash
ssh azureuser@centsible-ga.japaneast.cloudapp.azure.com
cd ~/centsible && git pull
docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env up -d --build
docker image prune -f
```

**5A.7 Hemat kredit:** `az vm deallocate -g rg-centsible -n vm-centsible` saat tidak dipakai (tidak ditagih compute; disk & IP statis tetap kecil), `az vm start …` untuk menyalakan lagi.

### 5.6 Container Registry & build image (alternatif Container Apps)

1. Cari **Container registries → Create** → resource group dari tabel 4, Registry name dari tabel 4, Location **Japan East**, Pricing plan **Basic** → **Review + create → Create**.
2. Buka registry → **Settings → Access keys** → aktifkan **Admin user**.
3. **Build di laptop lalu push** (jalan di semua langganan). Dari root repo, butuh Docker + Azure CLI:
   ```bash
   ACR=<nama-registry>                     # mis. centsibletrial1
   TAG=$(git rev-parse --short HEAD)
   env_val() { grep -E "^$1=" .env.local | tail -1 | cut -d= -f2- | tr -d "\"'"; }

   docker build -t $ACR.azurecr.io/centsible:$TAG \
     --build-arg NEXT_PUBLIC_SUPABASE_URL="$(env_val NEXT_PUBLIC_SUPABASE_URL)" \
     --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$(env_val NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)" .

   az acr login -n $ACR
   docker push $ACR.azurecr.io/centsible:$TAG
   ```
   Registry → **Repositories** harus berisi `centsible` dengan tag tersebut. Pastikan `.env.local` menunjuk Supabase yang sesuai tahap (dev untuk T1, production untuk T2), karena nilai `NEXT_PUBLIC_*` ikut tertanam di image.

> **Alternatif tanpa Docker lokal (hanya bila ACR Tasks diizinkan):** Cloud Shell → `az acr build -r <registry> -t centsible:v1 --build-arg … https://github.com/gadicandra/Senior-Project_Centsible.git#main`. Di Azure for Students perintah ini gagal dengan `TasksOperationsNotAllowed`.

### 5.7 Container App (aplikasi) — lewat CLI (alternatif)

Bagian ini sengaja memakai CLI (Cloud Shell atau terminal dari root repo), karena di Azure for Students portal membuat environment **Express** dan tidak menawarkan *Admin credentials* untuk ACR. Langkah lain (5.8 dst.) boleh tetap lewat portal.

**a. Variabel** — pilih blok sesuai tahap:
```bash
# [T1] Azure for Students
S="Azure for Students"; RG=rg-centsible; ENV=trial; MIN_REPLICAS=0
ACR=centsibletrial1; AI=centsible

# [T2] DTETI-LabIT
# S="DTETI-LabIT"; RG=Resource_Group_25-27; ENV=prod; MIN_REPLICAS=1
# ACR=<nama-registry-T2>; AI=centsible-ai-ga-prod

LOC=japaneast
AI_URL=https://$AI.openai.azure.com/openai/v1/
az account set --subscription "$S"
az account show --query name -o tsv               # WAJIB keluar nama langganan tahap ini

# Tag image diambil dari ACR (yang benar-benar sudah di-push), bukan dari HEAD git
TAG=$(az acr repository show-tags -n $ACR --repository centsible --orderby time_desc --top 1 -o tsv)
echo "TAG=$TAG"                                   # tidak boleh kosong
```
> Jalankan langkah a–e di **satu sesi terminal**. Kalau `$S` kosong (blok lain/terminal baru), perintah jatuh ke langganan default dan gagal dengan `AuthorizationFailed`.

**b. Nilai publik dari `.env.local`, rahasia diketik tanpa tampil di layar:**
```bash
env_val() { grep -E "^$1=" .env.local | tail -1 | cut -d= -f2- | tr -d "\"'"; }
SUPABASE_URL=$(env_val NEXT_PUBLIC_SUPABASE_URL)
SUPABASE_PUBLISHABLE=$(env_val NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)

read -rsp "DATABASE_URL: " DB_URL; echo
read -rsp "SUPABASE_SECRET_KEY: " SB_SECRET; echo
read -rsp "AI_DRAFT_SECRET (kosong = buat baru): " DRAFT; echo; DRAFT=${DRAFT:-$(openssl rand -base64 32)}
read -rsp "CRON_SECRET (kosong = buat baru): " CRON; echo; CRON=${CRON:-$(openssl rand -hex 24)}

AI_KEY=$(az cognitiveservices account keys list -g $RG -n $AI --query key1 -o tsv)
ACR_PASS=$(az acr credential show -n $ACR --query "passwords[0].value" -o tsv)
```
> `read -s` tidak menampilkan ketikan dan nilainya tidak masuk riwayat shell. Pastikan `.env.local` menunjuk Supabase yang sesuai tahap (dev untuk T1, production untuk T2). Kalau `CRON_SECRET` baru dibuat, simpan nilainya (`echo $CRON`) untuk 5.8.

**c. Environment standar (workload profiles), log ke Log Analytics:**
```bash
CID=$(az monitor log-analytics workspace show -g $RG -n law-centsible --query customerId -o tsv)
LKEY=$(az monitor log-analytics workspace get-shared-keys -g $RG -n law-centsible --query primarySharedKey -o tsv)

az containerapp env create -g $RG -n cae-centsible -l $LOC \
  --enable-workload-profiles true \
  --logs-destination log-analytics --logs-workspace-id $CID --logs-workspace-key $LKEY \
  --tags app=centsible env=$ENV

az containerapp env show -g $RG -n cae-centsible \
  --query "{state:properties.provisioningState, profiles:properties.workloadProfiles[].workloadProfileType, logs:properties.appLogsConfiguration.destination}"
```
Harus: `state` = `Succeeded`, `profiles` berisi `Consumption`, `logs` = `log-analytics`. Kalau `law-centsible` belum ada, buat dulu (6.3a).

**d. Container App:**
```bash
az containerapp create -g $RG -n centsible --environment cae-centsible \
  --image $ACR.azurecr.io/centsible:$TAG \
  --registry-server $ACR.azurecr.io --registry-username $ACR --registry-password "$ACR_PASS" \
  --workload-profile-name Consumption \
  --target-port 3000 --ingress external \
  --cpu 0.5 --memory 1Gi --min-replicas $MIN_REPLICAS --max-replicas 2 \
  --tags app=centsible env=$ENV \
  --secrets database-url="$DB_URL" supabase-secret="$SB_SECRET" ai-key="$AI_KEY" \
            draft-secret="$DRAFT" cron-secret="$CRON" \
  --env-vars \
     NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$SUPABASE_PUBLISHABLE \
     DATABASE_URL=secretref:database-url SUPABASE_SECRET_KEY=secretref:supabase-secret \
     AI_TEXT_PROVIDER=openai-compatible AI_TEXT_BASE_URL=$AI_URL AI_TEXT_MODEL=parse AI_TEXT_API_KEY=secretref:ai-key \
     AI_STT_ENABLED=true AI_STT_BASE_URL=$AI_URL AI_STT_MODEL=stt AI_STT_API_KEY=secretref:ai-key AI_STT_API_VERSION=2024-10-21 \
     AI_DRAFT_SECRET=secretref:draft-secret AI_PARSE_DAILY_LIMIT=100 CRON_SECRET=secretref:cron-secret

APP=https://$(az containerapp show -g $RG -n centsible --query properties.configuration.ingress.fqdn -o tsv)
echo $APP
az containerapp show -g $RG -n centsible --query "{state:properties.provisioningState, running:properties.runningStatus}"
curl -s $APP/api/health                            # {"status":"ok",...}
```

> **Model AI belum ter-deploy** (mis. masih menunggu support `715-123420`)? Ganti dua baris AI menjadi `AI_STT_ENABLED=false` dan hapus semua `AI_TEXT_*`. Aplikasi tetap jalan dengan form manual; env AI ditambahkan belakangan dengan `az containerapp update -g $RG -n centsible --set-env-vars …` (bagian 9).
>
> Registry memakai **username/password ACR** (admin user, 5.6 langkah 2), bukan managed identity: Express dan DTETI-LabIT menolak jalur managed identity.

**e. Bersihkan variabel rahasia dari shell:**
```bash
unset DB_URL SB_SECRET DRAFT CRON AI_KEY ACR_PASS LKEY
```

### 5.8 Cron ringkasan mingguan (GitHub Actions)

Container Apps Job **tidak bisa dipakai**: di Azure for Students environment diperlakukan sebagai Express dan pembuatan job ditolak (`ExpressEnvironmentResourceNotSupported`). Cron dipindah ke GitHub Actions; workflow-nya sudah ada di repo: `.github/workflows/weekly-summary.yml` (jadwal `0 23 * * 0` UTC = Senin 06:00 WIB, bisa juga dijalankan manual).

1. GitHub → repo → **Settings → Secrets and variables → Actions**:
   - Tab **Secrets → New repository secret**: `CRON_SECRET` = nilai yang **sama** dengan secret `cron-secret` di Container App (lihat di Container App → **Settings → Secrets**, atau `az containerapp secret show … --secret-name cron-secret --query value -o tsv`).
   - Tab **Variables → New repository variable**: `APP_URL` = **Application Url** Container App (Portal → Container Apps → `centsible` → **Overview**, atau hasil `echo $APP` di 5.7 d), tanpa `/` di akhir.
2. **Actions → Ringkasan mingguan → Run workflow** (branch `main`).
3. Run harus hijau dan log curl berisi JSON `{"users":…,"created":…,"ai":…}`. Kalau secret/variable belum diisi, run tetap hijau dengan notice *"dilewati"*.

> Jadwal GitHub Actions dievaluasi dalam UTC dan bisa terlambat beberapa menit saat antrean ramai. Workflow terjadwal di repo publik dinonaktifkan GitHub setelah **60 hari tanpa aktivitas repo**; aktifkan lagi dari tab Actions bila itu terjadi.

### 5.9 Supabase & budget

1. **Supabase** (project dev [T1] / production [T2]) → **Authentication → URL Configuration → Redirect URLs** → tambahkan `https://<Application Url>/**`.
2. **Budget:** Portal → **Cost Management → Budgets** → Scope = resource group dari tabel 4 → **Add** → US$20, Monthly → alert Actual 50%, 80%, 100% ke email kamu.

Lanjut ke [7. Uji coba setelah deploy](#7-uji-coba-setelah-deploy).

---

## 6. Alur Azure CLI

Bisa di terminal laptop (dari root repo) atau di Cloud Shell.

### 6.1 Login, langganan, variabel

```bash
az login                                   # T2: az login --tenant <tenant DTETI>
az account list --all -o table
az extension add --name containerapp --upgrade
```

**[T1] Azure for Students:**
```bash
az account set --subscription "Azure for Students"
for p in Microsoft.CognitiveServices Microsoft.App Microsoft.ContainerRegistry Microsoft.OperationalInsights; do
  az provider register -n $p --wait
done
RG=rg-centsible
az group create -n $RG -l japaneast
AI=centsible; AI_LOC=uaenorth; ENV=trial      # resource sudah dibuat lewat portal; lewati 6.2
ACR=centsibletrial$RANDOM
MIN_REPLICAS=0
```

**[T2] DTETI-LabIT:**
```bash
az account set --subscription "DTETI-LabIT"
RG=Resource_Group_25-27                    # sudah ada; jangan membuat RG baru
AI=centsible-ai-ga-prod; AI_LOC=southindia; ENV=prod
ACR=centsibleacr$RANDOM
MIN_REPLICAS=1
```

**Keduanya:**
```bash
APP_LOC=japaneast
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_PUBLISHABLE=sb_publishable_…
echo "ACR=$ACR"                            # catat, dipakai lagi saat update
```

### 6.2 Foundry resource & project

```bash
az cognitiveservices account create -g $RG -n $AI -l $AI_LOC \
  --kind AIServices --sku S0 --custom-domain $AI \
  --assign-identity --allow-project-management true \
  --tags app=centsible env=$ENV --yes
az cognitiveservices account project create -g $RG -n $AI --project-name centsible --location $AI_LOC

AI_KEY=$(az cognitiveservices account keys list -g $RG -n $AI --query key1 -o tsv)
AI_URL=https://$AI.openai.azure.com/openai/v1/
az cognitiveservices account show -g $RG -n $AI --query "properties.endpoints" -o json   # harus ada "OpenAI Language Model Instance API"
```

- `--kind AIServices` = Foundry resource. `--kind OpenAI` membuat Azure OpenAI resource lama (masih jalan, tapi tidak tampil di portal Foundry baru).
- `--assign-identity` **wajib** bila project management aktif; tanpanya pembuatan project gagal. Ini hanya menyalakan *system-assigned identity*, bukan membuat role assignment, jadi aman di DTETI-LabIT.
- `--allow-project-management` **tidak bisa diubah** setelah resource dibuat.
- Deployment model (6.4–6.5) berada di level **resource**, bukan project, jadi perintahnya tidak berubah.
- `az cognitiveservices account project` butuh Azure CLI **≥ 2.80.0** (`az version`, `az upgrade`).

### 6.3 Cek ketersediaan & kuota

```bash
az cognitiveservices model list -l $AI_LOC \
  --query "[?model.name=='gpt-4.1-mini' || model.name=='gpt-4o-transcribe' || model.name=='whisper'].{model:model.name, versi:model.version, sku:join(',', model.skus[].name)}" -o table

# T1 saja (T2 tidak punya izin level langganan):
az cognitiveservices usage list -l $AI_LOC \
  --query "[?contains(name.value,'gpt4.1-mini') || contains(name.value,'transcribe') || contains(name.value,'whisper')].{kuota:name.value, limit:limit}" -o table
```

### 6.3a Log Analytics & diagnostic settings

```bash
az monitor log-analytics workspace create -g $RG -n law-centsible -l $APP_LOC --tags app=centsible env=$ENV
LAW_ID=$(az monitor log-analytics workspace show -g $RG -n law-centsible --query id -o tsv)

az monitor diagnostic-settings create --name to-law \
  --resource $(az cognitiveservices account show -g $RG -n $AI --query id -o tsv) \
  --workspace $LAW_ID \
  --logs '[{"categoryGroup":"allLogs","enabled":true}]' \
  --metrics '[{"category":"AllMetrics","enabled":true}]'
```

Query di Log Analytics: `AzureDiagnostics | where ResourceProvider == "MICROSOFT.COGNITIVESERVICES"`.

### 6.4 Deploy AI Parse (LLM)

```bash
az cognitiveservices account deployment create -g $RG -n $AI \
  --deployment-name parse \
  --model-name gpt-4.1-mini --model-version 2025-04-14 --model-format OpenAI \
  --sku-name GlobalStandard --sku-capacity 50          # 50K TPM; InsufficientQuota → 10

curl -s ${AI_URL}chat/completions -H "Content-Type: application/json" -H "api-key: $AI_KEY" \
  -d '{"model":"parse","messages":[{"role":"user","content":"Balas: ok"}],"max_tokens":5}'
```

### 6.5 Deploy AI STT

```bash
az cognitiveservices account deployment create -g $RG -n $AI \
  --deployment-name stt \
  --model-name gpt-4o-transcribe --model-version 2025-03-20 --model-format OpenAI \
  --sku-name GlobalStandard --sku-capacity 10

# Cadangan kalau gagal karena kuota:
# az cognitiveservices account deployment create -g $RG -n $AI --deployment-name stt \
#   --model-name whisper --model-version 001 --model-format OpenAI --sku-name Standard --sku-capacity 1

az cognitiveservices account deployment list -g $RG -n $AI \
  --query "[].{nama:name, model:properties.model.name, status:properties.provisioningState}" -o table
```

### 6.6 Container Registry & build image

```bash
az acr create -g $RG -n $ACR -l $APP_LOC --sku Basic --admin-enabled true --tags app=centsible env=$ENV
TAG=$(git rev-parse --short HEAD)                 # dipakai untuk build ini; langkah berikut membaca tag dari ACR

# Build di laptop + push (jalan di semua langganan)
docker build -t $ACR.azurecr.io/centsible:$TAG \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$SUPABASE_PUBLISHABLE .
az acr login -n $ACR
docker push $ACR.azurecr.io/centsible:$TAG
az acr repository show-tags -n $ACR --repository centsible -o table
```

> Alternatif bila ACR Tasks diizinkan (bukan Azure for Students): `az acr build -r $ACR -t centsible:$TAG --build-arg … .`

### 6.7 Container Apps environment & aplikasi

```bash
LAW_CID=$(az monitor log-analytics workspace show -g $RG -n law-centsible --query customerId -o tsv)
LAW_KEY=$(az monitor log-analytics workspace get-shared-keys -g $RG -n law-centsible --query primarySharedKey -o tsv)
az containerapp env create -g $RG -n cae-centsible -l $APP_LOC \
  --enable-workload-profiles true \
  --logs-destination log-analytics --logs-workspace-id $LAW_CID --logs-workspace-key $LAW_KEY \
  --tags app=centsible env=$ENV
```

> Tulis `--logs-destination log-analytics` secara eksplisit: sejak Azure CLI 2.93 nilai bawaannya berubah ke `azure-monitor`. Jangan memakai `--environment-mode express` (tidak mendukung jobs).

Pilih cara menarik image:
```bash
# [T1] managed identity (tanpa password; butuh izin role assignment, kamu pemilik langganan)
PULL="--registry-server $ACR.azurecr.io --registry-identity system"

# [T2] admin user ACR (DTETI-LabIT tidak mengizinkan role assignment)
ACR_PASS=$(az acr credential show -n $ACR --query "passwords[0].value" -o tsv)
PULL="--registry-server $ACR.azurecr.io --registry-username $ACR --registry-password $ACR_PASS"
```

```bash
az containerapp create -g $RG -n centsible --environment cae-centsible \
  --image $ACR.azurecr.io/centsible:$TAG $PULL \
  --target-port 3000 --ingress external \
  --min-replicas $MIN_REPLICAS --max-replicas 2 --cpu 0.5 --memory 1Gi \
  --secrets \
     database-url='<DATABASE_URL>' supabase-secret='<SUPABASE_SECRET_KEY>' \
     ai-key="$AI_KEY" draft-secret='<AI_DRAFT_SECRET>' cron-secret='<CRON_SECRET>' \
  --env-vars \
     NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$SUPABASE_PUBLISHABLE \
     DATABASE_URL=secretref:database-url SUPABASE_SECRET_KEY=secretref:supabase-secret \
     AI_TEXT_PROVIDER=openai-compatible AI_TEXT_BASE_URL=$AI_URL AI_TEXT_MODEL=parse AI_TEXT_API_KEY=secretref:ai-key \
     AI_STT_ENABLED=true AI_STT_BASE_URL=$AI_URL AI_STT_MODEL=stt AI_STT_API_KEY=secretref:ai-key \
     AI_DRAFT_SECRET=secretref:draft-secret AI_PARSE_DAILY_LIMIT=100 CRON_SECRET=secretref:cron-secret

APP=https://$(az containerapp show -g $RG -n centsible --query properties.configuration.ingress.fqdn -o tsv)
echo $APP
```

> Tanda kutip tunggal `'…'` mencegah shell mengubah karakter khusus di rahasia. Perintah ini tersimpan di riwayat shell; jalankan `history -c` setelahnya kalau memakai laptop bersama.

### 6.8 Cron ringkasan mingguan (GitHub Actions)

Sama seperti 5.8, dengan GitHub CLI. `-R` membuat perintah jalan dari folder mana pun (tanpa itu `gh` gagal dengan *"not a git repository"* bila terminal di luar repo).
```bash
REPO=gadicandra/Senior-Project_Centsible
APP=https://$(az containerapp show -g $RG -n centsible --query properties.configuration.ingress.fqdn -o tsv)   # Application Url
CRON=$(az containerapp secret show -g $RG -n centsible --secret-name cron-secret --query value -o tsv)       # nilai yang sama dengan di app

gh secret set CRON_SECRET -R $REPO --body "$CRON"; unset CRON
gh variable set APP_URL -R $REPO --body "$APP"
gh workflow run weekly-summary.yml -R $REPO --ref main
sleep 15; gh run list -R $REPO --workflow weekly-summary.yml --limit 1
```
> **Application Url** juga terlihat di Portal: Container Apps → `centsible` → **Overview** (kanan atas).

### 6.9 Supabase & budget

1. Supabase → **Authentication → URL Configuration → Redirect URLs** → tambahkan `$APP/**` (dashboard; tidak ada perintah CLI Azure untuk ini).
2. Budget di scope resource group:
   ```bash
   az consumption budget create --resource-group $RG --budget-name centsible-20usd \
     --amount 20 --category cost --time-grain monthly \
     --start-date $(date +%Y-%m-01) --end-date $(date -d '+1 year' +%Y-%m-01)
   ```
   Alert email ditambahkan di Portal → Cost Management → Budgets → `centsible-20usd`.

---

## 7. Uji coba setelah deploy

### 7.1 Uji AI langsung

```bash
# Parse
curl -s ${AI_URL}chat/completions -H "Content-Type: application/json" -H "api-key: $AI_KEY" \
  -d '{"model":"parse","messages":[{"role":"user","content":"Balas: ok"}],"max_tokens":5}'

# STT (rekaman .webm/.mp3/.wav, maks 25 MB) → {"text":"..."}
# Rute per-deployment (rute v1 /openai/v1/audio/transcriptions menjawab 404 untuk gpt-4o-transcribe)
curl -s "https://$AI.openai.azure.com/openai/deployments/stt/audio/transcriptions?api-version=2024-10-21" -H "api-key: $AI_KEY" \
  -F file=@rekaman.webm -F language=id -F "prompt=gocap, ceban, goceng, 25rb, kos"
```

### 7.2 Uji aplikasi di URL Container App

1. Buka `https://<Application Url>`, daftar/login (Google dan email). Login gagal → cek Redirect URL Supabase.
2. **Parse:** tekan **+**, ketik *"bayar kos 850k senin lalu via bca"* → kartu konfirmasi Rp 850.000 · Kos → simpan.
3. **STT:** tekan mikrofon di HP, ucapkan *"makan siang dua puluh lima ribu"* → kartu Rp 25.000 · Makan.
4. **Form manual & offline:** catat satu transaksi dengan mode pesawat, lalu nyalakan lagi → tersinkron.
5. **Cron:** `curl -H "Authorization: Bearer <CRON_SECRET>" $APP/api/cron/weekly` → JSON berisi `"ai": 1` atau lebih bila ada transaksi minggu lalu.
6. **Log:** Portal → Container App → **Monitoring → Log stream**, atau
   ```bash
   az containerapp logs show -g $RG -n centsible --follow
   ```
   Tidak boleh ada `ai_fallback` dengan `code: "env"` maupun error 5xx.
7. **Akurasi (laptop):** arahkan `.env.local` ke Azure (env AI di tabel 4), jalankan `pnpm eval:ai`, lalu commit `eval/results/parse.md`. Target **≥ 85%** (sebelumnya 88,9% dengan Claude Haiku 4.5).

**Tahap 1 selesai** kalau 7.1–7.2 lulus. Catat masalah yang ditemui, lalu lanjut ke Tahap 2.

---

## 8. Pindah ke produksi (Tahap 2) & cutover dari Vercel

1. **Izin:** pastikan admin lab menyetujui pemakaian `Resource_Group_25-27` dan siapa yang menanggung biaya.
2. **Ulangi bagian 5 atau 6** dengan kolom **Tahap 2** di tabel 4 (Supabase **production**).
3. **Uji** seperti bagian 7 di URL Container App produksi.
4. **Cutover:**
   - Bagikan URL Container App produksi ke pengguna uji coba (#37).
   - **Matikan Vercel Cron** supaya hanya satu penjadwal yang aktif: PR yang menghapus blok `crons` dari `vercel.json`. Cron mingguan sekarang lewat GitHub Actions; ubah variable `APP_URL` ke URL produksi. Vercel boleh tetap hidup sebagai cadangan selama 1–2 minggu.
   - (Opsional) domain kustom: Container App → **Networking → Custom domains** → *Add custom domain* dengan sertifikat terkelola; tambahkan juga ke Redirect URL Supabase.
5. **Matikan Tahap 1** untuk menghemat kredit (bagian 12).
6. Tutup issue **#28** (suara) dan **#32** (ringkasan AI) dengan hasil uji.

---

## 9. Update versi aplikasi

Setiap ada perubahan di `main`:

**Portal:** build + push dari laptop seperti 5.6 langkah 3 → Container App → **Containers → Edit and deploy** → pilih tag baru → **Create**. Revisi baru menggantikan yang lama tanpa downtime.

**CLI:**
```bash
TAG=$(git rev-parse --short HEAD)
docker build -t $ACR.azurecr.io/centsible:$TAG \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$SUPABASE_PUBLISHABLE .
az acr login -n $ACR && docker push $ACR.azurecr.io/centsible:$TAG
az containerapp update -g $RG -n centsible --image $ACR.azurecr.io/centsible:$TAG
az containerapp revision list -g $RG -n centsible -o table
```

**Otomatis (opsional):** tambahkan job di `.github/workflows/main.yml` yang menjalankan `docker build` + `docker push` (runner GitHub sudah punya Docker) lalu `az containerapp update` setelah tes lulus di `main`, dengan login OIDC (`azure/login`). Di DTETI-LabIT, pembuatan *service principal/federated credential* untuk OIDC butuh bantuan admin.

---

### Rotasi kunci Foundry

Foundry punya dua kunci supaya rotasi tanpa downtime:
1. Ubah secret `ai-key` di Container App ke **KEY 2** (`az cognitiveservices account keys list … --query key2`), simpan → revisi baru.
2. `az cognitiveservices account keys regenerate -g $RG -n $AI --key-name key1`.
3. Rotasi berikutnya: kembali ke KEY 1, regenerate KEY 2. Lakukan juga segera bila kunci pernah bocor (mis. tertempel di chat/log).

---

## 10. Biaya & pengaman

| Item | Perkiraan (±10–20 pengguna) |
|---|---|
| `gpt-4.1-mini` (parse + ringkasan) | ±1–2 ribu token per kalimat; ratusan kalimat per hari tetap < ±US$1/hari |
| `gpt-4o-transcribe` | Per durasi audio; rekaman ≤ 30 detik → sangat kecil |
| Container Apps | Gratis per langganan per bulan: 180.000 vCPU-detik, 360.000 GiB-detik, 2 juta request. Aplikasi 0,5 vCPU min 1 replika melewati kuota gratis setelah ±4 hari; min 0 (T1) hampir gratis |
| Cron mingguan (GitHub Actions) | Gratis (repo publik) |
| ACR Basic | Beberapa dolar per bulan |
| Log Analytics (dibuat otomatis oleh environment) | Per GB log; kecil untuk trafik uji coba |

Angka di atas perkiraan; pantau **Cost Management → Cost analysis** (scope RG) setiap beberapa hari.

**Pengaman:** `AI_PARSE_DAILY_LIMIT=100` per pengguna per hari (parse + suara), TPM deployment kecil, budget alert US$20, dan matikan Tahap 1 setelah selesai.

---

## 11. Masalah umum

| Gejala | Penyebab | Solusi |
|---|---|---|
| Project gagal dibuat: *managed identity must be enabled* | Resource dibuat tanpa `--assign-identity` | `az cognitiveservices account identity assign -g $RG -n $AI`, lalu ulangi pembuatan project |
| Resource tidak muncul di portal Foundry baru | Yang dibuat Azure OpenAI resource (`kind: OpenAI`) | Upgrade lewat banner **Get Started** di Overview resource (5.2), atau buka lewat Foundry *(classic)* |
| **`715-123420`** *"Our system has detected this request as unusual activity…"* saat deploy model (T1, dialami 27 Nov 2026) | Proteksi otomatis akun/langganan baru; berlaku untuk **langganan**, bukan resource, jadi menghapus/membuat ulang resource tidak membantu | **Jangan coba berulang.** Buat tiket di Portal → **Help + support** (issue type *Subscription management*, gratis) dengan Tracking ID dan correlation ID dari **Activity log**. Sambil menunggu, kerjakan langkah non-AI (ACR, Container App) dengan `AI_STT_ENABLED=false` dan `AI_TEXT_PROVIDER` kosong |
| Mikrofon: *"Input suara sedang tidak tersedia"*; curl ke `/openai/v1/audio/transcriptions` → **404 `DeploymentNotFound`** padahal deployment `stt` *Succeeded* (28 Nov 2026) | Rute audio **v1** belum melayani deployment `gpt-4o-transcribe`; rute per-deployment jalan (`/openai/deployments/stt/audio/transcriptions?api-version=2024-10-21` → 200). Nama model sebagai `model` juga 404 | Set `AI_STT_API_VERSION=2024-10-21`; `transcribe.ts` lalu memakai `AzureOpenAI` (rute per-deployment). `AI_STT_BASE_URL` boleh tetap `…/openai/v1/` (hanya origin yang dipakai) |
| `ServiceModelDeprecating` saat deploy `gpt-4o-mini 2024-07-18` | Versi model sudah tidak menerima deployment baru | Pakai `gpt-4.1-mini 2025-04-14` |
| Deploy STT gagal `InsufficientQuota` untuk `gpt-4o-mini-transcribe` | Kuota 0 di Free Tier | Pakai `gpt-4o-transcribe` (400K) atau `whisper` (3K); cek `az cognitiveservices usage list` |
| Halaman **Quota** Foundry: *"No deployments available"* | Default hanya menampilkan kuota yang sedang dipakai | Nyalakan **Show all** |
| **`TasksOperationsNotAllowed`** *"ACR Tasks requests for the registry … are not permitted"* saat `az acr build` (T1, 28 Nov 2026) | ACR Tasks diblokir untuk langganan (umum di langganan kredit/gratis) | Build di laptop + `docker push` (5.6 / 6.6). Tidak perlu tiket support |
| **`ExpressAzureMonitorLogDestNotSupported`** *"Azure Monitor Log Destination is not supported for environment … on express environments"* (T1, 28 Nov 2026) | Environment dibuat sebagai **Express** dengan tujuan log Azure Monitor. Express juga tidak mendukung Container Apps jobs | Hapus environment yang gagal (Resource group → Deployments untuk detail; Container Apps Environments → Delete), lalu buat ulang dengan tipe **Workload profiles** + log **Log Analytics** (5.7 / 6.7) |
| **`ExpressEnvironmentManagedIdentityNotSupported`** *"Environment-level managed identity is not supported for environment … on express environments"* (T1, 28 Nov 2026) | Portal membuat environment **Express**, dan registry diatur dengan Authentication *Managed identity* (`identity: system-environment`) | Buat environment dan app lewat CLI (5.7), registry dengan username/password ACR |
| Opsi Authentication **Admin credentials** tidak muncul di tab Container | Portal hanya menawarkan managed identity untuk sumber *Azure Container Registry* | Buat app lewat CLI (5.7) dengan `--registry-username/--registry-password` |
| Dialog environment menampilkan tab *Workload profiles* tetapi hasilnya Express | Perilaku portal di langganan Azure for Students | Cek `az containerapp env show … --query properties.workloadProfiles`; bila gagal/Express, buat environment lewat CLI (5.7 c) |
| `AuthorizationFailed … listKeys/action … /subscriptions/2528cc63-…/resourceGroups/rg-centsible/…` dan *"centsibletrial1 … could not be found in subscription 'DTETI-LabIT'"* (28 Nov 2026) | Perintah T1 berjalan di langganan default **DTETI-LabIT**; `az account set` tidak ikut dijalankan atau `$S` kosong di terminal baru | Jalankan 5.7 a di sesi yang sama dan pastikan `az account show` = *Azure for Students*; atau `az account set --subscription "Azure for Students"` sekali |
| `BuildFailed: The container image '<acr>.azurecr.io/centsible:<tag>' was not found in the registry` lalu `{"error":"The app is provisioning…"}` (28 Nov 2026) | Tag dari `git rev-parse HEAD` berbeda dengan tag yang di-push (HEAD maju setelah `git pull`) | `az containerapp update -g $RG -n centsible --image <acr>.azurecr.io/centsible:<tag-yang-ada>`; cek tag dengan `az acr repository show-tags -n <acr> --repository centsible -o table`. Ambil `TAG` dari ACR (5.7 a) |
| CLI membuat environment dengan log `azure-monitor` padahal tidak diminta | Default `--logs-destination` berubah sejak Azure CLI 2.93 | Tulis `--logs-destination log-analytics` secara eksplisit |
| Perintah `az` ke resource T1 menghasilkan `AuthorizationFailed` di scope `/subscriptions/2528cc63-…` | CLI sedang menunjuk langganan **DTETI-LabIT** (default berpindah setelah `az login --tenant`) | `az account set --subscription "Azure for Students"` atau tambahkan `--subscription` di setiap perintah |
| `bash: ref: No such file or directory` lalu `pull access denied for centsible` | Placeholder `<ref>` ikut tersalin; bash membacanya sebagai redirect | Ganti semua `<…>` beserta kurungnya, atau pakai `env_val` dari `.env.local` (bagian 3) |
| VM: Caddy terus *"trying to solve challenge"*, lalu pindah ke ZeroSSL; dari internet port 80/443 *Connection refused* (29 Nov 2026) | `docker compose` dijalankan **di laptop**, bukan di VM (ssh gagal/terlewat). DNS menunjuk VM yang belum menjalankan apa pun | Di laptop: `docker compose -p vm down`. Masuk VM dengan kunci yang benar, pastikan `hostname` = `vm-centsible`, lalu ulangi 5A.3–5A.4 |
| `ssh: Permission denied (publickey)` | VM dibuat dengan kunci `.pem` dari portal, bukan `~/.ssh/id_*` | `ssh -i <file>.pem …`, atau ganti kunci: `az vm user update -g rg-centsible -n vm-centsible --username azureuser --ssh-key-value "$(cat ~/.ssh/id_ed25519.pub)"` |
| `docker compose … down`: *"required variable … is missing a value"* | Compose memvalidasi variabel walau hanya mematikan | Tambahkan `--env-file deploy/vm/.env`, atau `docker compose -p vm down` |
| VM: *"Command 'docker' not found"* walau `cloud-init status` = `done` | `cloud-init.yaml` tidak ditempel di **Advanced → Custom data** saat membuat VM | Pasang Docker manual (5A.3, blok *Docker belum ada?*) |
| VM: `docker: permission denied` | Grup `docker` baru berlaku setelah login ulang | `exit`, lalu `ssh` lagi |
| VM: build berhenti / `Killed` saat `pnpm build` | RAM 1 GiB habis | Pastikan swap 2 GB aktif (`swapon --show`; dari cloud-init), atau pakai Standard_B2s |
| VM: Caddy gagal sertifikat (`challenge failed`, timeout) | Port 80/443 belum dibuka, atau DNS label belum diatur | `az vm open-port … --port 80,443`; cek `nslookup <domain>` mengarah ke IP VM |
| Portal: isian **DNS name label** tidak ada di formulir *Create VM* | Portal tidak membuat FQDN saat pembuatan VM | Setelah VM jadi: VM → **Properties** → klik Public IP → **Configuration** → DNS name label (5A.2) |
| VM: login Google kembali ke Vercel | Redirect URL Supabase belum berisi domain VM | 5A.5 langkah 1 |
| `RequestDisallowedByPolicy` (T1) | Region di luar daftar policy Students | Pakai `japaneast` / `uaenorth` |
| `MissingSubscriptionRegistration` (T1) | Resource provider belum terdaftar | 5.1 langkah 3 / 6.1 |
| `AuthorizationFailed` di level langganan (T2) | Akses DTETI-LabIT hanya di RG | Selalu pakai `-g Resource_Group_25-27`; jangan buat RG baru |
| Gagal membuat *role assignment* / `--registry-identity system` (T2) | Akun tidak boleh membuat role assignment | Pakai admin user ACR (6.7 [T2]) |
| `InsufficientQuota` saat deploy model | Kuota model di region itu kurang/0 | Turunkan TPM; STT pakai `whisper` Standard; atau region lain |
| `docker build` / `az acr build` gagal di `pnpm install` | `pnpm-lock.yaml` tidak sinkron | `pnpm install` di laptop, commit lockfile |
| Container App *Activating* lalu gagal; log `Cannot find module` | Dockerfile/`output: "standalone"` belum ter-merge | Cek bagian 3 sudah di `main`, build ulang |
| Halaman kosong / Supabase error di browser | `NEXT_PUBLIC_*` tidak diberikan saat **build** | Build ulang image dengan `--build-arg` lalu push |
| Login gagal / redirect ke Vercel | Redirect URL Supabase belum ditambahkan | 5.9 / 6.9 |
| Kalimat selalu ke form manual, log `ai_fallback` `code: "env"` | Env AI belum ada/salah ejaan | Cek env di Container App, simpan → revisi baru |
| 404 `DeploymentNotFound` | Env berisi nama model | Isi **nama deployment** (`parse`, `stt`) |
| 400 `unsupported_parameter` (`max_tokens`/`temperature`) | Deployment memakai model *reasoning* (`gpt-5*`, `o*`) | Pakai `gpt-4.1-mini`. Kalau harus GPT-5: di `src/server/ai/providers/openai-compatible.ts` dan `src/server/ai/weekly.ts` ganti `max_tokens` → `max_completion_tokens` (±2000), hapus `temperature`, tambah `reasoning_effort` (`"minimal"` untuk `gpt-5-mini`, `"none"` untuk 5.1+), lalu `pnpm eval:ai` |
| 401 dari AI | Kunci salah / secret `ai-key` kosong | Perbarui secret, lalu restart revisi |
| 429 | TPM deployment habis | Naikkan rate limit (Foundry → Deployments → Edit) atau tunggu 1 menit |
| Workflow *Ringkasan mingguan* merah: `curl: (22) … 401` | `CRON_SECRET` di GitHub beda dengan secret `cron-secret` di Container App | Samakan nilainya (`gh secret set CRON_SECRET`) |
| Workflow merah: `Could not resolve host` / 404 | Variable `APP_URL` salah | Isi URL Container App tanpa `/` di akhir |
| `gh secret set …`: *"failed to run git: fatal: not a git repository"* | Terminal tidak berada di folder repo | Tambahkan `-R gadicandra/Senior-Project_Centsible`, atau `cd` ke repo dulu |
| **`ExpressEnvironmentResourceNotSupported`** *"'Job' resources are not supported on express environments"* (T1, 28 Nov 2026) | Environment dibuat dengan `--enable-workload-profiles true` dan menampilkan profil Consumption, tetapi langganan tetap memperlakukannya sebagai **Express** | Jangan pakai Container Apps Job; cron lewat GitHub Actions (5.8 / 6.8) |
| Permintaan pertama lambat (T1) | Min replicas 0 (*cold start*) | Wajar untuk uji coba; T2 memakai min 1 |
| Resource berhenti mendadak (T1) | Kredit Students habis | Cek saldo di https://www.microsoftazuresponsorships.com/balance |

---

## 12. Rollback & bersih-bersih

- **Rollback aplikasi:** arahkan pengguna kembali ke URL Vercel, kembalikan blok `crons` di `vercel.json`, dan nonaktifkan workflow *Ringkasan mingguan* (Actions → … → **Disable workflow**) supaya tidak memanggil URL Azure. Data pengguna tetap di Supabase, jadi tidak ada yang hilang.
- **Rollback versi di Container Apps:** Container App → **Revisions and replicas** → aktifkan revisi lama, atau `az containerapp update --image …:<tag-lama>`.
- **VM:** `az vm delete -g rg-centsible -n vm-centsible --yes`, lalu hapus disk, NIC, IP publik, dan NSG yang tersisa (`az resource list -g rg-centsible -o table`). Atau hapus seluruh `rg-centsible`.
- **Hapus Tahap 1 (Azure for Students):**
  - Portal: Resource groups → `rg-centsible` → **Delete resource group**.
  - CLI: `az group delete -n rg-centsible --yes`, lalu `az cognitiveservices account purge -g rg-centsible -n <nama> -l uaenorth` kalau nama Foundry resource ingin dipakai lagi (resource yang dihapus masuk *soft-delete* 48 jam).
- **Hapus Tahap 2 (DTETI-LabIT):** RG **tidak boleh dihapus**, jadi hapus isinya:
  - Portal: `Resource_Group_25-27` → centang resource Centsible → **Delete**.
  - CLI:
    ```bash
    az containerapp delete -g $RG -n centsible --yes
    az containerapp env delete -g $RG -n cae-centsible --yes
    az acr delete -g $RG -n $ACR --yes
    az monitor log-analytics workspace delete -g $RG -n law-centsible --yes
    az cognitiveservices account project delete -g $RG -n $AI --project-name centsible
    az cognitiveservices account delete -g $RG -n $AI
    az resource list -g $RG -o table      # sisa, mis. Log Analytics workspace
    ```
- Ingat juga App Service B1 `passgo` di Azure for Students yang terus memotong kredit.

---

## 13. Sumber & verifikasi

Data langganan (bagian 1) dari Azure CLI pada 27 Nov 2026. Klaim lain dicek ke Microsoft Learn dan OpenAI lewat Context7.

| Klaim | Status | Sumber |
|---|---|---|
| Base URL v1 `…/openai/v1/`, header `api-key`, `model` = nama deployment, tanpa `api-version` | ✅ | Azure OpenAI v1 API |
| `/openai/v1/audio/transcriptions` menerima `file`, `model`, `language`, `prompt`, `response_format` | ✅ | REST reference Azure OpenAI |
| Foundry resource (`--kind AIServices`) adalah tipe utama untuk resource baru; Azure OpenAI resource hanya punya endpoint `/openai/v1` dan tidak didukung portal Foundry baru | ✅ | *Deployments overview*, *Foundry GA scope*, *SDK overview* |
| `az cognitiveservices account create --kind AIServices --assign-identity --allow-project-management true --custom-domain` + `account project create` | ✅ | *Quickstart: create Foundry resources* (CLI ≥ 2.80.0) |
| Upgrade Azure OpenAI → Foundry mempertahankan endpoint, kunci, dan deployment | ✅ | *Upgrade from Azure OpenAI to Microsoft Foundry* |
| Keyless: `getBearerTokenProvider(DefaultAzureCredential, "https://cognitiveservices.azure.com/.default")`, role *Cognitive Services OpenAI User*, `disableLocalAuth` | ✅ | *Configure Entra ID for Foundry Models*, *Switching endpoints* |
| Diagnostic settings Foundry → Log Analytics; query `AzureDiagnostics` | ✅ | *Monitor models*, *Diagnostic logging* |
| `az cognitiveservices account deployment create … --sku-name GlobalStandard --sku-capacity` | ✅ | *Automate quota deployments* |
| Ketersediaan model per region | ✅ dicek langsung di kedua langganan | `az cognitiveservices model list` |
| Quota tier Tier 0 & larangan tambah kuota; kredit ≠ kuota | ✅ | *Azure OpenAI quotas and limits* |
| Reasoning models: `max_completion_tokens`, tanpa `temperature` | ✅ | *Reasoning models* |
| `--registry-identity system` membuat role assignment `AcrPull`; alternatif `--registry-username/--registry-password` | ✅ | Container Apps image pull / `az containerapp create` |
| Portal Container Apps: image dari ACR, Ingress target port, Secrets + *Reference a secret* | ✅ | Container Apps quickstart (portal), Manage secrets |
| Jobs `--trigger-type Schedule`, cron dalam **UTC** | ✅, tetapi **tidak tersedia** di environment Express (dialami di Azure for Students) | *Jobs in Azure Container Apps*; *express overview* |
| GitHub Actions `on.schedule` (POSIX cron, UTC) + `workflow_dispatch` | ✅ | GitHub Actions docs (dirujuk Microsoft Learn) |
| `az acr build` dari URL GitHub (`…git#main`) dan dari folder lokal | ✅ (tidak tersedia di Azure for Students) | ACR Tasks quickstart |
| Build lokal lalu `az acr login` + `docker push` | ✅ | ACR push/pull quickstart |
| Express **tidak mendukung** Container Apps jobs, Azure Monitor logging, system-assigned identity, custom domain | ✅ | *Azure Container Apps express overview* |
| Environment bawaan = workload profiles; `--logs-destination` bawaan berubah ke `azure-monitor` di CLI 2.93 | ✅ | `az containerapp env create --help` (CLI 2.93) |
| Express mendukung image privat dengan **username/password**, tetapi tidak mendukung managed identity level environment / system-assigned | ✅ | *Azure Container Apps express overview*; pesan `ExpressEnvironmentManagedIdentityNotSupported` |
| Kuota gratis Container Apps (180K vCPU-s, 360K GiB-s, 2 juta request) | ✅ | Container Apps billing |
| VM gratis 750 jam/bulan (B1s, B2pts v2, B2ats v2) selama 12 bulan untuk akun yang berhak | ✅ | *Create services included with Azure free account* |
| `az vm create --custom-data` (cloud-init), `az vm open-port` | ✅ | *Automate VM deployment with cloud-init*, *Secure web server tutorial* |
| Portal tidak membuat FQDN saat membuat VM; DNS name label diatur di Public IP setelahnya | ✅ | *Create a fully qualified domain name for a VM in the Azure portal* |
| Caddy: `{$DOMAIN}` env di alamat situs, `email` global, image `caddy:2.11.7-alpine` dengan volume `/data` `/config` | ✅ | Caddyfile docs, caddy-docker |
| Budget di scope resource group | ✅ | Cost Management budgets |

Kuota, region, dan tanggal pensiun bisa berubah. Cek ulang dengan `az cognitiveservices model list` sebelum migrasi.
