# Website Pengurus RT 005 / RW 021 — GitHub Auto Sync

Repository ini menyimpan source Google Apps Script dan halaman HTML. Setiap push ke branch `main` akan menjalankan GitHub Actions untuk mengirim file ke project Google Apps Script melalui `clasp`.

## File
- `Code.gs` — backend Google Apps Script.
- `Index.html` — frontend website (logo sudah tertanam di HTML).
- `appsscript.json` — konfigurasi runtime Apps Script.
- `.github/workflows/deploy-apps-script.yml` — workflow otomatis.

## Setup satu kali

### 1. Siapkan Apps Script
1. Buka project Google Apps Script yang saat ini menjalankan website RT.
2. Buka **Project Settings** (ikon roda gigi).
3. Salin **Script ID**. Ini berbeda dari URL Web App `/exec` dan berbeda dari ID Google Spreadsheet.
4. Pada **Project Settings**, aktifkan Google Apps Script API bila belum aktif: https://script.google.com/home/usersettings
5. Pastikan nama file di project adalah `Code.gs` dan `Index.html`.

### 2. Siapkan repository GitHub
1. Unggah semua isi folder ini ke repository yang sudah Anda miliki.
2. Di GitHub repository buka **Settings → Secrets and variables → Actions → New repository secret**.
3. Buat secret `CLASP_SCRIPT_ID`, lalu isi dengan Script ID dari Project Settings Apps Script (bukan URL `/exec` dan bukan ID Spreadsheet). Workflow akan membuat `.clasp.json` sementara secara otomatis; Script ID tidak perlu ditulis ke source code.

### 3. Siapkan autentikasi Google untuk GitHub Actions
1. Di komputer yang memiliki Node.js, jalankan `npm install -g @google/clasp`.
2. Jalankan `clasp login` dan login dengan akun Google pemilik project Apps Script.
3. Temukan file `~/.clasprc.json` (Windows: `%USERPROFILE%\.clasprc.json`).
4. Salin seluruh isi file tersebut.
5. Di GitHub repository buka **Settings → Secrets and variables → Actions → New repository secret**.
6. Buat secret bernama `CLASPRC_JSON`, lalu tempel isi `.clasprc.json`.
7. Jangan pernah menaruh isi `.clasprc.json` ke file biasa atau commit GitHub.

### 4. Aktifkan sinkronisasi
1. Pastikan `.clasp.json` berada di root repository dan berisi Script ID yang benar.
2. Push perubahan ke branch `main`.
3. Buka tab **Actions** di GitHub dan periksa workflow **Sync GitHub to Google Apps Script**.
4. Jika berhasil, file source sudah tersinkron ke Apps Script.

## Penting: push kode bukan otomatis memperbarui deployment Web App

`clasp push` mengirim source ke project Apps Script. Agar URL `/exec` menggunakan versi kode baru, buat versi deployment baru di Apps Script: **Deploy → Manage deployments → Edit → Version: New version → Deploy**. Ini tetap perlu dilakukan kecuali nanti workflow ditambah langkah deployment dengan deployment ID dan konfigurasi yang sesuai.

## Database & laporan

- GitHub hanya menyinkronkan source code, bukan data Google Sheets.
- Spreadsheet yang Anda berikan sebelumnya memiliki ID `1ifKxNleHzqgkrVH-3bsfYOImpivEDSbOWdTbmHo-XDo`. Pastikan tab data yang dibutuhkan benar-benar sudah ada sebelum mengisi `SPREADSHEET_ID`.
- `SOURCE_REPORT_ID` harus berisi ID spreadsheet hasil konversi Excel yang memuat tab `Kas RT Semester 1`, `Kas Indomaret`, `Kas Kebersihan`, dan `From TTD`. Jangan menganggap ID spreadsheet database sama dengan ID laporan sumber tanpa memeriksa tabnya.
- Jangan commit password, token, atau data pribadi warga ke repository publik. Gunakan repository private.

## Batasan saat ini
Workflow ini melakukan sinkronisasi source (`clasp push`). Ia tidak mengimpor workbook, tidak mengunggah data spreadsheet ke GitHub, dan tidak otomatis menerbitkan versi deployment Web App.
