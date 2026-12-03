import { loadFont } from "@remotion/google-fonts/PlusJakartaSans";

// Plus Jakarta Sans = typeface tunggal aplikasi (src/components/layout/fonts.ts).
export const { fontFamily } = loadFont("normal", {
  weights: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
});

/** Sama dengan formatRupiah di aplikasi: "Rp 50.000" (spasi biasa supaya aman di semua font). */
export const rupiah = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;
