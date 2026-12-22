import { describe, it, expect, beforeEach } from "vitest";
import {
  getScanHistory,
  saveScanHistory,
  addScanHistory,
  clearScanHistory,
} from "@/lib/history-storage";
import {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
} from "@/lib/settings-storage";

describe("Penyimpanan Riwayat URL dan Pengaturan Lokal", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("getScanHistory mengembalikan array kosong saat kosong atau JSON rusak", () => {
    expect(getScanHistory()).toEqual([]);

    localStorage.setItem("veylora-url-history", "{rusak");
    expect(getScanHistory()).toEqual([]);

    localStorage.setItem("veylora-url-history", JSON.stringify({ bukan: "array" }));
    expect(getScanHistory()).toEqual([]);
  });

  it("addScanHistory, saveScanHistory, dan clearScanHistory mengelola entri dengan benar", () => {
    const updated = addScanHistory({
      url: "https://example.com",
      status: "Perlu Diperiksa",
      reasons: ["Uji"],
      checkedAt: "2026-12-22T00:00:00.000Z",
    });

    expect(updated).toHaveLength(1);
    expect(updated[0].url).toBe("https://example.com");
    expect(getScanHistory()).toHaveLength(1);

    saveScanHistory([]);
    expect(getScanHistory()).toEqual([]);

    addScanHistory({
      url: "https://contoh.test",
      status: "Mencurigakan",
      reasons: ["Domain mencurigakan"],
      checkedAt: "2026-12-22T00:00:00.000Z",
    });
    clearScanHistory();
    expect(getScanHistory()).toEqual([]);
  });

  it("getSettings dan saveSettings memakai nilai bawaan saat kosong atau rusak", () => {
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);

    localStorage.setItem("veylora-settings", "{rusak");
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);

    saveSettings({
      username: "ani_veylora",
      theme: "dark",
      notifications: false,
    });
    expect(getSettings()).toEqual({
      username: "ani_veylora",
      theme: "dark",
      notifications: false,
    });

    localStorage.setItem(
      "veylora-settings",
      JSON.stringify({ username: 123, notifications: "ya" })
    );
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
