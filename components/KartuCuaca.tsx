import { ambilCuaca } from "@/lib/eksternal/cuaca";

/**
 * Server Component async untuk menampilkan suhu terkini di sekitar kampus.
 * Tidak di-cache; dibungkus <Suspense> oleh halaman pemanggil.
 */
export default async function KartuCuaca() {
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return (
      <p
        role="status"
        className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm font-medium text-amber-900 shadow-sm"
      >
        Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.
      </p>
    );
  }

  const jam = cuaca.waktu.split("T")[1]?.slice(0, 5) ?? cuaca.waktu;

  return (
    <p className="rounded-2xl border border-purple-100 bg-white px-5 py-4 text-sm font-medium text-purple-950 shadow-sm">
      Suhu di sekitar kampus: {cuaca.suhuC} °C (data pukul {jam} WIB, sumber
      Open-Meteo)
    </p>
  );
}
