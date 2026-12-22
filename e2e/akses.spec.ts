import { test, expect } from "@playwright/test";

test.describe("Alur E2E Pengujian Akses Tidak Sah (401, 403, 404, 200)", () => {
  test("GET /dasbor tanpa login dialihkan ke /masuk", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto("/dasbor");
    await expect(page).toHaveURL(/\/masuk/);

    await context.close();
  });

  test("POST /api/v1/items tanpa login mengembalikan 401", async ({
    request,
  }) => {
    const res = await request.post("/api/v1/items", {
      data: {
        name: "Item Gelap",
        username: "tamu",
        url: "https://contoh.test",
        category: "Lainnya",
      },
    });
    expect(res.status()).toBe(401);
  });

  test("GET /api/v1/audit/ringkasan sebagai pengguna1 (USER) mengembalikan 403 tanpa membocorkan email", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/pengguna1.json",
    });
    const res = await context.request.get("/api/v1/audit/ringkasan");
    const text = await res.text();

    expect(res.status()).toBe(403);
    expect(text).not.toContain("@uji.local");
    await context.close();
  });

  test("GET /api/v1/items/item-9002 sebagai pengguna1 mengembalikan 404 tanpa membocorkan judul item pengguna2", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/pengguna1.json",
    });
    const res = await context.request.get("/api/v1/items/item-9002");
    const text = await res.text();

    expect(res.status()).toBe(404);
    expect(text).not.toContain("Rahasia Pengguna 2");
    await context.close();
  });

  test("GET /api/v1/audit/ringkasan sebagai auditor (AUDITOR) mengembalikan 200 (kontrol positif)", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/auditor.json",
    });
    const res = await context.request.get("/api/v1/audit/ringkasan");
    const body = await res.json();

    expect(res.status()).toBe(200);
    expect(body.data.totalPengguna).toBe(3);
    await context.close();
  });
});
