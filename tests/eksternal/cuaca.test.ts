import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ambilCuaca } from "@/lib/eksternal/cuaca";

function stubFetch(
  impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
) {
  const mockFetch = vi.fn(impl);
  vi.stubGlobal("fetch", mockFetch);
  return mockFetch;
}

describe("Layanan eksternal ambilCuaca (tiruan fetch)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("mengembalikan { suhuC: 31.2, waktu: '2026-10-16T15:30' } dan URL berisi current=temperature_2m saat respons valid", async () => {
    const mockFetch = stubFetch(async () =>
      new Response(
        JSON.stringify({
          current: {
            time: "2026-10-16T15:30",
            temperature_2m: 31.2,
          },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      )
    );

    const hasil = await ambilCuaca();

    expect(hasil).toEqual({
      suhuC: 31.2,
      waktu: "2026-10-16T15:30",
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const calledUrl = String(mockFetch.mock.calls[0][0]);
    expect(calledUrl).toContain("current=temperature_2m");
  });

  it("mengembalikan null saat layanan mengembalikan status 503", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(async () => new Response("Service Unavailable", { status: 503 }));

    const hasil = await ambilCuaca();
    expect(hasil).toBeNull();
  });

  it("mengembalikan null saat format respons berubah", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(async () =>
      new Response(
        JSON.stringify({
          current: { temp: "panas" },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      )
    );

    const hasil = await ambilCuaca();
    expect(hasil).toBeNull();
  });

  it("mengembalikan null saat fetch melempar DOMException TimeoutError", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(async () => {
      throw new DOMException("habis", "TimeoutError");
    });

    const hasil = await ambilCuaca();
    expect(hasil).toBeNull();
  });
});
