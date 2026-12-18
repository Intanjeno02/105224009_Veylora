# Aturan Windows Defender Firewall untuk Veylora (sec-0.3)
# Jalankan sebagai Administrator pada host Windows untuk memastikan port 3000 & 5432
# tidak menerima koneksi masuk dari jaringan luar (RemoteAddress != LocalSubnet/Loopback).

New-NetFirewallRule -DisplayName "Veylora Block External Next.js 3000" `
  -Direction Inbound -Protocol TCP -LocalPort 3000 `
  -RemoteAddress Any -Action Block -Profile Public,Private -ErrorAction SilentlyContinue

New-NetFirewallRule -DisplayName "Veylora Block External PostgreSQL 5432" `
  -Direction Inbound -Protocol TCP -LocalPort 5432 `
  -RemoteAddress Any -Action Block -Profile Public,Private -ErrorAction SilentlyContinue

Get-NetFirewallRule -DisplayName "Veylora*" | Format-Table DisplayName, Direction, Action, Enabled
