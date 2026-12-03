import { CircleCheckIcon, OctagonAlertIcon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import type React from "react";
import { Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily, rupiah } from "../theme";

type Status = "normal" | "warning" | "over";

// Warna & teks status sama dengan src/components/anggaran/budget-meter.tsx dan statusText() di lib/budget.ts.
const STYLE: Record<Status, { fill: string; text: string; Icon: typeof CircleCheckIcon }> = {
  normal: { fill: "bg-emerald-600", text: "text-emerald-700", Icon: CircleCheckIcon },
  warning: { fill: "bg-amber-700", text: "text-amber-700", Icon: TriangleAlertIcon },
  over: { fill: "bg-red-600", text: "text-red-700", Icon: OctagonAlertIcon },
};

const Budget: React.FC<{
  readonly name: string;
  readonly percent: number;
  readonly status: Status;
  readonly label: string;
  readonly progress: number;
}> = ({ name, percent, status, label, progress }) => {
  const { fill, text, Icon } = STYLE[status];
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between text-[28px] tabular-nums">
        <span className="flex items-center gap-3 font-semibold text-foreground">
          {name}
          <span className="rounded-full bg-secondary px-3 py-0.5 text-[18px] font-semibold text-secondary-foreground">Bulanan</span>
        </span>
        <span className="font-bold text-foreground">{Math.round(percent * progress)}%</span>
      </div>
      <div className="h-4 w-full overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.min(percent, 100) * progress}%` }} />
      </div>
      <div className={`flex items-center gap-2 text-[24px] font-semibold ${text}`}>
        <Icon size={26} />
        {label}
      </div>
    </div>
  );
};

/** Scene 4 (0:30–0:42): anggaran (Aman / Hampir habis / Melebihi), peringatan anomali, ringkasan mingguan AI. */
const InsightSceneInner = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fill = interpolate(frame, [0.6 * fps, 2.2 * fps], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  return (
    <>
      <Interactive.Div
        name="Judul"
        className="absolute text-[84px] leading-none font-extrabold tracking-tight text-foreground"
        style={{
          fontFamily,
          left: 120,
          top: 100,
          opacity: interpolate(frame, [0, 0.5 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        Uangmu, <span className="text-primary">dibaca dengan cerdas.</span>
      </Interactive.Div>

      {/* Kartu anggaran */}
      <Interactive.Div
        name="Kartu anggaran"
        className="absolute flex flex-col gap-8 rounded-[36px] bg-card p-10 shadow-xl ring-2 ring-border"
        style={{
          fontFamily,
          left: 120,
          top: 260,
          width: 800,
          opacity: interpolate(frame, [0.2 * fps, 0.8 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          translate: interpolate(frame, [0.2 * fps, 1 * fps], ["0px 40px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
          }),
        }}
      >
        <div className="text-[40px] font-bold text-foreground">Anggaran November</div>
        <Budget name="🛵 Transport" percent={45} status="normal" label={`Aman · sisa ${rupiah(165000)}`} progress={fill} />
        <Budget name="🎮 Hiburan" percent={93} status="warning" label={`Hampir habis · sisa ${rupiah(10000)}`} progress={fill} />
        <Budget name="🍚 Makan" percent={105} status="over" label={`Melebihi ${rupiah(30000)}`} progress={fill} />
      </Interactive.Div>

      {/* Peringatan anomali */}
      <Interactive.Div
        name="Peringatan tidak biasa"
        className="absolute flex flex-col gap-4 rounded-[32px] border-2 border-amber-700/30 bg-amber-50 p-9"
        style={{
          fontFamily,
          left: 980,
          top: 260,
          width: 820,
          opacity: interpolate(frame, [2.4 * fps, 3 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          translate: interpolate(frame, [2.4 * fps, 3.2 * fps], ["60px 0px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
          }),
        }}
      >
        <div className="flex items-center gap-3 text-[36px] font-bold text-amber-800">
          <TriangleAlertIcon size={38} />
          Pengeluaran tidak biasa
        </div>
        <div className="text-[30px] leading-snug text-foreground">
          Pengeluaran Makan minggu ini <b>Rp 420.000</b>, biasanya sekitar Rp 110.000 (<b>3,8× biasanya</b>).
        </div>
        <div className="text-[22px] font-medium text-amber-800/80">Dibanding kebiasaanmu 8 minggu terakhir</div>
      </Interactive.Div>

      {/* Ringkasan mingguan AI */}
      <Interactive.Div
        name="Ringkasan mingguan"
        className="absolute flex flex-col gap-4 rounded-[32px] bg-card p-9 shadow-xl ring-2 ring-border"
        style={{
          fontFamily,
          left: 980,
          top: 610,
          width: 820,
          opacity: interpolate(frame, [4.4 * fps, 5 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          translate: interpolate(frame, [4.4 * fps, 5.2 * fps], ["60px 0px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
          }),
        }}
      >
        <div className="flex items-center gap-3 text-[34px] font-bold text-foreground">
          <SparklesIcon size={34} className="text-primary" />
          Ringkasan minggu lalu
          <span className="text-[24px] font-medium text-muted-foreground">· setiap Senin</span>
        </div>
        <div className="text-[28px] leading-snug text-foreground/85">
          Pengeluaranmu Rp 640.000, naik 18% dari rata-rata. Makan paling besar.{" "}
          <b className="text-primary">Saran: batasi Makan Rp 100.000 per minggu.</b>
        </div>
      </Interactive.Div>
    </>
  );
};

export const InsightScene = Interactive.create({
  Component: InsightSceneInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
