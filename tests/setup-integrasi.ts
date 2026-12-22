import { afterAll, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dbUrl = process.env.DATABASE_URL ?? "";
let dbName = "";
try {
  dbName = new URL(dbUrl).pathname.replace(/^\/+/, "");
} catch {
  dbName = "";
}

if (!dbName.includes("_uji")) {
  throw new Error(
    `PENJAGA UJI AKTIF: DATABASE_URL mengarah ke "${dbName || "(kosong)"}" yang tidak memuat "_uji". Pengujian integrasi dibatalkan.`
  );
}

import prisma from "@/lib/prisma";

afterAll(async () => {
  await prisma.$disconnect();
});
