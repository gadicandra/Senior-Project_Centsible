import { Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ArchDiagram } from "../components/ArchDiagram";
import { fontFamily } from "../theme";

// Urutan kemunculan mengikuti arah request: pengguna → proxy → aplikasi → layanan terkelola → penjadwal.
const REVEAL: Record<string, number> = {
  user: 0.5, https: 1.0, vm: 1.2, caddy: 1.4, proxy: 2.0, next: 2.2,
  ai: 3.0, db: 3.2, foundry: 3.4, supabase: 3.7, gha: 4.4, cron: 4.9,
};

/** Scene 5: diagram arsitektur tersusun satu per satu. */
const ArchitectureSceneInner = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

  return (
    <>
      <Interactive.Div name="Judul" className="absolute flex flex-col gap-3" style={{ fontFamily, left: 90, top: 70, width: 1740 }}>
        <div
          className="text-[30px] font-bold tracking-[0.18em] text-primary uppercase"
          style={{ opacity: interpolate(frame, [0, 0.5 * fps], [0, 1], clamp) }}
        >
          Arsitektur sistem
        </div>
        <div
          className="text-[68px] leading-[1.05] font-extrabold tracking-tight text-foreground"
          style={{
            opacity: interpolate(frame, [0.1 * fps, 0.7 * fps], [0, 1], clamp),
            translate: interpolate(frame, [0.1 * fps, 0.9 * fps], ["0px 30px", "0px 0px"], {
              ...clamp,
              easing: Easing.spring({ damping: 200 }),
            }),
          }}
        >
          Satu server, dua layanan terkelola.
        </div>
      </Interactive.Div>
      <ArchDiagram revealAt={(k) => REVEAL[k] ?? 0} />
    </>
  );
};

export const ArchitectureScene = Interactive.create({
  Component: ArchitectureSceneInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
