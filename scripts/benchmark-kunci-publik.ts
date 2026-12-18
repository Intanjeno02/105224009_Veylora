/**
 * Benchmark nyata perbandingan algoritma tanda tangan kunci publik (Ed25519 vs ECDSA P-256 vs RSA-PSS 2048)
 * untuk mendukung KEPUTUSAN.md (Tugas 3 Kriptografi — Bagian B2).
 */
import { generateKeyPairSync, sign, verify, constants } from "node:crypto";
import { performance } from "node:perf_hooks";

const ITERATIONS = 100;
const samplePayload = Buffer.from(
  JSON.stringify({
    version: "veylora-sig-v1",
    pemilikId: "u-bench-sintetis",
    payload: { totalAkun: 12, status: "Aman", domain: "github.com" },
  }),
  "utf8"
);

function benchEd25519() {
  const tKey0 = performance.now();
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const keygenMs = performance.now() - tKey0;

  let sig = Buffer.alloc(0);
  const tSign0 = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    sig = sign(null, samplePayload, privateKey);
  }
  const signAvgMs = (performance.now() - tSign0) / ITERATIONS;

  const tVer0 = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    if (!verify(null, samplePayload, publicKey, sig)) throw new Error("Ed25519 verify failed");
  }
  const verifyAvgMs = (performance.now() - tVer0) / ITERATIONS;

  return {
    algoritma: "Ed25519 (RFC 8032)",
    keygenMs: Number(keygenMs.toFixed(3)),
    signAvgMs: Number(signAvgMs.toFixed(4)),
    verifyAvgMs: Number(verifyAvgMs.toFixed(4)),
    sigBytes: sig.length,
    pubDerBytes: publicKey.export({ type: "spki", format: "der" }).length,
  };
}

function benchEcdsaP256() {
  const tKey0 = performance.now();
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const keygenMs = performance.now() - tKey0;

  let sig = Buffer.alloc(0);
  const tSign0 = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    sig = sign("sha256", samplePayload, privateKey);
  }
  const signAvgMs = (performance.now() - tSign0) / ITERATIONS;

  const tVer0 = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    if (!verify("sha256", samplePayload, publicKey, sig)) throw new Error("ECDSA verify failed");
  }
  const verifyAvgMs = (performance.now() - tVer0) / ITERATIONS;

  return {
    algoritma: "ECDSA P-256 (SHA-256)",
    keygenMs: Number(keygenMs.toFixed(3)),
    signAvgMs: Number(signAvgMs.toFixed(4)),
    verifyAvgMs: Number(verifyAvgMs.toFixed(4)),
    sigBytes: sig.length,
    pubDerBytes: publicKey.export({ type: "spki", format: "der" }).length,
  };
}

function benchRsaPss2048() {
  const tKey0 = performance.now();
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const keygenMs = performance.now() - tKey0;

  const opts = {
    padding: constants.RSA_PKCS1_PSS_PADDING,
    saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
  };

  let sig = Buffer.alloc(0);
  const tSign0 = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    sig = sign("sha256", samplePayload, { key: privateKey, ...opts });
  }
  const signAvgMs = (performance.now() - tSign0) / ITERATIONS;

  const tVer0 = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    if (!verify("sha256", samplePayload, { key: publicKey, ...opts }, sig)) {
      throw new Error("RSA-PSS verify failed");
    }
  }
  const verifyAvgMs = (performance.now() - tVer0) / ITERATIONS;

  return {
    algoritma: "RSA-PSS 2048 (SHA-256)",
    keygenMs: Number(keygenMs.toFixed(3)),
    signAvgMs: Number(signAvgMs.toFixed(4)),
    verifyAvgMs: Number(verifyAvgMs.toFixed(4)),
    sigBytes: sig.length,
    pubDerBytes: publicKey.export({ type: "spki", format: "der" }).length,
  };
}

console.table([benchEd25519(), benchEcdsaP256(), benchRsaPss2048()]);
