import { GlobeIcon, ShieldCheckIcon, TargetIcon, ZapIcon } from "lucide-react";
import type React from "react";
import { Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "../theme";

const Metric: React.FC<{
  readonly Icon: typeof ZapIcon;
  readonly value: string;
  readonly label: string;
  readonly note: string;
  readonly at: number;
}> = ({ Icon, value, label, note, at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = at * fps;
  return (
    <div
      className="flex flex-1 flex-col gap-4 rounded-[32px] bg-white/10 p-9 ring-2 ring-white/20"
      style={{
        opacity: interpolate(frame, [start, start + 0.5 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        translate: interpolate(frame, [start, start + 0.7 * fps], ["0px 40px", "0px 0px"], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 200 }),
        }),
      }}
    >
      <Icon size={52} />
      <div className="text-[76px] leading-none font-extrabold tracking-tight">{value}</div>
      <div className="text-[36px] font-bold">{label}</div>
      <div className="text-[26px] leading-snug opacity-80">{note}</div>
    </div>
  );
};

/** Scene 5 (0:42–0:52): tiga metrik, lalu URL, repo, dan kredit kelompok. */
const ClosingSceneInner = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <>
      <Interactive.Div
        name="Metrik"
        className="absolute flex gap-8 text-hero-foreground"
        style={{
          fontFamily,
          left: 120,
          top: 300,
          width: 1680,
          opacity: interpolate(frame, [4.6 * fps, 5.2 * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        <Metric Icon={ZapIcon} value="±1 detik" label="Kalimat → kartu" note="Dari kalimat sampai kartu konfirmasi (p95 1,3 dtk)" at={0.2} />
        <Metric Icon={TargetIcon} value="100%" label="Akurasi nominal" note="88,9% nominal + kategori benar tanpa koreksi (99 kalimat uji)" at={0.7} />
        <Metric Icon={ShieldCheckIcon} value="PWA + RLS" label="Offline & aman" note="Bisa dipakai offline, data terkunci per pengguna" at={1.2} />
      </Interactive.Div>

      <Interactive.Div
        name="Penutup"
        className="absolute inset-0 flex flex-col items-center justify-center gap-8 text-center text-hero-foreground"
        style={{
          fontFamily,
          opacity: interpolate(frame, [5 * fps, 5.8 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          scale: interpolate(frame, [5 * fps, 6.2 * fps], [0.92, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
            output: "perceptual-scale",
          }),
        }}
      >
        <div className="flex items-center gap-6">
          <div className="flex size-28 items-center justify-center rounded-[32px] bg-white text-[68px] font-extrabold text-primary">¢</div>
          <div className="text-[110px] leading-none font-extrabold tracking-tight">Centsible</div>
        </div>
        <div className="text-[48px] font-semibold opacity-90">Jaga uangmu.</div>
        <div className="mt-4 flex items-center gap-4 rounded-full bg-white px-10 py-5 text-[40px] font-bold text-primary">
          <GlobeIcon size={42} />
          centsible-ga.japaneast.cloudapp.azure.com
        </div>
        <div className="text-[36px] font-semibold opacity-90">github.com/gadicandra/Senior-Project_Centsible</div>
        <div className="mt-6 text-[30px] opacity-80">Kelompok MDG (My Duit Gweh) · DTETI FT UGM</div>
      </Interactive.Div>
    </>
  );
};

export const ClosingScene = Interactive.create({
  Component: ClosingSceneInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
