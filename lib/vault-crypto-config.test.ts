import { describe, it, expect, beforeEach } from "vitest";
import {
  generateSalt,
  deriveEncryptionKey,
  encryptText,
  decryptText,
} from "@/lib/vault-crypto";
import {
  hasVaultConfig,
  setupVault,
  unlockVault,
} from "@/lib/vault-config";

describe("Kriptografi dan Konfigurasi Vault (AES-256-GCM + PBKDF2)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("generateSalt menghasilkan 16 byte acak", () => {
    const salt = generateSalt();
    expect(salt.length).toBe(16);
  });

  it("deriveEncryptionKey menolak master password kurang dari 12 karakter", async () => {
    const salt = generateSalt();
    await expect(deriveEncryptionKey("pendek123", salt)).rejects.toThrow(
      "Master password harus memiliki minimal 12 karakter."
    );
  });

  it("encryptText dan decryptText melakukan round-trip dengan benar serta menolak payload rusak", async () => {
    const salt = generateSalt();
    const key = await deriveEncryptionKey("SandiMasterUji-2026!", salt);
    const cipher = await encryptText("rahasia-veylora", key);
    const plain = await decryptText(cipher, key);

    expect(plain).toBe("rahasia-veylora");

    await expect(
      decryptText(JSON.stringify({ version: 2, iv: "a", ciphertext: "b" }), key)
    ).rejects.toThrow("Format data terenkripsi tidak valid.");

    await expect(
      decryptText(
        JSON.stringify({ version: 1, iv: btoa("1234"), ciphertext: btoa("abcd") }),
        key
      )
    ).rejects.toThrow("IV tidak valid.");
  });

  it("setupVault dan unlockVault berjalan dengan benar serta menolak sandi salah dan duplikasi", async () => {
    expect(hasVaultConfig()).toBe(false);
    await expect(unlockVault("SandiMasterUji-2026!")).rejects.toThrow(
      "Vault belum disiapkan."
    );

    await setupVault("SandiMasterUji-2026!");
    expect(hasVaultConfig()).toBe(true);

    await expect(setupVault("SandiMasterUji-2026!")).rejects.toThrow(
      "Vault sudah dibuat."
    );

    const unlockedKey = await unlockVault("SandiMasterUji-2026!");
    expect(unlockedKey.algorithm.name).toBe("AES-GCM");

    await expect(unlockVault("SandiSalahLain-2026!")).rejects.toThrow(
      "Master password salah atau konfigurasi Vault rusak."
    );
  });

  it("unlockVault menolak konfigurasi rusak atau salt tidak valid", async () => {
    localStorage.setItem("veylora-vault-config", "{json-rusak");
    await expect(unlockVault("SandiMasterUji-2026!")).rejects.toThrow(
      "Konfigurasi Vault rusak atau tidak valid."
    );

    localStorage.setItem(
      "veylora-vault-config",
      JSON.stringify({ version: 1, salt: btoa("short"), verification: "{}" })
    );
    await expect(unlockVault("SandiMasterUji-2026!")).rejects.toThrow(
      "Salt Vault tidak valid."
    );
  });
});
