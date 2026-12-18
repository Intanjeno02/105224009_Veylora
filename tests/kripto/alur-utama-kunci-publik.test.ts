import { describe, it, expect, beforeEach, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/log-keamanan", () => ({
  catatKejadian: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { resetRegistriKunciUntukUji } from "@/lib/kripto/manajemen-kunci";
import { GET as getKunciPublik } from "@/app/api/v1/kripto/kunci-publik/route";
import { POST as postTandaTangan } from "@/app/api/v1/kripto/tanda-tangan/route";
import { POST as postVerifikasi } from "@/app/api/v1/kripto/verifikasi/route";

describe("Bagian A3 — Alur Utama Kriptografi Kunci Publik Ed25519 (6 Skenario)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRegistriKunciUntukUji();
  });

  async function buatDokumenTertandaTangan() {
    vi.mocked(ambilSesi).mockResolvedValueOnce({ id: "u-ani-sintetis", role: "USER" });
    const req = new Request("http://localhost:3000/api/v1/kripto/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payload: {
          jenis: "ekspor-brankas-ringkasan",
          totalAkun: 3,
          domainTerverifikasi: "github.com",
        },
      }),
    });
    const res = await postTandaTangan(req);
    expect(res.status).toBe(200);
    return (await res.json()).data;
  }

  it("S1 (Positif): menandatangani ekspor brankas dan memverifikasi keasliannya (200 OK)", async () => {
    const dokumen = await buatDokumenTertandaTangan();

    const verifyReq = new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dokumen }),
    });
    const verifyRes = await postVerifikasi(verifyReq);
    const body = await verifyRes.json();

    expect(verifyRes.status).toBe(200);
    expect(body.data.valid).toBe(true);
    expect(body.data.keyId).toBe(dokumen.keyId);
    expect(body.data.fingerprintSha256).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it("S2 (Positif): registri kunci publik mengembalikan PEM & sidik jari SHA-256 tanpa membocorkan kunci privat", async () => {
    const res = await getKunciPublik();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    const active = body.data[0];
    expect(active.algorithm).toBe("Ed25519");
    expect(active.publicKeyPem).toContain("BEGIN PUBLIC KEY");
    expect(active.fingerprintSha256).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(JSON.stringify(body)).not.toContain("PRIVATE KEY");
    expect(active.privateKey).toBeUndefined();
  });

  it("S3 (Positif): kanonisasi JSON deterministik tetap valid meski urutan properti payload berbeda", async () => {
    const dokumen = await buatDokumenTertandaTangan();
    const reorderedDokumen = {
      ...dokumen,
      payload: {
        domainTerverifikasi: "github.com",
        totalAkun: 3,
        jenis: "ekspor-brankas-ringkasan",
      },
    };

    const verifyReq = new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dokumen: reorderedDokumen }),
    });
    const verifyRes = await postVerifikasi(verifyReq);
    expect(verifyRes.status).toBe(200);
  });

  it("S4 (Negatif — Payload Dimodifikasi): perubahan 1 nilai payload ditolak fail-closed (422)", async () => {
    const dokumen = await buatDokumenTertandaTangan();
    const tampered = {
      ...dokumen,
      payload: { ...dokumen.payload, totalAkun: 99 },
    };

    const verifyReq = new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dokumen: tampered }),
    });
    const verifyRes = await postVerifikasi(verifyReq);
    const body = await verifyRes.json();

    expect(verifyRes.status).toBe(422);
    expect(verifyRes.headers.get("content-type")).toContain("application/problem+json");
    expect(body.errors.verifikasi).toContain("TANDA_TANGAN_TIDAK_VALID");
  });

  it("S5 (Negatif — Tanda Tangan Dimodifikasi): tanda tangan rusak ditolak fail-closed (422)", async () => {
    const dokumen = await buatDokumenTertandaTangan();
    const sigBytes = Buffer.from(dokumen.signatureBase64, "base64");
    sigBytes[0] = sigBytes[0] ^ 0xff; // Flip 8 bit pertama tanda tangan
    const tampered = {
      ...dokumen,
      signatureBase64: sigBytes.toString("base64"),
    };

    const verifyReq = new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dokumen: tampered }),
    });
    const verifyRes = await postVerifikasi(verifyReq);
    const body = await verifyRes.json();

    expect(verifyRes.status).toBe(422);
    expect(body.errors.verifikasi).toContain("TANDA_TANGAN_TIDAK_VALID");
  });

  it("S6 (Negatif — Kunci Publik Tidak Cocok): kunci publik pihak lain ditolak fail-closed (422)", async () => {
    const dokumen = await buatDokumenTertandaTangan();
    const { publicKey: foreignKey } = generateKeyPairSync("ed25519");
    const foreignPem = foreignKey.export({ type: "spki", format: "pem" }).toString();

    const verifyReq = new Request("http://localhost:3000/api/v1/kripto/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dokumen, publicKeyPem: foreignPem }),
    });
    const verifyRes = await postVerifikasi(verifyReq);
    const body = await verifyRes.json();

    expect(verifyRes.status).toBe(422);
    expect(body.errors.verifikasi).toContain("SIDIK_JARI_TIDAK_COCOK");
  });
});
