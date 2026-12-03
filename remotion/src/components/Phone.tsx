import type React from "react";

/**
 * Bingkai ponsel 390×844 (viewport yang dipakai smoke test aplikasi), diskalakan agar muat di 1080p.
 * Isi di dalamnya memakai ukuran asli aplikasi (px pada lebar 390).
 */
export const Phone: React.FC<{
  readonly children: React.ReactNode;
  readonly scale?: number;
  readonly style?: React.CSSProperties;
}> = ({ children, scale = 1.15, style }) => (
  <div
    style={{
      width: 390,
      height: 844,
      scale: String(scale),
      borderRadius: 54,
      padding: 12,
      background: "#14121f",
      boxShadow: "0 40px 90px -20px rgba(49, 39, 140, 0.45), 0 0 0 2px #2c2840",
      ...style,
    }}
  >
    <div className="relative h-full w-full overflow-hidden rounded-[42px] bg-background">
      {/* Status bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex h-11 items-center justify-between px-7 text-[13px] font-semibold text-foreground">
        <span>09.41</span>
        <div className="h-6 w-24 rounded-full bg-[#14121f]" />
        <span>5G · 100%</span>
      </div>
      {children}
    </div>
  </div>
);
