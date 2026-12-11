import type { Metadata } from "next";
import FormDaftar from "./formdaftar";

export const metadata: Metadata = {
  title: "Daftar — Veylora",
  description: "Buat akun baru Veylora Personal Security Assistant.",
};

export default function DaftarPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#08070d] px-4 py-10 text-white">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-[#12101b]/95 p-8 shadow-2xl shadow-purple-950/40">
        <header className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-purple-300">
            Veylora
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            Buat Akun Baru
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Lindungi kredensial dan privasi digital Anda
          </p>
        </header>

        <FormDaftar />
      </section>
    </main>
  );
}
