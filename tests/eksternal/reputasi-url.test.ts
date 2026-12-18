import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  adalahHostPrivat,
  periksaDomainEksternal,
} from "@/lib/eksternal/reputasi-url";

function stubFetch(
  impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
) {
  const mockFetch = vi.fn(impl);
  vi.stubGlobal("fetch", mockFetch);
  return mockFetch;
}

describe("Layanan eksternal periksaDomainEksternal (Cloudflare DoH)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("mengembalikan statusDns AKTIF dan dnssecValid saat respons DoH valid", async () => {
    const mockFetch = stubFetch(async () =>
      new Response(
        JSON.stringify({
          Status: 0,
          AD: true,
          Answer: [{ name: "github.com.", type: 1, data: "140.82.121.4" }],
        }),
        { status: 200, headers: { "Content-Type": "application/dns-json" } }
      )
    );

    const hasil = await periksaDomainEksternal("github.com");

    expect(hasil).not.toBeNull();
    expect(hasil?.statusDns).toBe("AKTIF");
    expect(hasil?.dnssecValid).toBe(true);
    expect(hasil?.jumlahRecord).toBe(1);
    expect(hasil?.sumber).toBe("Cloudflare DoH");
    expect(String(mockFetch.mock.calls[0][0])).toContain("name=github.com");
  });

  it("mengembalikan statusDns TIDAK_DITEMUKAN saat DNS mengembalikan NXDOMAIN (Status 3)", async () => {
    stubFetch(async () =>
      new Response(JSON.stringify({ Status: 3, AD: false }), {
        status: 200,
        headers: { "Content-Type": "application/dns-json" },
      })
    );

    const hasil = await periksaDomainEksternal("tidak-ada.invalid");
    expect(hasil?.statusDns).toBe("TIDAK_DITEMUKAN");
  });

  it("mengembalikan null saat layanan mengembalikan 503 atau timeout", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    stubFetch(async () => new Response("Unavailable", { status: 503 }));
    expect(await periksaDomainEksternal("github.com")).toBeNull();

    stubFetch(async () => {
      throw new DOMException("timeout", "TimeoutError");
    });
    expect(await periksaDomainEksternal("github.com")).toBeNull();
  });

  it("mendeteksi host privat/loopback untuk mencegah SSRF", () => {
    expect(adalahHostPrivat("localhost")).toBe(true);
    expect(adalahHostPrivat("127.0.0.1")).toBe(true);
    expect(adalahHostPrivat("192.168.1.10")).toBe(true);
    expect(adalahHostPrivat("10.0.0.1")).toBe(true);
    expect(adalahHostPrivat("169.254.169.254")).toBe(true);
    expect(adalahHostPrivat("github.com")).toBe(false);
  });
});
