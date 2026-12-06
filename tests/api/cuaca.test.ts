import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/eksternal/cuaca", () => ({
  ambilCuaca: vi.fn(),
}));

import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { GET } from "@/app/api/v1/cuaca/route";

describe("Route Handler GET /api/v1/cuaca", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan 200 dengan Cache-Control no-store dan body sesuai nilai tiruan", async () => {
    const mockCuaca = { suhuC: 31.2, waktu: "2026-10-16T15:30" };
    vi.mocked(ambilCuaca).mockResolvedValueOnce(mockCuaca);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(json).toEqual(mockCuaca);
  });

  it("mengembalikan 503 dengan Content-Type application/problem+json saat ambilCuaca null", async () => {
    vi.mocked(ambilCuaca).mockResolvedValueOnce(null);

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(json.status).toBe(503);
    expect(json.title).toBe("Service Unavailable");
  });
});
