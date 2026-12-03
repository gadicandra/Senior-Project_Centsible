import { CalendarIcon, ChevronDownIcon, WalletIcon } from "lucide-react";
import { Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "../theme";

/** Scene 1 (0:00–0:08): masalah mencatat manual → logo & tagline Centsible. */
const HookSceneInner = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <>
      {/* Form konvensional yang rumit, lalu memudar */}
      <Interactive.Div
        name="Form rumit"
        className="absolute flex flex-col gap-4 rounded-[32px] bg-card p-10 shadow-2xl"
        style={{
          left: 160,
          top: 190,
          width: 620,
          opacity: interpolate(frame, [0, 0.6 * fps, 4.2 * fps, 5 * fps], [0, 1, 1, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          rotate: interpolate(frame, [0, 0.6 * fps], ["-6deg", "-3deg"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
          }),
          filter: `blur(${interpolate(frame, [4.2 * fps, 5 * fps], [0, 8], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })}px)`,
        }}
      >
        <div style={{ fontFamily }} className="text-[30px] font-bold text-foreground">
          Tambah Pengeluaran
        </div>
        {["Nominal", "Kategori", "Sub-kategori", "Dompet", "Tanggal", "Jam", "Catatan"].map((label) => (
          <div
            key={label}
            style={{ fontFamily }}
            className="flex h-14 items-center justify-between rounded-xl border-2 border-border px-5 text-[22px] text-muted-foreground"
          >
            <span>{label}</span>
            {label === "Tanggal" ? (
              <CalendarIcon size={24} />
            ) : label === "Dompet" ? (
              <WalletIcon size={24} />
            ) : (
              <ChevronDownIcon size={24} />
            )}
          </div>
        ))}
      </Interactive.Div>

      {/* Teks hook */}
      <Interactive.Div
        name="Hook"
        className="absolute flex flex-col gap-6 text-foreground"
        style={{
          fontFamily,
          left: 900,
          top: 300,
          width: 880,
          opacity: interpolate(frame, [0.4 * fps, 1.2 * fps, 4.2 * fps, 5 * fps], [0, 1, 1, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: interpolate(frame, [0.4 * fps, 1.2 * fps], ["0px 40px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
          }),
        }}
      >
        <div className="text-[84px] leading-[1.05] font-extrabold tracking-tight">
          Catat jajan Rp 5.000 butuh <span className="text-primary">8 langkah</span> & 30 detik?
        </div>
        <div className="text-[52px] font-semibold text-muted-foreground">Pantes ditinggalin.</div>
      </Interactive.Div>

      {/* Logo & tagline */}
      <Interactive.Div
        name="Logo"
        className="absolute inset-0 flex flex-col items-center justify-center gap-8"
        style={{
          fontFamily,
          opacity: interpolate(frame, [5 * fps, 5.8 * fps], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          scale: interpolate(frame, [5 * fps, 6.2 * fps], [0.85, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
            output: "perceptual-scale",
          }),
        }}
      >
        <div className="flex size-40 items-center justify-center rounded-[44px] bg-gradient-to-br from-hero-from to-hero-to text-[96px] font-extrabold text-hero-foreground shadow-2xl">
          ¢
        </div>
        <div className="text-[120px] leading-none font-extrabold tracking-tight text-foreground">Centsible</div>
        <div className="text-[52px] font-semibold text-primary">Jaga uangmu.</div>
      </Interactive.Div>
    </>
  );
};

export const HookScene = Interactive.create({
  Component: HookSceneInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
