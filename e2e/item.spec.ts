import { test, expect } from "@playwright/test";

test.describe("Alur E2E Tambah VaultItem pada /dasbor", () => {
  test.use({ storageState: "playwright/.auth/pengguna1.json" });

  test("pengguna1 menambah item lewat formulir dan item langsung tampil di dasbor", async ({
    page,
  }) => {
    await page.goto("/dasbor");

    await page.getByLabel("Nama Layanan").fill("GitLab E2E");
    await page.getByLabel("Username Akun").fill("ani_gitlab");
    await page.getByLabel("URL Layanan").fill("https://gitlab.com");
    await page.getByLabel("Kategori").selectOption("Pengembangan");
    await page.getByRole("button", { name: "Simpan Item" }).click();

    await expect(page.getByText("Item berhasil ditambahkan.")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "GitLab E2E" })
    ).toBeVisible();
  });
});
