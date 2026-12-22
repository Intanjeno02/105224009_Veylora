"use client";

import { useActionState } from "react";
import { buatItem, type BuatItemState } from "./actions";
import { KATEGORI_VAULT_ITEM } from "@/lib/skema-item";

const initialState: BuatItemState = {};

export default function FormTambahItem() {
  const [state, formAction, isPending] = useActionState(buatItem, initialState);

  return (
    <form
      action={formAction}
      aria-label="Formulir Tambah Item"
      className="space-y-4 rounded-2xl border border-purple-100 bg-white p-6 shadow-sm"
    >
      <h2 className="text-lg font-bold text-purple-950">Tambah Item Brankas</h2>

      {state.message && (
        <p
          role={state.status === "ok" ? "status" : "alert"}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
            state.status === "ok"
              ? "bg-emerald-50 text-emerald-800"
              : "bg-rose-50 text-rose-700"
          }`}
        >
          {state.message}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="item-name"
            className="mb-1.5 block text-sm font-semibold text-purple-950"
          >
            Nama Layanan
          </label>
          <input
            id="item-name"
            name="name"
            type="text"
            required
            minLength={3}
            maxLength={100}
            placeholder="Contoh: GitHub"
            className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm text-purple-950"
          />
        </div>

        <div>
          <label
            htmlFor="item-username"
            className="mb-1.5 block text-sm font-semibold text-purple-950"
          >
            Username Akun
          </label>
          <input
            id="item-username"
            name="username"
            type="text"
            required
            maxLength={100}
            placeholder="Contoh: ani_dev"
            className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm text-purple-950"
          />
        </div>

        <div>
          <label
            htmlFor="item-url"
            className="mb-1.5 block text-sm font-semibold text-purple-950"
          >
            URL Layanan
          </label>
          <input
            id="item-url"
            name="url"
            type="url"
            required
            placeholder="https://github.com"
            className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm text-purple-950"
          />
        </div>

        <div>
          <label
            htmlFor="item-category"
            className="mb-1.5 block text-sm font-semibold text-purple-950"
          >
            Kategori
          </label>
          <select
            id="item-category"
            name="category"
            defaultValue="Pengembangan"
            className="w-full rounded-xl border border-purple-200 px-3.5 py-2.5 text-sm text-purple-950"
          >
            {KATEGORI_VAULT_ITEM.map((kat) => (
              <option key={kat} value={kat}>
                {kat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-60"
      >
        {isPending ? "Menyimpan..." : "Simpan Item"}
      </button>
    </form>
  );
}
