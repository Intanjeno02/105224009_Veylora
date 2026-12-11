import type { Metadata } from "next";
import FormMasuk from "./formmasuk";

export const metadata: Metadata = {
  title: "Masuk — Veylora",
  description: "Masuk ke akun Veylora Personal Security Assistant Anda.",
};

export default function MasukPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#08070d] px-4 py-10 text-white">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-[#12101b]/95 p-8 shadow-2xl shadow-purple-950/40">
        <header className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-purple-300">
            Veylora
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            Masuk ke Akun
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Asisten Keamanan Digital Pribadi Anda
          </p>
        </header>

        <FormMasuk />
      </section>
    </main>
  );
}
