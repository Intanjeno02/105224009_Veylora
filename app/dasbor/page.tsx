import { Suspense } from "react";
import Link from "next/link";
import { sesiWajib } from "@/lib/dal";
import { daftarItemMilik } from "@/lib/layanan/item";
import TombolKeluar from "@/components/TombolKeluar";
import FormTambahItem from "./form-tambah-item";

async function KontenDasbor() {
  const pengguna = await sesiWajib();
  const items = await daftarItemMilik(pengguna);

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm">
        <p className="text-sm font-medium text-purple-950">
          Sesi aktif terverifikasi (ID Pemilik:{" "}
          <span className="font-mono text-purple-700">{pengguna.id}</span>)
        </p>
        <p className="mt-1 text-xs text-purple-900/60">
          Hanya item brankas milik Anda sendiri yang dimuat dari basis data.
          Total item milik Anda: {items.length}
        </p>
      </div>

      <FormTambahItem />

      {items.length === 0 ? (
        <div className="rounded-2xl border border-purple-100 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-purple-950">
            Belum ada item brankas tersimpan.
          </p>
          <p className="mt-1 text-xs text-purple-900/60">
            Tambahkan kredensial melalui API atau halaman Vault untuk mulai
            menyimpan data pribadi Anda.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm transition hover:border-purple-300"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-purple-950">
                    {item.name}
                  </h2>
                  <p className="text-xs text-purple-900/60">{item.username}</p>
                </div>
                <span className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-800">
                  {item.category}
                </span>
              </div>
              <p className="mt-3 truncate text-xs text-slate-600">{item.url}</p>
              <p className="mt-2 font-mono text-[11px] text-purple-900/50">
                ID: {item.id}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function DasborPage() {
  return (
    <main className="min-h-screen bg-[#f7f5fb] px-4 py-8 text-slate-800 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="mb-1 text-sm font-semibold text-purple-700">
              Veylora — Personal Security Assistant
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-purple-950">
              Dasbor Pribadi
            </h1>
            <p className="mt-1 text-sm text-purple-900/60">
              Data brankas terlindungi dengan isolasi kepemilikan per pengguna.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-xl border border-purple-200 bg-white px-4 py-2 text-xs font-semibold text-purple-900 transition hover:bg-purple-50"
            >
              Beranda
            </Link>
            <TombolKeluar />
          </div>
        </header>

        <Suspense
          fallback={
            <div className="rounded-2xl border border-purple-100 bg-white p-6 text-sm text-purple-900/60 shadow-sm">
              Memuat dasbor pribadi...
            </div>
          }
        >
          <KontenDasbor />
        </Suspense>
      </div>
    </main>
  );
}
