import { Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ArchDiagram, along, type NodeId, type Pt } from "../components/ArchDiagram";
import { fontFamily } from "../theme";

type Move = { at: number; dur: number; route: readonly Pt[]; label: string; tone?: "primary" | "amber" | "green" };
type Step = { at: number; end: number; target: NodeId; caption: string; moves: Move[] };

// Satu transaksi "beli bensin gocap kemarin" dari ketikan sampai tersimpan, lalu job mingguan.
const STEPS: Step[] = [
  {
    at: 0.8, end: 2.6, target: "next",
    caption: "Kalimat dikirim lewat HTTPS; Caddy meneruskannya ke Next.js.",
    moves: [{ at: 0.8, dur: 1.6, route: [[300, 505], [1090, 505]], label: "“beli bensin gocap kemarin”" }],
  },
  {
    at: 2.8, end: 5.0, target: "foundry",
    caption: "Next.js meminta gpt-4.1-mini membaca kalimat, hasilnya JSON.",
    moves: [
      { at: 2.8, dur: 1.0, route: [[1090, 470], [1280, 430], [1650, 395]], label: "teks" },
      { at: 4.0, dur: 1.0, route: [[1650, 395], [1280, 430], [1090, 470]], label: "{ 50000, Transport }", tone: "amber" },
    ],
  },
  {
    at: 5.2, end: 6.6, target: "next",
    caption: "Server memvalidasi skema (Zod) dan mengecek ulang nominal.",
    moves: [{ at: 5.2, dur: 1.2, route: [[1090, 505]], label: "✓ gocap = 50.000", tone: "green" }],
  },
  {
    at: 6.8, end: 8.2, target: "user",
    caption: "Kartu konfirmasi tampil. Belum ada yang tersimpan.",
    moves: [{ at: 6.8, dur: 1.4, route: [[1090, 560], [220, 560]], label: "Kartu konfirmasi" }],
  },
  {
    at: 8.4, end: 10.6, target: "supabase",
    caption: "Pengguna menekan Simpan; transaksi ditulis lewat withRls(), RLS menjaga data per pengguna.",
    moves: [{ at: 8.4, dur: 2.0, route: [[220, 505], [1090, 505], [1280, 580], [1650, 635]], label: "Simpan ✓", tone: "green" }],
  },
  {
    at: 10.8, end: 13.4, target: "foundry",
    caption: "Tiap Senin, GitHub Actions memicu ringkasan; AI merangkai satu saran anggaran.",
    moves: [{ at: 10.8, dur: 2.4, route: [[1090, 900], [1090, 630], [1280, 430], [1650, 395]], label: "Ringkasan mingguan" }],
  },
];

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const TONE = {
  primary: "bg-primary text-primary-foreground",
  amber: "bg-amber-300 text-foreground",
  green: "bg-emerald-600 text-white",
} as const;

/** Scene 6: paket data berjalan di diagram arsitektur, langkah demi langkah. */
const DataFlowSceneInner = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const highlight: Partial<Record<NodeId, number>> = {};
  for (const s of STEPS) {
    const arrive = (s.moves[s.moves.length - 1].at + s.moves[s.moves.length - 1].dur) * fps;
    const hold = Math.max(s.end * fps, arrive + 10);
    const v = interpolate(frame, [arrive - 6, arrive, hold, hold + 8], [0, 1, 1, 0], clamp);
    highlight[s.target] = Math.max(highlight[s.target] ?? 0, v);
  }

  return (
    <>
      <Interactive.Div name="Langkah" className="absolute" style={{ fontFamily, left: 90, top: 70, width: 1740, height: 200 }}>
        <div
          className="absolute text-[30px] font-bold tracking-[0.18em] text-primary uppercase"
          style={{ opacity: interpolate(frame, [0, 0.5 * fps], [0, 1], clamp) }}
        >
          Perjalanan data
        </div>
        {STEPS.map((s, i) => {
          const next = STEPS[i + 1]?.at ?? 99;
          return (
            <div
              key={s.caption}
              className="absolute top-12 flex items-start gap-6"
              style={{
                // Keluar penuh sebelum langkah berikutnya masuk, supaya dua kalimat tidak pernah bertumpuk.
                opacity: interpolate(t, [s.at, s.at + 0.25, next - 0.25, next], [0, 1, 1, 0], clamp),
                translate: `0px ${interpolate(t, [s.at, s.at + 0.3], [20, 0], clamp)}px`,
              }}
            >
              <span className="flex size-[76px] shrink-0 items-center justify-center rounded-full bg-primary text-[40px] font-extrabold text-primary-foreground">
                {i + 1}
              </span>
              <span className="text-[50px] leading-[1.15] font-extrabold tracking-tight text-foreground">{s.caption}</span>
            </div>
          );
        })}
      </Interactive.Div>

      <ArchDiagram revealAt={() => -1} highlight={highlight} />

      {/* Paket data */}
      {STEPS.flatMap((s) => s.moves).map((m) => {
        const k = interpolate(t, [m.at, m.at + m.dur], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
        const [x, y] = along(m.route, k);
        // Paket memudar begitu tiba agar tidak menutupi judul node; node tujuan yang lalu berpendar.
        const opacity = interpolate(t, [m.at - 0.15, m.at, m.at + m.dur - 0.1, m.at + m.dur + 0.2], [0, 1, 1, 0], clamp);
        return (
          <div
            key={`${m.at}-${m.label}`}
            className={`absolute rounded-full px-6 py-3 text-[28px] font-bold whitespace-nowrap shadow-xl ${TONE[m.tone ?? "primary"]}`}
            style={{ fontFamily, left: x, top: y, translate: "-50% -50%", opacity, outline: "4px solid white" }}
          >
            {m.label}
          </div>
        );
      })}
    </>
  );
};

export const DataFlowScene = Interactive.create({
  Component: DataFlowSceneInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
