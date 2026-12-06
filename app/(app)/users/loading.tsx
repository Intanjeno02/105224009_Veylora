export default function UsersLoading() {
  return (
    <main
      aria-busy="true"
      className="min-h-screen bg-[#f7f5fb] px-4 py-8 text-slate-800 sm:px-6 lg:px-8"
    >
      <p className="sr-only">Memuat katalog…</p>

      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-3">
          <div className="h-4 w-44 animate-pulse rounded bg-purple-200/70" />
          <div className="h-9 w-72 animate-pulse rounded-lg bg-purple-200/80" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-purple-100" />
        </header>

        <div className="h-20 animate-pulse rounded-2xl border border-purple-100 bg-white p-5 shadow-sm" />
        <div className="h-14 animate-pulse rounded-2xl border border-purple-100 bg-white p-5 shadow-sm" />

        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl border border-purple-100 bg-white p-5 shadow-sm"
            />
          ))}
        </div>
      </div>
    </main>
  );
}
