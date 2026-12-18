"use client";

import { useEffect } from "react";

export default function UsersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const retry = reset;

  useEffect(() => {
    console.error("galat katalog", error.digest);
  }, [error.digest]);

  return (
    <main
      role="alert"
      className="flex min-h-[60vh] items-center justify-center bg-[#f7f5fb] px-4 py-8 text-slate-800"
    >
      <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold text-rose-700">
          Katalog gagal dimuat
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Periksa koneksi Anda, lalu coba lagi.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-6 rounded-xl bg-purple-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-800"
        >
          Coba lagi
        </button>
      </div>
    </main>
  );
}
