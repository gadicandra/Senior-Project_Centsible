import type { LucideIcon } from "lucide-react";
import { ClockIcon, CodeIcon, DatabaseIcon, ShieldCheckIcon, SmartphoneIcon, SparklesIcon } from "lucide-react";
import type React from "react";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "../theme";

/**
 * Diagram arsitektur yang sama dengan slide Canva (docs/README §arsitektur), dipakai dua scene:
 * ArchitectureScene menyusunnya satu per satu, DataFlowScene menjalankan paket data di atasnya.
 */
export type Pt = readonly [number, number];
export type NodeId = "user" | "caddy" | "next" | "foundry" | "supabase" | "gha";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const NODES: Record<
  NodeId,
  { x: number; y: number; w: number; h: number; Icon: LucideIcon; title: string; lines: string[]; tone: "dark" | "light" | "accent" }
> = {
  user: { x: 90, y: 420, w: 260, h: 170, Icon: SmartphoneIcon, title: "Pengguna", lines: ["Browser HP / laptop"], tone: "dark" },
  caddy: { x: 480, y: 420, w: 300, h: 170, Icon: ShieldCheckIcon, title: "Caddy", lines: ["Reverse proxy", "HTTPS otomatis"], tone: "light" },
  next: { x: 900, y: 380, w: 380, h: 250, Icon: CodeIcon, title: "Next.js 16", lines: ["Halaman & API", "Validasi Zod", "withRls() → query"], tone: "light" },
  foundry: { x: 1450, y: 300, w: 400, h: 190, Icon: SparklesIcon, title: "Azure Foundry", lines: ["gpt-4.1-mini · baca kalimat", "whisper · suara → teks"], tone: "accent" },
  supabase: { x: 1450, y: 540, w: 400, h: 190, Icon: DatabaseIcon, title: "Supabase", lines: ["Auth (email, Google)", "Postgres + RLS"], tone: "dark" },
  gha: { x: 900, y: 830, w: 380, h: 140, Icon: ClockIcon, title: "GitHub Actions", lines: ["Cron Senin 06.00 WIB"], tone: "light" },
};

const EDGES: { id: string; from: Pt; to: Pt; label?: string }[] = [
  { id: "https", from: [350, 505], to: [480, 505], label: "HTTPS" },
  { id: "proxy", from: [780, 505], to: [900, 505] },
  { id: "ai", from: [1280, 430], to: [1450, 395] },
  { id: "db", from: [1280, 580], to: [1450, 635] },
  { id: "cron", from: [1090, 830], to: [1090, 630], label: "/api/cron/weekly" },
];

/** Titik pada polyline `pts` di posisi t (0..1) menurut panjang lintasan. */
export const along = (pts: readonly Pt[], t: number): Pt => {
  const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = t * segs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const k = segs[i] ? Math.min(1, d / segs[i]) : 1;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
};

export const ArchDiagram: React.FC<{
  /** Detik kemunculan tiap node/edge/"vm"; nilai negatif = sudah tampil sejak awal. */
  readonly revealAt: (key: string) => number;
  /** Kekuatan sorotan per node, 0..1. */
  readonly highlight?: Partial<Record<NodeId, number>>;
}> = ({ revealAt, highlight = {} }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = (key: string, dur = 0.6) => {
    const s = revealAt(key) * fps;
    return interpolate(frame, [s, s + dur * fps], [0, 1], { ...clamp, easing: Easing.spring({ damping: 200 }) });
  };

  return (
    <div className="absolute inset-0" style={{ fontFamily }}>
      {/* Kontainer VM */}
      <div
        className="absolute rounded-[36px] border-[3px] border-dashed border-primary/45 bg-secondary/60"
        style={{ left: 430, top: 320, width: 900, height: 400, opacity: p("vm") }}
      >
        <div className="absolute top-5 left-7 text-[26px] font-bold text-primary">Azure VM · Docker Compose</div>
      </div>

      {/* Panah: digambar dari pangkal ke ujung */}
      <svg className="absolute inset-0" width={1920} height={1080}>
        {EDGES.map(({ id, from, to, label }) => {
          const k = p(id, 0.7);
          const end = along([from, to], k);
          const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
          const tip = (dx: number, dy: number) =>
            `${to[0] + dx * Math.cos(angle) - dy * Math.sin(angle)},${to[1] + dx * Math.sin(angle) + dy * Math.cos(angle)}`;
          return (
            <g key={id} className="text-primary">
              <line x1={from[0]} y1={from[1]} x2={end[0]} y2={end[1]} stroke="currentColor" strokeWidth={5} strokeLinecap="round" />
              <polygon
                points={`${tip(2, 0)} ${tip(-22, -13)} ${tip(-22, 13)}`}
                fill="currentColor"
                opacity={interpolate(k, [0.85, 1], [0, 1], clamp)}
              />
              {label && (
                <text
                  x={(from[0] + to[0]) / 2 + (from[0] === to[0] ? 18 : 0)}
                  y={(from[1] + to[1]) / 2 - (from[0] === to[0] ? 0 : 18)}
                  textAnchor={from[0] === to[0] ? "start" : "middle"}
                  fontSize={24}
                  fontWeight={600}
                  fill="currentColor"
                  opacity={k}
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Node */}
      {(Object.keys(NODES) as NodeId[]).map((id) => {
        const { x, y, w, h, Icon, title, lines, tone } = NODES[id];
        const k = p(id);
        const glow = highlight[id] ?? 0;
        const toneCls =
          tone === "dark"
            ? "bg-primary text-primary-foreground"
            : tone === "accent"
              ? "bg-amber-300 text-foreground"
              : "bg-card text-foreground border-[3px] border-primary/35";
        return (
          <div
            key={id}
            className={`absolute flex flex-col justify-center gap-2 rounded-[28px] px-7 ${toneCls}`}
            style={{
              left: x,
              top: y,
              width: w,
              height: h,
              opacity: k,
              translate: `0px ${(1 - k) * 30}px`,
              scale: String(1 + 0.04 * glow),
              boxShadow: `0 0 0 ${8 * glow}px oklch(0.55 0.2 275 / 0.35), 0 24px 50px -24px rgba(49,39,140,.45)`,
            }}
          >
            <div className="flex items-center gap-3">
              <Icon size={34} strokeWidth={2.4} />
              <span className="text-[34px] leading-none font-extrabold">{title}</span>
            </div>
            {lines.map((l) => (
              <div key={l} className="text-[23px] leading-tight font-medium opacity-85">
                {l}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
};
