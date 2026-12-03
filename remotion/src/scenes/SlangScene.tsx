import { Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { AddSheet } from "../components/AddSheet";
import { Caption } from "../components/Caption";
import { ConfirmCard } from "../components/ConfirmCard";
import { Phone } from "../components/Phone";
import { fontFamily } from "../theme";

const SENTENCE = "beli bensin gocap kemarin";

/** Scene 2 (0:08–0:20): ketik kalimat slang → AI membaca → kartu konfirmasi → Simpan. */
const SlangSceneInner = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // ponytail: ketikan dihitung per frame (1 huruf / 2 frame); cukup untuk satu kalimat pendek.
  const typeStart = 1 * fps;
  const typed = SENTENCE.slice(0, Math.max(0, Math.floor((frame - typeStart) / 2)));
  const typingDone = typed.length === SENTENCE.length;
  const sendAt = typeStart + SENTENCE.length * 2 + 0.3 * fps;
  const cardAt = sendAt + 1 * fps;
  const tapAt = cardAt + 4.2 * fps;

  return (
    <>
      <Interactive.Div
        name="Ponsel"
        className="absolute"
        style={{
          left: 160,
          top: 118,
          translate: interpolate(frame, [0, 0.8 * fps], ["0px 60px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 200 }),
          }),
          opacity: interpolate(frame, [0, 0.5 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        <Phone>
          <div style={{ fontFamily }} className="absolute inset-0">
            <AddSheet text={typed} caret={!typingDone || frame < sendAt} />
            {/* Indikator membaca (±1 detik) */}
            <div
              className="absolute inset-x-0 top-[452px] flex items-center justify-center gap-3 text-[16px] font-medium text-primary"
              style={{
                opacity: interpolate(frame, [sendAt, sendAt + 4, cardAt - 4, cardAt], [0, 1, 1, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            >
              <span
                className="size-5 rounded-full border-[3px] border-primary/25 border-t-primary"
                style={{ rotate: `${(frame - sendAt) * 18}deg` }}
              />
              Membaca transaksi…
            </div>
            <ConfirmCard
              raw={`“${SENTENCE}”`}
              amount="Rp 50.000"
              badge="gocap = 50.000"
              category="🛵 Transport"
              wallet="Tunai"
              date="Kemarin · 28 Nov"
              pressed={frame >= tapAt && frame < tapAt + 6}
              style={{
                translate: interpolate(frame, [cardAt, cardAt + 0.7 * fps], ["0px 640px", "0px 0px"], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                  easing: Easing.spring({ damping: 200 }),
                }),
                opacity: interpolate(frame, [tapAt + 8, tapAt + 16], [1, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            />
            {/* Toast tersimpan */}
            <div
              className="absolute inset-x-6 top-14 flex items-center justify-center rounded-2xl bg-emerald-600 py-3 text-[16px] font-semibold text-white shadow-lg"
              style={{
                opacity: interpolate(frame, [tapAt + 10, tapAt + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              }}
            >
              ✓ Transaksi tersimpan
            </div>
            {/* Titik sentuh di tombol Simpan */}
            <div
              className="absolute size-14 rounded-full bg-primary/30 ring-4 ring-primary/50"
              style={{
                left: 250,
                top: 750,
                opacity: interpolate(frame, [tapAt - 8, tapAt, tapAt + 10], [0, 1, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
                scale: interpolate(frame, [tapAt - 8, tapAt], [1.4, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              }}
            />
          </div>
        </Phone>
      </Interactive.Div>

      <Caption
        eyebrow="Catat dengan kalimat"
        title={
          <>
            Tulis seperti chat.
            <br />
            <span className="text-primary">AI yang menyusun.</span>
          </>
        }
        points={[
          "Paham slang: gocap, ceban, 25rb, 1,5jt",
          "Nominal dicek ulang di server",
          "Tanggal “kemarin” dihitung otomatis",
          "Tidak tersimpan sebelum kamu tekan Simpan",
        ]}
      />
    </>
  );
};

export const SlangScene = Interactive.create({
  Component: SlangSceneInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
