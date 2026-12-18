"use client";

import { useActionState } from "react";
import Link from "next/link";
import { masuk, type AuthActionState } from "../actions";

const initialState: AuthActionState = {};

export default function FormMasuk() {
  const [state, formAction, isPending] = useActionState(masuk, initialState);

  return (
    <form action={formAction} className="space-y-5">
      {state.error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {state.error}
        </p>
      )}

      <div>
        <label
          htmlFor="email"
          className="mb-2 block text-xs font-semibold uppercase tracking-wider text-purple-200/80"
        >
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@contoh.com"
          className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-slate-400 outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-2 block text-xs font-semibold uppercase tracking-wider text-purple-200/80"
        >
          Kata Sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          maxLength={128}
          placeholder="Masukkan kata sandi Anda"
          className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-slate-400 outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-purple-600 to-fuchsia-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-purple-900/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Memproses..." : "Masuk"}
      </button>

      <p className="text-center text-sm text-slate-400">
        Belum punya akun?{" "}
        <Link
          href="/daftar"
          className="font-semibold text-purple-300 hover:text-purple-200"
        >
          Daftar sekarang
        </Link>
      </p>
    </form>
  );
}
