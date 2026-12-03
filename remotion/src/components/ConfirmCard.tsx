import { CircleCheckIcon } from "lucide-react";
import type React from "react";

/** Kartu konfirmasi hasil baca AI (src/components/ai-input/confirm-card.tsx), versi statis. */
export const ConfirmCard: React.FC<{
  readonly raw: string;
  readonly amount: string;
  readonly badge?: string;
  readonly category: string;
  readonly wallet: string;
  readonly date: string;
  readonly pressed?: boolean;
  readonly style?: React.CSSProperties;
}> = ({ raw, amount, badge, category, wallet, date, pressed = false, style }) => (
  <div className="absolute inset-x-4 bottom-6 flex flex-col gap-4 rounded-[26px] bg-card p-5 shadow-[0_-10px_40px_rgba(30,20,90,0.18)]" style={style}>
    <div className="text-[19px] font-bold text-foreground">Periksa hasil baca AI</div>
    <div className="border-l-[3px] border-border pl-3 text-[15px] text-muted-foreground italic">{raw}</div>
    <Field label="Nominal (Rp)">
      <span className="text-[22px] font-bold text-foreground tabular-nums">{amount}</span>
      {badge && (
        <span className="ml-auto flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-semibold text-emerald-700">
          <CircleCheckIcon size={14} />
          {badge}
        </span>
      )}
    </Field>
    <div className="grid grid-cols-2 gap-3">
      <Field label="Kategori">
        <span className="text-[16px] font-semibold text-foreground">{category}</span>
      </Field>
      <Field label="Dompet">
        <span className="text-[16px] font-semibold text-foreground">{wallet}</span>
      </Field>
    </div>
    <Field label="Tanggal">
      <span className="text-[16px] font-semibold text-foreground">{date}</span>
    </Field>
    <div className="flex gap-2">
      <div className="flex h-12 flex-1 items-center justify-center rounded-full border-2 border-border text-[15px] font-semibold text-foreground">
        Batal
      </div>
      <div
        className="flex h-12 flex-[1.4] items-center justify-center rounded-full bg-primary text-[16px] font-bold text-primary-foreground"
        style={{ scale: pressed ? "0.95" : "1", filter: pressed ? "brightness(0.9)" : "none" }}
      >
        Simpan
      </div>
    </div>
  </div>
);

const Field: React.FC<{ readonly label: string; readonly children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col gap-1">
    <span className="text-[12px] font-medium text-muted-foreground">{label}</span>
    <div className="flex min-h-11 items-center rounded-xl border-2 border-border px-3">{children}</div>
  </div>
);
