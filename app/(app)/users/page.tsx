import { Suspense } from "react";
import { daftarUsersPublik } from "@/lib/layanan/users";
import KartuCuaca from "@/components/KartuCuaca";

async function DaftarPenggunaTercache() {
  const { items, diambilPada } = await daftarUsersPublik();
  const waktuWib = new Date(diambilPada).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
  });

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm">
        <p className="text-sm font-medium text-purple-900">
          Data diambil pukul {waktuWib} WIB
        </p>
        <p className="mt-1 text-xs text-purple-900/60">
          Total pengguna terdaftar: {items.length}
        </p>
      </div>

      <Suspense
        fallback={
          <p className="rounded-2xl border border-purple-100 bg-white px-5 py-4 text-sm text-purple-900/60 shadow-sm">
            Memuat suhu kampus…
          </p>
        }
      >
        <KartuCuaca />
      </Suspense>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-purple-100 bg-white p-8 text-center text-sm text-purple-900/60 shadow-sm">
          Belum ada data pengguna di basis data.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((user) => (
            <article
              key={user.id}
              className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm transition hover:border-purple-300"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-purple-950">
                    {user.settings?.displayName ?? user.username}
                  </h2>
                  <p className="text-xs text-purple-900/60">@{user.username}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    user.settings?.notifications
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-slate-100 text-slate-600 border border-slate-200"
                  }`}
                >
                  {user.settings?.notifications
                    ? "Notifikasi Aktif"
                    : "Notifikasi Nonaktif"}
                </span>
              </div>
              <p className="mt-3 font-mono text-[11px] text-purple-900/50">
                ID: {user.id}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function UsersCatalogPage() {
  return (
    <main className="min-h-screen bg-[#f7f5fb] px-4 py-8 text-slate-800 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <p className="mb-2 text-sm font-semibold text-purple-700">
            Personal Security Assistant
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-purple-950">
            Daftar Pengguna Veylora
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-purple-900/60">
            Menampilkan daftar pengguna dari PostgreSQL menggunakan Next.js
            Cache Components dan revalidasi tag.
          </p>
        </header>

        <Suspense
          fallback={
            <div className="rounded-2xl border border-purple-100 bg-white p-6 text-sm text-purple-900/60 shadow-sm">
              Memuat daftar pengguna...
            </div>
          }
        >
          <DaftarPenggunaTercache />
        </Suspense>
      </div>
    </main>
  );
}
