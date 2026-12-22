import { test as setup, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const sandi = process.env.SANDI_UJI || "SandiUji-Veylora-2026!";

const akunList = [
  { nama: "pengguna1", email: "pengguna1@uji.local" },
  { nama: "pengguna2", email: "pengguna2@uji.local" },
  { nama: "auditor", email: "auditor@uji.local" },
];

for (const akun of akunList) {
  setup(`autentikasi ${akun.nama}`, async ({ page }) => {
    mkdirSync("playwright/.auth", { recursive: true });
    await page.goto("/masuk");
    await page.getByLabel("Email").fill(akun.email);
    await page.getByLabel("Kata Sandi").fill(sandi);
    await page.getByRole("button", { name: /Masuk/i }).click();
    await expect(page).toHaveURL(/\/dasbor/);
    await page.context().storageState({
      path: `playwright/.auth/${akun.nama}.json`,
    });
  });
}
