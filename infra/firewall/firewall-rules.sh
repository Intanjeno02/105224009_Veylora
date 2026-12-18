#!/usr/bin/env bash
# Aturan Firewall Linux (UFW) untuk Veylora (sec-0.3)
# Prinsip least-exposure: hanya port 80 (redirect) dan 443 (HTTPS) terbuka ke luar.
# Port internal 3000 (Next.js) dan 5432 (PostgreSQL) ditutup dari akses eksternal.

set -euo pipefail

ufw default deny incoming
ufw default allow outgoing

# Izinkan hanya layanan publik yang diperlukan
ufw allow 80/tcp comment "Veylora HTTP redirect to HTTPS"
ufw allow 443/tcp comment "Veylora HTTPS (TLS 1.2/1.3)"

# Tolak eksplisit akses eksternal ke port aplikasi & database internal
ufw deny 3000/tcp comment "Block external access to Next.js internal port"
ufw deny 5432/tcp comment "Block external access to PostgreSQL internal port"

ufw --force enable
ufw status verbose
