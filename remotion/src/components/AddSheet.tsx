import { MicIcon, SendHorizontalIcon, SparklesIcon } from "lucide-react";
import type React from "react";

/** Layar "Tambah transaksi" aplikasi (src/components/ai-input/add-sheet.tsx), versi statis. */
export const AddSheet: React.FC<{
  readonly text: string;
  readonly caret: boolean;
  readonly micActive?: boolean;
  readonly micScale?: number;
}> = ({ text, caret, micActive = false, micScale = 1 }) => (
  <div className="absolute inset-x-0 top-0 bottom-0 bg-background">
    <div className="bg-gradient-to-br from-hero-from to-hero-to px-6 pt-20 pb-14 text-center text-hero-foreground">
      <div className="text-[22px] font-semibold">Tambah transaksi</div>
      <div className="mt-2 text-[15px] opacity-85">
        Ketik atau ucapkan seperti biasa, mis. “beli bensin gocap kemarin”
      </div>
      <SparklesIcon className="mx-auto mt-5" size={34} />
    </div>
    <div className="-mt-6 flex flex-col gap-5 rounded-t-[28px] bg-card px-5 pt-6 pb-6">
      <div className="flex gap-2">
        <div className="flex min-h-12 min-w-0 flex-1 items-center overflow-hidden rounded-full border-2 border-primary px-4 text-[15px] text-foreground">
          {text ? (
            // Teks panjang tetap terbaca utuh: ukuran mengecil, bukan terpotong.
            <span className="whitespace-nowrap" style={{ fontSize: text.length > 26 ? 12 : text.length > 22 ? 13.5 : 15 }}>
              {text}
            </span>
          ) : (
            <span className="whitespace-nowrap text-muted-foreground">Ketik transaksi… mis. makan siang 25rb</span>
          )}
          {caret && <span className="ml-0.5 inline-block h-5 w-[2px] bg-primary" />}
        </div>
        <div
          className={`flex size-12 shrink-0 items-center justify-center rounded-full ${micActive ? "bg-red-600 text-white" : "bg-secondary text-secondary-foreground"}`}
          style={{ scale: String(micScale) }}
        >
          <MicIcon size={22} />
        </div>
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <SendHorizontalIcon size={22} />
        </div>
      </div>
      <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        atau
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex h-12 items-center justify-center rounded-full border-2 border-border text-[15px] font-semibold text-foreground">
        Isi form manual
      </div>
    </div>
  </div>
);
