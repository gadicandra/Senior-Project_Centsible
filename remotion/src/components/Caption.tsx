import type React from "react";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "../theme";

/** Teks penjelasan di sisi kanan scene: label kecil, judul, dan poin. Muncul dengan spring halus. */
export const Caption: React.FC<{
  readonly eyebrow: string;
  readonly title: React.ReactNode;
  readonly points: readonly string[];
  readonly delayInSeconds?: number;
}> = ({ eyebrow, title, points, delayInSeconds = 0.3 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = delayInSeconds * fps;
  return (
    <div className="absolute flex flex-col gap-7" style={{ fontFamily, left: 820, top: 230, width: 960 }}>
      <div
        className="text-[30px] font-bold tracking-[0.18em] text-primary uppercase"
        style={{
          opacity: interpolate(frame, [start, start + 0.5 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        {eyebrow}
      </div>
      <div
        className="text-[84px] leading-[1.05] font-extrabold tracking-tight text-foreground"
        style={{
          opacity: interpolate(frame, [start, start + 0.6 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          translate: interpolate(frame, [start, start + 0.8 * fps], ["0px 30px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
          }),
        }}
      >
        {title}
      </div>
      <div className="flex flex-col gap-4">
        {points.map((p, i) => {
          const s = start + (0.8 + i * 0.35) * fps;
          return (
            <div
              key={p}
              className="flex items-start gap-4 text-[44px] leading-snug font-medium text-foreground/85"
              style={{
                opacity: interpolate(frame, [s, s + 0.5 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                translate: interpolate(frame, [s, s + 0.6 * fps], ["24px 0px", "0px 0px"], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                  easing: Easing.spring({ damping: 200 }),
                }),
              }}
            >
              <span className="mt-[18px] size-3 shrink-0 rounded-full bg-primary" />
              <span>{p}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
