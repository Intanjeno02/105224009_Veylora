"use client";

import { useFormStatus } from "react-dom";
import { keluar } from "@/app/(auth)/actions";

function SubmitKeluarButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Keluar..." : "Keluar"}
    </button>
  );
}

export default function TombolKeluar() {
  return (
    <form action={keluar}>
      <SubmitKeluarButton />
    </form>
  );
}
