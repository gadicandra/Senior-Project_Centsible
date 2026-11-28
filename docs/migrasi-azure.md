---
title: Migrasi ke Azure (Fase 2)
---

# Migrasi ke Azure (Fase 2): AI di Foundry, aplikasi di VM

Tutorial ini memindahkan Centsible dari Vercel ke Azure:

- **AI Parse** (kalimat → transaksi, juga ringkasan mingguan) dan **AI STT** (suara → teks) memakai model di **Microsoft Foundry**.
- **Aplikasi Next.js** berjalan di **satu Azure VM** dengan Docker Compose, dan **Caddy** menyediakan HTTPS otomatis.
- **Cron ringkasan mingguan** dijalankan oleh **GitHub Actions**.
- **Supabase** tetap menjadi database dan auth, tidak ikut dipindah.

Migrasi dikerjakan dalam dua tahap dengan langkah yang sama, hanya nilainya yang berbeda:

| Tahap | Langganan | Supabase | Tujuan |
|---|---|---|---|
| **T1: uji coba** | Azure for Students (pribadi) | dev | Membuktikan semua langkah jalan |
| **T2: produksi** | DTETI-LabIT (departemen) | production | Melayani pengguna uji coba (#37) |

Setiap langkah ditulis dalam dua versi: **Portal** (browser) dan **CLI** (Azure CLI di terminal laptop). Hasil keduanya sama, jadi cukup pilih salah satu.

> **Status T1 (29 Nov 2026):** Foundry `centsible` (`parse` = gpt-4.1-mini, `stt` = whisper) dan VM `vm-centsible` sudah jalan di `https://centsible-ga.japaneast.cloudapp.azure.com` dengan HTTPS. Sisa: cron GitHub (langkah 8) dan uji suara dari HP.

## Daftar isi

1. [Hasil pengecekan langganan](#1-hasil-pengecekan-langganan)
2. [Arsitektur & keputusan](#2-arsitektur--keputusan)
3. [Berkas di repo](#3-berkas-di-repo)
4. [Nilai per tahap](#4-nilai-per-tahap)
5. [Langkah 1–3: langganan, Foundry, model AI](#5-langkah-13-langganan-foundry-model-ai)
6. [Langkah 4–6: VM, Docker, aplikasi](#6-langkah-46-vm-docker-aplikasi)
7. [Langkah 7–8: login & cron](#7-langkah-78-login--cron)
8. [Uji setelah deploy](#8-uji-setelah-deploy)
9. [Operasional: update, rotasi kunci, hemat kredit](#9-operasional-update-rotasi-kunci-hemat-kredit)
10. [Pindah ke produksi (T2) & cutover dari Vercel](#10-pindah-ke-produksi-t2--cutover-dari-vercel)
11. [Biaya & pengaman](#11-biaya--pengaman)
12. [Masalah umum](#12-masalah-umum)
13. [Bersih-bersih & rollback](#13-bersih-bersih--rollback)
14. [Sumber & verifikasi](#14-sumber--verifikasi)

> **Jangan menyalin `<…>` apa adanya.** `<ref>`, `<KEY 1>`, dan sejenisnya adalah placeholder yang harus diganti **beserta tanda kurungnya**. Bash membaca `<` sebagai redirect file.

---

## 1. Hasil pengecekan langganan

Dicek dengan Azure CLI 2.93 pada 27–29 November 2026.

### 1.1 Azure for Students (T1)

| Cek | Hasil |
|---|---|
| Akun | Pemilik langganan. Kredit ±US$100; kalau habis, resource dihentikan (tidak ditagih) |
| Policy region | Hanya `indonesiacentral`, `centralindia`, `eastasia`, `japaneast`, `uaenorth`. Region lain ditolak `RequestDisallowedByPolicy` |
| Resource provider | `Microsoft.CognitiveServices`, `Microsoft.Compute`, `Microsoft.Network` harus didaftarkan dulu (gratis) |
| Quota tier Foundry | **Free Tier**: tidak bisa mengajukan tambah kuota |
| Resource lain | RG `passgo-rg` (App Service plan **B1** + 2 web app) memotong kredit tiap bulan. Bukan bagian Centsible |

Ketersediaan model di region yang diizinkan:

| Region | `gpt-4.1-mini` (parse) | Model STT |
|---|---|---|
| `japaneast` | ✅ | ❌ |
| **`uaenorth`** | ✅ Global Standard | ✅ `whisper`, `gpt-4o-transcribe`, `gpt-4o-mini-transcribe`, `gpt-transcribe` |
| `eastasia`, `centralindia` | hanya Provisioned (mahal) | ❌ |

Kuota nyata di `uaenorth` (`az cognitiveservices usage list`, ribu token/menit):

| Kuota | Limit | Dipakai |
|---|---|---|
| `GlobalStandard.gpt4.1-mini` | **200** | ✅ `parse` |
| `Standard.whisper` | **3** | ✅ `stt` |
| `GlobalStandard.gpt-4o-transcribe` | 400 | tidak dipakai (lihat 1.3) |
| `gpt-4o-mini-transcribe`, `gpt-transcribe`, `gpt-4o-mini`, `gpt-5.4-mini` | **0** | ❌ |

> Model yang **tersedia** di suatu region belum tentu **punya kuota** di langgananmu. Selalu cek kuotanya sebelum memilih model. Nama kuota di CLI tidak memakai tanda hubung setelah `gpt`, misalnya `gpt4.1-mini`.

### 1.2 DTETI-LabIT (T2)

| Cek | Hasil |
|---|---|
| Akses akun | Hanya di resource group **`Resource_Group_25-27`**. Di dalamnya semua aksi boleh, **kecuali** membuat *role assignment* dan menghapus RG itu sendiri |
| Provider | Sudah terdaftar |
| Policy region | Tidak ada |
| Kuota Foundry | Tidak bisa dibaca (butuh izin level langganan); baru ketahuan saat deploy |
| Region AI | **`southindia`**: `gpt-4.1-mini` dan semua model STT tersedia. `japaneast` tidak punya model STT |

### 1.3 Catatan penting

- **Kredit ≠ kuota.** Kredit dipakai untuk membayar pemakaian, sedangkan kuota membatasi seberapa besar model boleh di-deploy. Kalau kuotanya 0, deploy gagal dengan `InsufficientQuota` walaupun kredit masih ada.
- **Jadwal pensiun model:** `gpt-4o-transcribe 2025-03-20` dan `whisper 001` pada 26 Feb 2027; `gpt-4.1-mini 2025-04-14` pada 14 Apr 2027. Sebelum tanggal itu, ganti versi deployment.
- **Rute audio v1 Azure belum melayani deployment transkripsi.** `/openai/v1/audio/transcriptions` membalas 404, sedangkan rute per-deployment `/openai/deployments/stt/audio/transcriptions?api-version=2024-10-21` membalas 200. Karena itu Centsible memakai env `AI_STT_API_VERSION` (bagian 4).
- **Kenapa `whisper`, bukan `gpt-4o-transcribe`:** saat audionya tidak jelas atau hening, `gpt-4o-transcribe` mengembalikan **isi prompt** (mis. `"UKT"` dari daftar slang, atau kalimat prompt utuh), sehingga muncul transaksi palsu. Whisper memakai prompt sebagai konteks gaya penulisan dan mengembalikan teks kosong kalau tidak ada ucapan, yang lalu ditampilkan aplikasi sebagai *"Suara tidak terdengar jelas"*.

---

## 2. Arsitektur & keputusan

```
Browser ──HTTPS──► VM "vm-centsible" (japaneast)
                     ├─ Caddy (80/443, sertifikat otomatis)
                     └─ app Next.js :3000 ──► Supabase (Tokyo)
                              │
                              └──► Foundry "centsible" (uaenorth; T2: southindia)
                                     ├─ deployment "parse" (gpt-4.1-mini)   ◄─ juga ringkasan mingguan
                                     └─ deployment "stt"   (whisper 001)

GitHub Actions "Ringkasan mingguan" (Senin 06:00 WIB) ──► https://<domain VM>/api/cron/weekly
```

| Keputusan | Pilihan | Alasan |
|---|---|---|
| Resource AI | **Foundry resource** (`kind: AIServices`) + satu project | Tipe utama untuk resource baru. Endpoint `https://<nama>.openai.azure.com/` tetap tersedia, jadi kode Centsible tidak berubah |
| Region AI | T1 **`uaenorth`**, T2 **`southindia`** | Hanya di region ini parse **dan** STT ada dalam satu resource |
| Model parse | **`gpt-4.1-mini` 2025-04-14**, Global Standard | Bukan model *reasoning*, jadi `temperature`/`max_tokens` di kode tetap valid; mendukung structured outputs |
| Model STT | **`whisper` 001**, Standard, kapasitas 3 | Tidak mengembalikan isi prompt saat audio hening (lihat 1.3). Kuota 3 di Free Tier cukup untuk uji coba beberapa pengguna; lebih dari itu bisa kena 429 |
| Hosting | **Azure VM** Ubuntu 24.04 + Docker Compose + Caddy, di `japaneast` | Satu region dengan Supabase. Kendali penuh, tanpa batasan platform terkelola. Image dibangun langsung di VM, jadi tidak perlu container registry |
| HTTPS | **Caddy** + DNS label Azure (`<label>.japaneast.cloudapp.azure.com`) | Sertifikat Let's Encrypt dibuat dan diperpanjang otomatis. Mikrofon dan PWA wajib HTTPS |
| Cron | **GitHub Actions** (`.github/workflows/weekly-summary.yml`) | Gratis, tersimpan di repo, bisa dijalankan manual. Endpoint idempoten, jadi run yang terlambat atau dobel aman |
| Rahasia | `deploy/vm/.env` di VM (`chmod 600`, di-ignore git) | Sederhana untuk satu mesin. Target berikutnya: keyless auth (2.1) |

> **Kenapa bukan Azure Container Apps?** Sudah dicoba di T1. Langganan Azure for Students memaksa environment ke mode **Express**, yang tidak mendukung Container Apps Jobs, managed identity level environment, maupun log Azure Monitor. ACR Tasks (`az acr build`) juga diblokir. VM menghindari semua batasan itu.

### 2.1 Best practice Foundry

| Praktik | Status |
|---|---|
| Foundry resource + project, managed identity aktif | ✅ langkah 2 |
| Satu resource per lingkungan, tag `app`/`env` | ✅ tabel 4 |
| Rate limit (TPM) per deployment kecil | ✅ langkah 3 |
| Guardrails bawaan `DefaultV2` dibiarkan aktif | ✅ langkah 3 |
| Kunci hanya di `.env` VM, rotasi KEY 1/KEY 2 | ✅ bagian 9 |
| Budget alert per resource group | ✅ langkah 2 |
| **Keyless auth** (Entra ID) lalu `disableLocalAuth=true` | ⏳ belum. Butuh perubahan kode (`getBearerTokenProvider` dari `@azure/identity`, memakai nilai `AI_TEXT_PROVIDER=azure` yang sudah dicadangkan), managed identity di VM, dan role *Cognitive Services OpenAI User*. Di T2 role ini harus dibuat admin lab |

---

## 3. Berkas di repo

Semua berkas ini sudah ada di `main`, jadi tidak ada yang perlu dibuat lagi.

| Berkas | Isi |
|---|---|
| `Dockerfile`, `.dockerignore` | Image Next.js *standalone* (pnpm + Prisma), user non-root. `.env*` tidak ikut masuk image |
| `next.config.ts` | `output: "standalone"` |
| `deploy/vm/compose.yaml` | Service `app` (build dari `Dockerfile`, healthcheck `/api/health`) + `caddy:2.11.7-alpine` |
| `deploy/vm/Caddyfile` | `{$DOMAIN}` → `reverse_proxy app:3000` |
| `deploy/vm/cloud-init.yaml` | Saat VM dibuat: Docker Engine + Compose dari repo resmi Docker, swap 2 GB, update keamanan otomatis |
| `.github/workflows/weekly-summary.yml` | Cron `0 23 * * 0` UTC → `curl $APP_URL/api/cron/weekly` dengan `CRON_SECRET` |
| `src/server/ai/transcribe.ts` | Kalau `AI_STT_API_VERSION` di-set, memakai `AzureOpenAI` lewat rute per-deployment |

Cek image di laptop (opsional). Nilai `NEXT_PUBLIC_*` diambil dari `.env.local`:
```bash
env_val() { grep -E "^$1=" .env.local | tail -1 | cut -d= -f2- | tr -d "\"'"; }
docker build -t centsible:local \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="$(env_val NEXT_PUBLIC_SUPABASE_URL)" \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$(env_val NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)" .
docker run --rm -p 3000:3000 --env-file .env.local -e AI_STT_ENABLED=false centsible:local
```

---

## 4. Nilai per tahap

| Nilai | T1: Azure for Students | T2: DTETI-LabIT |
|---|---|---|
| Langganan | `Azure for Students` | `DTETI-LabIT` |
| Resource group | `rg-centsible` (buat baru, Japan East) | `Resource_Group_25-27` (sudah ada, **jangan** buat baru) |
| Foundry resource / project | `centsible` / `centsible` di **UAE North** | `centsible-ai-ga-prod` / `centsible` di **South India** |
| VM | `vm-centsible` di Japan East | `vm-centsible` di Japan East |
| DNS label | `centsible-ga` | `centsible-ga-prod` |
| Domain | `centsible-ga.japaneast.cloudapp.azure.com` | `centsible-ga-prod.japaneast.cloudapp.azure.com` |
| Tag | `app=centsible env=trial` | `app=centsible env=prod` |
| Supabase | project **dev** | project **production** |

Nama Foundry resource dan DNS label harus unik di seluruh Azure (lintas langganan), karena itu T1 dan T2 memakai nama berbeda.

**Isi `deploy/vm/.env`** (dipakai di langkah 6):

| Env | Nilai |
|---|---|
| `DOMAIN` | domain dari tabel di atas |
| `ACME_EMAIL` | email untuk notifikasi sertifikat |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` (juga dipakai saat build) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (juga dipakai saat build) |
| `DATABASE_URL` | connection string Supabase (pooler) |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` |
| `AI_TEXT_PROVIDER` | `openai-compatible` |
| `AI_TEXT_BASE_URL` | `https://<foundry>.openai.azure.com/openai/v1/` |
| `AI_TEXT_MODEL` | `parse` (nama **deployment**, bukan nama model) |
| `AI_TEXT_API_KEY` | KEY 1 Foundry |
| `AI_STT_ENABLED` | `true` |
| `AI_STT_BASE_URL` | `https://<foundry>.openai.azure.com/` |
| `AI_STT_MODEL` | `stt` (nama **deployment**) |
| `AI_STT_API_KEY` | KEY 1 Foundry |
| `AI_STT_API_VERSION` | `2024-10-21` (**wajib** untuk Azure) |
| `AI_DRAFT_SECRET` | acak ≥ 32 karakter: `openssl rand -base64 32` |
| `AI_PARSE_DAILY_LIMIT` | `100` |
| `CRON_SECRET` | acak ≥ 16 karakter: `openssl rand -hex 24` |

---

## 5. Langkah 1–3: langganan, Foundry, model AI

### Langkah 1 — Langganan, provider, resource group

**Portal**
1. https://portal.azure.com → ⚙️ **Settings → Directories + subscriptions** → pilih direktori langganan tahap ini.
2. **[T1]** **Subscriptions** → *Azure for Students* → **Settings → Resource providers** → **Register** `Microsoft.CognitiveServices`, `Microsoft.Compute`, dan `Microsoft.Network`. Tunggu sampai statusnya *Registered*.
3. **[T1]** **Resource groups → Create** → `rg-centsible`, region **Japan East**.

**CLI**
```bash
az login                                         # T2: az login --tenant <tenant DTETI>
az account set --subscription "Azure for Students"   # T2: "DTETI-LabIT"
az account show --query name -o tsv              # WAJIB keluar nama langganan tahap ini

# [T1] saja
for p in Microsoft.CognitiveServices Microsoft.Compute Microsoft.Network; do az provider register -n $p --wait; done
az group create -n rg-centsible -l japaneast --tags app=centsible env=trial
```

Variabel yang dipakai perintah CLI berikutnya:
```bash
# [T1]
RG=rg-centsible;          AI=centsible;            AI_LOC=uaenorth;   DNS=centsible-ga;      ENV=trial
# [T2]
# RG=Resource_Group_25-27; AI=centsible-ai-ga-prod; AI_LOC=southindia; DNS=centsible-ga-prod; ENV=prod
```

### Langkah 2 — Foundry resource, project, budget

**Portal**
1. https://ai.azure.com (toggle **New Foundry** menyala) → **Create new project**:
   - Project name `centsible`
   - **Advanced options:** subscription dan resource group dari tabel 4 · Foundry resource **Create new** dengan nama dari tabel 4 · Region **UAE North** [T1] / **South India** [T2]
2. Portal Azure → resource Foundry → **Tags**: `app=centsible`, `env=trial` [T1] / `env=prod` [T2]. Pastikan juga **Identity → System assigned = On**.
3. **Resource Management → Keys and Endpoint** → catat **KEY 1** (rahasia) dan endpoint tab **OpenAI**: `https://<nama>.openai.azure.com/`.
4. **Budget:** **Cost Management → Budgets** → scope = resource group → **Add** → US$20, Monthly, alert 50/80/100% ke email.

**CLI**
```bash
az cognitiveservices account create -g $RG -n $AI -l $AI_LOC \
  --kind AIServices --sku S0 --custom-domain $AI \
  --assign-identity --allow-project-management true \
  --tags app=centsible env=$ENV --yes
az cognitiveservices account project create -g $RG -n $AI --project-name centsible --location $AI_LOC

az consumption budget create --resource-group $RG --budget-name centsible-20usd \
  --amount 20 --category cost --time-grain monthly \
  --start-date $(date +%Y-%m-01) --end-date $(date -d '+1 year' +%Y-%m-01)
```
- `--assign-identity` wajib kalau project management aktif. Flag ini hanya menyalakan identity, tidak membuat role assignment, jadi tetap aman di T2.
- `--allow-project-management` tidak bisa diubah setelah resource dibuat.
- `az cognitiveservices account project` butuh Azure CLI ≥ 2.80.

### Langkah 3 — Cek kuota, deploy `parse` dan `stt`

**Portal**
1. Foundry → **Quota** → nyalakan **Show all**. Halaman ini awalnya menampilkan *"No deployments available"*, itu normal. Pastikan `gpt-4.1-mini` (Global Standard) dan `whisper` (Standard) punya limit > 0.
2. **Model catalog** → `gpt-4.1-mini` → **Deploy → Custom settings**:
   - Deployment name **`parse`** · Global Standard · versi `2025-04-14` · TPM 10K–50K · Guardrails **DefaultV2**
3. **Model catalog** → `whisper` → **Deploy → Custom settings**:
   - Deployment name **`stt`** · Deployment type **Standard** · versi `001` · kapasitas **3** (maksimum kuota Free Tier)

> **Mengganti model `stt` yang sudah ada** (mis. dari `gpt-4o-transcribe`): model di dalam deployment tidak bisa diubah. Hapus `stt`, lalu buat lagi dengan nama yang sama. `.env` di VM tidak perlu diubah dan container tidak perlu di-restart, karena aplikasi memanggil nama deployment `stt`.

**CLI**
```bash
az cognitiveservices usage list -l $AI_LOC \
  --query "[?contains(name.value,'gpt4.1-mini') || contains(name.value,'Standard.whisper')].{kuota:name.value, limit:limit}" -o table
# T2 tidak bisa membaca kuota (izin level langganan); langsung deploy saja

az cognitiveservices account deployment create -g $RG -n $AI --deployment-name parse \
  --model-name gpt-4.1-mini --model-version 2025-04-14 --model-format OpenAI \
  --sku-name GlobalStandard --sku-capacity 10
az cognitiveservices account deployment create -g $RG -n $AI --deployment-name stt \
  --model-name whisper --model-version 001 --model-format OpenAI \
  --sku-name Standard --sku-capacity 3
# Mengganti model stt yang sudah ada: hapus dulu, lalu jalankan perintah di atas
# az cognitiveservices account deployment delete -g $RG -n $AI --deployment-name stt
az cognitiveservices account deployment list -g $RG -n $AI \
  --query "[].{nama:name, model:properties.model.name, status:properties.provisioningState}" -o table
```

**Uji model langsung** (kunci tidak ditampilkan di layar):
```bash
KEY=$(az cognitiveservices account keys list -g $RG -n $AI --query key1 -o tsv)
# parse (rute v1)
curl -s https://$AI.openai.azure.com/openai/v1/chat/completions -H "Content-Type: application/json" -H "api-key: $KEY" \
  -d '{"model":"parse","messages":[{"role":"user","content":"Balas: ok"}],"max_tokens":5}'
# stt (rute per-deployment; rekaman .webm/.mp3, maks 25 MB)
curl -s "https://$AI.openai.azure.com/openai/deployments/stt/audio/transcriptions?api-version=2024-10-21" \
  -H "api-key: $KEY" -F file=@rekaman.webm -F language=id
unset KEY
```

---

## 6. Langkah 4–6: VM, Docker, aplikasi

### Langkah 4 — Buat VM

**Portal:** **Virtual machines → Create → Azure virtual machine**
- Resource group dari tabel 4 · Name `vm-centsible` · Region **Japan East** · Image **Ubuntu Server 24.04 LTS (x64)**
- **Size:** `Standard_B2ats_v2` atau `Standard_B1s`. Keduanya termasuk VM gratis 750 jam/bulan selama 12 bulan untuk akun yang berhak, dengan RAM 1 GiB; swap 2 GB dari cloud-init membuat build tetap jalan. `Standard_B2s` (4 GiB) lebih lega tetapi **berbayar**. *(VM T1 yang sekarang memakai `Standard_B2ts_v2`, yang **tidak** termasuk daftar gratis; lihat bagian 11.)*
- **Authentication:** SSH public key · Username `azureuser` · *Generate new key pair* → unduh `.pem`
- **Inbound ports:** SSH (22), HTTP (80), HTTPS (443)
- **Advanced → Custom data:** tempel **seluruh isi** `deploy/vm/cloud-init.yaml`. Kalau terlewat, Docker tidak akan terpasang (lihat langkah 5).
- Tag sesuai tabel 4 → **Review + create**

**Setelah VM jadi, atur DNS name label.** Formulir pembuatan VM memang tidak punya isian ini:
VM → **Overview** → *DNS name: Not configured* → **Configure** (atau VM → **Properties** → klik Public IP → **Configuration**) → **DNS name label** sesuai tabel 4 → **Save**.

**CLI** (jalankan dari root repo, karena `--custom-data` membaca berkas lokal):
```bash
az vm create -g $RG -n vm-centsible -l japaneast \
  --image Ubuntu2404 --size Standard_B2ats_v2 \
  --admin-username azureuser --generate-ssh-keys \
  --public-ip-sku Standard --public-ip-address-dns-name $DNS \
  --custom-data deploy/vm/cloud-init.yaml \
  --tags app=centsible env=$ENV
az vm open-port -g $RG -n vm-centsible --port 80,443 --priority 900
az vm show -d -g $RG -n vm-centsible --query "{ip:publicIps, fqdn:fqdns}" -o table
```

Untuk menambah DNS label ke VM yang sudah ada:
```bash
IP=$(az network nic show --ids $(az vm show -g $RG -n vm-centsible --query "networkProfile.networkInterfaces[0].id" -o tsv) \
      --query "ipConfigurations[0].publicIPAddress.id" -o tsv)
az network public-ip update --ids "$IP" --dns-name $DNS
```

**Kunci SSH.**
- **Portal:** simpan file `.pem` di `~/.ssh/` lalu batasi izinnya:
  ```bash
  mv ~/Downloads/vm-centsible_key.pem ~/.ssh/ && chmod 600 ~/.ssh/vm-centsible_key.pem
  cat >> ~/.ssh/config <<'EOF'

  Host centsible-vm
    HostName centsible-ga.japaneast.cloudapp.azure.com
    User azureuser
    IdentityFile ~/.ssh/vm-centsible_key.pem
  EOF
  ```
  Setelah itu cukup `ssh centsible-vm`.
- **CLI:** `--generate-ssh-keys` memakai `~/.ssh/id_rsa`, jadi cukup `ssh azureuser@<domain>`.

Untuk keamanan, batasi port 22 ke IP kamu: VM → **Networking** → aturan SSH → *Source* = **My IP address**.

### Langkah 5 — Masuk VM, pastikan Docker ada

```bash
ssh centsible-vm                    # atau: ssh -i ~/.ssh/vm-centsible_key.pem azureuser@<domain>
hostname                            # WAJIB "vm-centsible". Kalau nama laptop, kamu belum masuk VM
cloud-init status --wait            # tunggu sampai "done"
docker version                      # harus ada bagian "Server"
free -h                             # Swap 2.0Gi
```

**Kalau muncul `Command 'docker' not found`**, berarti Custom data tidak terpakai. Pasang manual (isinya sama dengan cloud-init):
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
exit                                # lalu ssh lagi supaya grup docker berlaku
```

### Langkah 6 — Jalankan aplikasi

Semua perintah di bawah dijalankan **di dalam VM**:
```bash
git clone https://github.com/gadicandra/Senior-Project_Centsible.git ~/centsible
cd ~/centsible
nano deploy/vm/.env                 # isi sesuai tabel di bagian 4
chmod 600 deploy/vm/.env
```

Contoh `deploy/vm/.env` untuk T1. Tulis nilai **tanpa tanda kutip**, karena Docker tidak membuang kutip:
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

Kalau `.env.local` di laptop sudah berisi nilai yang sama, salin lalu sesuaikan:
`scp ~/…/Senior-Project_Centsible/.env.local centsible-vm:~/centsible/deploy/vm/.env`. Setelah itu tambahkan `DOMAIN`, `ACME_EMAIL`, dan `AI_STT_API_VERSION`, lalu hapus tanda kutip dan baris yang tidak dipakai.

Jalankan (build pertama butuh ±5–10 menit):
```bash
C="docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env"
$C up -d --build
$C ps                               # app "healthy", caddy "running"
$C logs -f caddy                    # tunggu "certificate obtained successfully", lalu Ctrl+C
curl -s https://centsible-ga.japaneast.cloudapp.azure.com/api/health
```

Dari laptop, pastikan HTTPS bisa diakses dari internet:
```bash
curl -s https://centsible-ga.japaneast.cloudapp.azure.com/api/health     # {"status":"ok",...}
```

---

## 7. Langkah 7–8: login & cron

### Langkah 7 — Redirect URL Supabase

Supabase (project **dev** [T1] / **production** [T2]) → **Authentication → URL Configuration → Redirect URLs** → tambahkan:
```
https://centsible-ga.japaneast.cloudapp.azure.com/**
```
Kalau langkah ini dilewati, Supabase memakai *Site URL* (Vercel), sehingga login Google selalu kembali ke `vercel.app`. *Site URL* sendiri baru diubah saat cutover (bagian 10).

### Langkah 8 — Cron ringkasan mingguan (GitHub Actions)

**Portal GitHub:** repo → **Settings → Secrets and variables → Actions**
- **Secrets → New:** `CRON_SECRET` = nilai yang **sama** dengan di `deploy/vm/.env`
- **Variables → New:** `APP_URL` = `https://centsible-ga.japaneast.cloudapp.azure.com` (tanpa `/` di akhir)
- **Actions → Ringkasan mingguan → Run workflow** → hasilnya harus hijau, dengan log berisi JSON `{"users":…,"created":…}`

**CLI** (dari laptop; `-R` membuat perintah tetap jalan walaupun terminal berada di luar folder repo):
```bash
REPO=gadicandra/Senior-Project_Centsible
read -rsp "CRON_SECRET: " C; echo; gh secret set CRON_SECRET -R $REPO --body "$C"; unset C
gh variable set APP_URL -R $REPO --body "https://centsible-ga.japaneast.cloudapp.azure.com"
gh workflow run weekly-summary.yml -R $REPO --ref main
sleep 15; gh run list -R $REPO --workflow weekly-summary.yml --limit 1
```

Jadwalnya `0 23 * * 0` UTC (Senin 06:00 WIB), dan GitHub bisa terlambat beberapa menit. Workflow terjadwal di repo publik dinonaktifkan GitHub setelah 60 hari tanpa aktivitas; kalau itu terjadi, aktifkan lagi dari tab Actions.

---

## 8. Uji setelah deploy

1. **Buka** `https://<domain>` → daftar atau login dengan Google dan email. Kalau login kembali ke Vercel, ulangi langkah 7.
2. **Parse:** tekan **+**, ketik *"bayar kos 850k senin lalu via bca"* → kartu konfirmasi Rp 850.000 · Kos → simpan.
3. **Suara:** di HP, tekan mikrofon, ucapkan *"makan siang dua puluh lima ribu"* → kartu Rp 25.000 · Makan.
4. **Offline:** aktifkan mode pesawat, catat satu transaksi, lalu nyalakan lagi → transaksi tersinkron.
5. **Cron:** jalankan workflow manual (langkah 8) → hijau.
6. **Log aplikasi** (di VM): `docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env logs --tail 100 app`. Tidak boleh ada `ai_fallback` dengan `code: "env"` maupun error 5xx.
7. **Akurasi AI** (dari laptop): arahkan `.env.local` ke Foundry, jalankan `pnpm eval:ai`, lalu commit `eval/results/<model>.md`. Target ≥ 85% (sebelumnya 88,9% dengan Claude Haiku 4.5).

---

## 9. Operasional: update, rotasi kunci, hemat kredit

**Update versi aplikasi** setiap ada perubahan di `main`:
```bash
ssh centsible-vm
cd ~/centsible && git pull
docker compose -f deploy/vm/compose.yaml --env-file deploy/vm/.env up -d --build
docker image prune -f
```

**Rotasi kunci Foundry** (tanpa downtime):
1. Ganti `AI_TEXT_API_KEY` dan `AI_STT_API_KEY` di `deploy/vm/.env` ke **KEY 2**, lalu jalankan `docker compose … up -d`.
2. `az cognitiveservices account keys regenerate -g $RG -n $AI --key-name key1`.
3. Rotasi berikutnya: kembali ke KEY 1, lalu regenerate KEY 2. Lakukan **segera** kalau kunci pernah bocor (misalnya tertempel di chat atau log).

**Hemat kredit:** matikan VM saat tidak dipakai. Compute tidak ditagih; disk dan IP statis tetap ditagih, tapi kecil.
```bash
az vm deallocate -g $RG -n vm-centsible        # mati
az vm start -g $RG -n vm-centsible             # nyala lagi; container ikut jalan (restart: unless-stopped)
```

---

## 10. Pindah ke produksi (T2) & cutover dari Vercel

1. **Izin:** pastikan admin lab menyetujui pemakaian `Resource_Group_25-27` dan jelas siapa yang menanggung biaya.
2. **Ulangi langkah 1–8** dengan kolom **T2** di tabel 4 (Supabase **production**, domain `centsible-ga-prod…`).
3. **Uji** seperti bagian 8.
4. **Cutover:**
   - Supabase production → **Site URL** = domain VM T2.
   - GitHub variable `APP_URL` = domain VM T2.
   - PR yang menghapus blok `crons` dari `vercel.json`, supaya hanya GitHub Actions yang menjalankan cron.
   - Bagikan domain T2 ke peserta uji coba (#37). Vercel boleh tetap hidup sebagai cadangan selama 1–2 minggu.
5. **Matikan T1** (bagian 13) supaya kredit tidak terpotong.
6. Tutup issue **#28** (suara) dan **#32** (ringkasan AI) dengan hasil uji.

---

## 11. Biaya & pengaman

| Item | Perkiraan (±10–20 pengguna) |
|---|---|
| `gpt-4.1-mini` (parse + ringkasan) | ±1–2 ribu token per kalimat; ratusan kalimat per hari < ±US$1/hari |
| `whisper` | Per durasi audio; rekaman ≤ 30 detik → sangat kecil |
| VM `Standard_B1s` / `B2ats_v2` | Gratis 750 jam/bulan selama 12 bulan untuk akun yang berhak; di luar itu dipotong dari kredit |
| VM `Standard_B2ts_v2` (VM T1 sekarang) | **Tidak** termasuk daftar gratis → dipotong dari kredit per jam. Pakai `deallocate` saat tidak dipakai, atau ubah ukuran: VM → **Size** → `B2ats_v2` |
| Disk OS (Premium SSD) + IP publik statis | Beberapa dolar per bulan, tetap ditagih walau VM di-deallocate |
| GitHub Actions (cron) | Gratis untuk repo publik |

Pantau **Cost Management → Cost analysis** (scope RG) setiap beberapa hari.

**Pengaman:** `AI_PARSE_DAILY_LIMIT=100` per pengguna per hari (parse + suara), TPM deployment kecil, budget alert US$20, dan VM di-deallocate saat tidak dipakai.

---

## 12. Masalah umum

### Langganan & Foundry

| Gejala | Penyebab | Solusi |
|---|---|---|
| `RequestDisallowedByPolicy` | Region di luar daftar policy Students | Pakai `japaneast` (VM) / `uaenorth` (AI) |
| `MissingSubscriptionRegistration` | Provider belum terdaftar | Langkah 1 |
| `AuthorizationFailed … /subscriptions/2528cc63-…` atau *"… not found in subscription 'DTETI-LabIT'"* | CLI sedang memakai langganan yang salah (default bisa berpindah setelah `az login --tenant`) | `az account set --subscription "Azure for Students"`, lalu cek `az account show` |
| **`715-123420`** *"Our system has detected this request as unusual activity…"* saat deploy model | Proteksi otomatis untuk langganan baru. Berlaku di level **langganan**, jadi membuat ulang resource tidak membantu | Jangan dicoba berulang. Buka tiket di **Help + support** (issue type *Subscription management*, gratis) dengan Tracking ID dan correlation ID dari **Activity log**. Kalau kotak pesan tiket terblokir, balas lewat email kasus |
| `InsufficientQuota` | Kuota model 0 atau kurang | Turunkan kapasitas (whisper maks 3 di Free Tier); cek `az cognitiveservices usage list` |
| `ServiceModelDeprecating` (`gpt-4o-mini 2024-07-18`) | Versi model tidak menerima deployment baru | Pakai `gpt-4.1-mini 2025-04-14` |
| Halaman Quota: *"No deployments available"* | Default hanya menampilkan kuota yang sedang dipakai | Nyalakan **Show all** |
| Project gagal dibuat: *managed identity must be enabled* | Resource dibuat tanpa `--assign-identity` | `az cognitiveservices account identity assign -g $RG -n $AI`, lalu ulangi |
| Resource tidak muncul di portal Foundry baru | Tipenya Azure OpenAI lama (`kind: OpenAI`) | Resource → **Overview** → banner *"Want to try the latest industry models…"* → **Get Started** (endpoint dan kunci tetap) |

### AI di aplikasi

| Gejala | Penyebab | Solusi |
|---|---|---|
| Mikrofon: *"Input suara sedang tidak tersedia"*; rute v1 audio → **404 `DeploymentNotFound`** padahal `stt` *Succeeded* | Rute audio v1 Azure belum melayani deployment transkripsi | `AI_STT_API_VERSION=2024-10-21` di `.env`. Aplikasi lalu memakai rute per-deployment |
| Hasil suara berisi kata dari prompt (mis. `"UKT"`) atau kalimat yang tidak diucapkan; log `stt_ok` dengan `chars` sangat kecil | Deployment `stt` memakai `gpt-4o-transcribe`, yang mengembalikan isi prompt saat audio hening/tidak jelas | Ganti `stt` ke `whisper` (langkah 3). Uji rekaman dari HP, bukan mikrofon laptop yang noise-nya tinggi |
| Mikrofon: *"Input suara sedang tidak tersedia"* saat beberapa orang merekam bersamaan | Rate limit whisper (kapasitas 3) habis → 429 | Tunggu sebentar; Free Tier tidak bisa menambah kuota |
| Mikrofon: *"Input suara belum tersedia"* | `AI_STT_ENABLED` bukan `true`, atau env STT tidak valid (mis. `AI_STT_API_VERSION` bukan format tanggal) | Cek ketiga env STT, lalu `docker compose … up -d` |
| Kalimat selalu jatuh ke form manual, log `ai_fallback` `code: "env"` | Env AI tidak ada atau salah ejaan | Cek `deploy/vm/.env`, lalu `up -d` |
| 404 `DeploymentNotFound` di parse | Env berisi nama model | Isi **nama deployment** (`parse`, `stt`) |
| 401 dari AI | Kunci salah, atau env kunci kosong | Isi KEY 1 di kedua env kunci |
| 429 | Rate limit (TPM) deployment habis | Naikkan TPM (Foundry → Deployments → Edit) atau tunggu 1 menit |
| 400 `unsupported_parameter` (`max_tokens`/`temperature`) | Deployment memakai model *reasoning* (`gpt-5*`, `o*`) | Pakai `gpt-4.1-mini`. Kalau harus GPT-5: di `src/server/ai/providers/openai-compatible.ts` dan `src/server/ai/weekly.ts`, ganti `max_tokens` → `max_completion_tokens`, hapus `temperature`, tambahkan `reasoning_effort`, lalu jalankan `pnpm eval:ai` |

### VM, Docker, HTTPS

| Gejala | Penyebab | Solusi |
|---|---|---|
| Caddy terus *"trying to solve challenge"* lalu pindah ke ZeroSSL; dari internet port 80/443 *Connection refused* | `docker compose` dijalankan **di laptop**, bukan di VM. DNS mengarah ke VM yang belum menjalankan apa pun | Di laptop: `docker compose -p vm down`. Masuk VM, pastikan `hostname` = `vm-centsible`, lalu ulangi langkah 6 |
| Caddy gagal sertifikat (*timeout*) | Port 80/443 belum dibuka di NSG, atau DNS label belum diatur | `az vm open-port … --port 80,443`; cek `nslookup <domain>` mengarah ke IP VM |
| `ssh: Permission denied (publickey)` | Kunci yang dipakai salah (VM dibuat dengan `.pem` dari portal), atau ada salah ketik di path, misalnya titik di akhir `….pem.` | `ssh -i ~/.ssh/vm-centsible_key.pem …`, atau ganti kunci: `az vm user update -g $RG -n vm-centsible --username azureuser --ssh-key-value "$(cat ~/.ssh/id_ed25519.pub)"` |
| *"Command 'docker' not found"* walau `cloud-init status` = `done` | `cloud-init.yaml` tidak ditempel di **Custom data** saat membuat VM | Pasang manual (langkah 5) |
| `docker: permission denied` | Grup `docker` baru berlaku setelah login ulang | `exit`, lalu `ssh` lagi |
| `required variable … is missing a value` | `docker compose` dijalankan tanpa `--env-file` | Selalu pakai `-f deploy/vm/compose.yaml --env-file deploy/vm/.env` (atau `docker compose -p vm down`) |
| Build berhenti / `Killed` saat `pnpm build` | RAM habis | Pastikan swap aktif (`swapon --show`), atau pakai `Standard_B2s` |
| Isian **DNS name label** tidak ada di formulir *Create VM* | Portal tidak membuat FQDN saat pembuatan VM | Setelah VM jadi: **Overview → DNS name → Configure** (langkah 4) |
| Halaman kosong / error Supabase di browser | `NEXT_PUBLIC_*` kosong saat **build** | Isi di `.env`, lalu `up -d --build` |
| Login Google kembali ke `vercel.app` | Domain VM belum ada di Redirect URLs Supabase | Langkah 7 |

### Cron & GitHub

| Gejala | Penyebab | Solusi |
|---|---|---|
| Workflow merah `curl: (22) … 401` | `CRON_SECRET` di GitHub berbeda dengan yang di `.env` VM | Samakan nilainya |
| Workflow merah `Could not resolve host` / 404 | Variable `APP_URL` salah | URL domain VM, tanpa `/` di akhir |
| `gh …`: *"failed to run git: fatal: not a git repository"* | Terminal berada di luar folder repo | Tambahkan `-R gadicandra/Senior-Project_Centsible` |

---

## 13. Bersih-bersih & rollback

### 13.1 Sisa percobaan Container Apps di T1 (hapus sekarang)

Resource berikut dibuat saat mencoba Container Apps dan **tidak dipakai** di jalur VM:

| Resource | Tipe | Kenapa dihapus |
|---|---|---|
| `centsible` | Container App | Digantikan VM. Masih berjalan |
| `cae-centsible` | Container Apps environment | Hanya dipakai Container App |
| `centsibletrial1` | Container Registry (Basic) | Image sekarang dibangun langsung di VM. **Ditagih harian** |
| `law-centsible` | Log Analytics workspace | Dibuat untuk Container Apps. Ditagih per GB log |
| `DefaultResourceGroup-EJP` | Resource group (kosong) | Dibuat otomatis oleh Azure, tidak berisi apa-apa |

**Jangan dihapus:** `centsible` (Foundry) dan project-nya, `vm-centsible` beserta disk, NIC, NSG, IP publik, VNet, dan kunci SSH-nya, serta `NetworkWatcherRG` (dikelola Azure). `passgo-rg` di luar Centsible dan bukan wewenang tutorial ini, tapi B1-nya memotong kredit.

**Portal:** Resource groups → `rg-centsible` → centang empat resource di tabel → **Delete**. Lalu Resource groups → `DefaultResourceGroup-EJP` → **Delete resource group**.

**CLI** (berurutan, karena environment baru bisa dihapus setelah app-nya terhapus):
```bash
S="Azure for Students"
az containerapp delete -g rg-centsible -n centsible --subscription "$S" --yes
az containerapp env delete -g rg-centsible -n cae-centsible --subscription "$S" --yes
az acr delete -g rg-centsible -n centsibletrial1 --subscription "$S" --yes
az monitor log-analytics workspace delete -g rg-centsible -n law-centsible --subscription "$S" --yes --force true
az group delete -n DefaultResourceGroup-EJP --subscription "$S" --yes
az resource list -g rg-centsible --subscription "$S" -o table     # sisa: Foundry + VM dan jaringannya
```

### 13.2 Rollback ke Vercel

Kembalikan *Site URL* Supabase ke Vercel, kembalikan blok `crons` di `vercel.json`, lalu nonaktifkan workflow *Ringkasan mingguan* (Actions → … → **Disable workflow**). Data pengguna ada di Supabase, jadi tidak ada yang hilang.

### 13.3 Hapus semua setelah uji coba

- **T1:** `az group delete -n rg-centsible --subscription "Azure for Students" --yes`. Foundry yang dihapus masuk *soft-delete* selama 48 jam. Kalau namanya ingin dipakai lagi: `az cognitiveservices account purge -g rg-centsible -n centsible -l uaenorth`.
- **T2:** RG **tidak boleh dihapus**, jadi hapus isinya satu per satu: `az vm delete -g Resource_Group_25-27 -n vm-centsible --yes`, lalu disk, NIC, IP, NSG, dan VNet sisa (`az resource list -g Resource_Group_25-27 -o table`), lalu `az cognitiveservices account delete -g Resource_Group_25-27 -n centsible-ai-ga-prod`.

---

## 14. Sumber & verifikasi

Data langganan (bagian 1) dicek langsung dengan Azure CLI pada 27–29 Nov 2026. Klaim lain dicek ke Microsoft Learn dan dokumentasi resmi lewat Context7.

| Klaim | Sumber |
|---|---|
| Endpoint v1 `…/openai/v1/`, header `api-key`, `model` = nama deployment | Azure OpenAI v1 API |
| Rute per-deployment `/openai/deployments/<nama>/audio/transcriptions?api-version=…`; klien `AzureOpenAI({ endpoint, apiKey, apiVersion, deployment })` | Whisper quickstart (Microsoft Learn); diuji langsung ke Foundry `centsible` dengan `whisper 001` (HTTP 200) |
| Deployment memakai kapasitas sebagai rate limit; model dalam deployment tidak diganti di tempat (dibuat ulang) | *Manage Azure OpenAI quota*, *Working with models* |
| Foundry resource (`--kind AIServices`) + project; `--assign-identity`, `--allow-project-management` | *Quickstart: create Foundry resources* |
| Upgrade Azure OpenAI → Foundry mempertahankan endpoint dan kunci | *Upgrade from Azure OpenAI to Microsoft Foundry* |
| `az cognitiveservices account deployment create … --sku-name GlobalStandard` | *Automate quota deployments* |
| Quota tier Free (Tier 0) tidak bisa menambah kuota; kredit ≠ kuota | *Azure OpenAI quotas and limits* |
| Model *reasoning*: `max_completion_tokens`, tanpa `temperature` | *Reasoning models* |
| Keyless: `getBearerTokenProvider(DefaultAzureCredential, "https://cognitiveservices.azure.com/.default")`, role *Cognitive Services OpenAI User* | *Configure Entra ID for Foundry Models* |
| `az vm create --custom-data` (cloud-init), `az vm open-port` (beberapa port dipisah koma) | *Automate VM deployment with cloud-init*, `az vm open-port --help` |
| Portal tidak membuat FQDN saat membuat VM; DNS label diatur di Public IP | *Create a fully qualified domain name for a VM in the Azure portal* |
| VM gratis 750 jam/bulan: B1S, B2pts v2, B2ats v2 | *Create services included with Azure free account* |
| Express Container Apps tidak mendukung jobs, managed identity level environment, Azure Monitor logging | *Azure Container Apps express overview* |
| Caddy: `{$DOMAIN}` di alamat situs, opsi global `email`, image `caddy:2.11.7-alpine` dengan volume `/data` `/config` | Caddyfile docs, caddy-docker |
| Docker Engine dari repo resmi (`download.docker.com`, `docker-compose-plugin`) | Docker install docs (Ubuntu) |
| GitHub Actions `on.schedule` (cron UTC) + `workflow_dispatch` | GitHub Actions docs |
| Budget di scope resource group | Cost Management budgets |

Kuota, region, ukuran VM gratis, dan tanggal pensiun model bisa berubah. Cek ulang sebelum migrasi.
