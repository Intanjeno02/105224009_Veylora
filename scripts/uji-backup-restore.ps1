# Uji Backup & Pemulihan (Restore) Database Uji Veylora (sec-0.3)
# Hanya menyentuh basis data uji (produk_test) dari .env.test, BUKAN veylora_db.

$ErrorActionPreference = "Stop"

$pgBin = "C:\Program Files\PostgreSQL\18\bin"
$pgDump = Join-Path $pgBin "pg_dump.exe"
$psql = Join-Path $pgBin "psql.exe"

if (-not (Test-Path $pgDump) -or -not (Test-Path $psql)) {
  throw "pg_dump.exe atau psql.exe tidak ditemukan di $pgBin"
}

if (-not (Test-Path ".env.test")) {
  throw "Berkas .env.test tidak ditemukan."
}

$dbLine = Get-Content ".env.test" | Where-Object { $_ -match "^DATABASE_URL=" } | Select-Object -First 1
$dbUrl = (($dbLine -replace "^DATABASE_URL=", "").Trim().Trim('"')) -replace "\?.*$", ""

if ($dbUrl -notmatch "produk_test") {
  throw "Pengaman aktif: skrip uji backup/restore hanya boleh berjalan pada basis data produk_test."
}

New-Item -ItemType Directory -Force -Path ".lab", "docs/bukti" | Out-Null
$backupFile = ".lab\backup-produk_test.sql"

# 1. Hitung jumlah tabel & baris sebelum backup
$countBefore = (& $psql $dbUrl -t -A -c 'SELECT count(*) FROM "User";').Trim()
$tablesBefore = (& $psql $dbUrl -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';").Trim()

# 2. Jalankan backup dengan pg_dump dan catat durasi
$swBackup = [System.Diagnostics.Stopwatch]::StartNew()
& $pgDump $dbUrl --clean --if-exists --no-owner --no-privileges -f $backupFile
$swBackup.Stop()
if ($LASTEXITCODE -ne 0) { throw "pg_dump gagal dengan exit code $LASTEXITCODE" }

$backupBytes = (Get-Item $backupFile).Length

# 3. Jalankan restore dengan psql dan catat durasi pemulihan (RTO aktual)
$swRestore = [System.Diagnostics.Stopwatch]::StartNew()
& $psql $dbUrl -v ON_ERROR_STOP=1 -f $backupFile | Out-Null
$swRestore.Stop()
if ($LASTEXITCODE -ne 0) { throw "psql restore gagal dengan exit code $LASTEXITCODE" }

# 4. Verifikasi integritas pasca-restore
$countAfter = (& $psql $dbUrl -t -A -c 'SELECT count(*) FROM "User";').Trim()
$tablesAfter = (& $psql $dbUrl -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';").Trim()

$timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$report = @"
# Bukti Uji Backup & Pemulihan Database (sec-0.3)
Waktu Uji (UTC)       : $timestamp
Target Database       : produk_test (PostgreSQL 18, basis data uji terpisah)
Alat                  : pg_dump & psql (PostgreSQL 18)

## Hasil Pengukuran Nyata
- Jumlah tabel publik sebelum backup : $tablesBefore
- Jumlah baris tabel User sebelum    : $countBefore
- Ukuran berkas backup (.sql)        : $backupBytes byte
- Durasi backup (pg_dump)            : $($swBackup.ElapsedMilliseconds) ms ($([math]::Round($swBackup.Elapsed.TotalSeconds, 3)) detik)
- Durasi pemulihan / restore (psql)  : $($swRestore.ElapsedMilliseconds) ms ($([math]::Round($swRestore.Elapsed.TotalSeconds, 3)) detik)
- Jumlah tabel publik pasca-restore  : $tablesAfter
- Jumlah baris tabel User pasca      : $countAfter
- Status Verifikasi Integritas       : $(if ($tablesBefore -eq $tablesAfter -and $countBefore -eq $countAfter) { "LULUS (100% cocok)" } else { "GAGAL" })
"@

$report | Out-File -FilePath "docs/bukti/sec-0.3-backup-restore.txt" -Encoding utf8
Write-Output $report
