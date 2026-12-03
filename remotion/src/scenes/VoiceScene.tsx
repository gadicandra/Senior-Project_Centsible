import { Easing, Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { AddSheet } from "../components/AddSheet";
import { Caption } from "../components/Caption";
import { ConfirmCard } from "../components/ConfirmCard";
import { Phone } from "../components/Phone";
import { fontFamily } from "../theme";

const SPOKEN = "makan siang dua puluh lima ribu";
const BARS = 28;

/** Scene 3 (0:20–0:30): tekan mikrofon → gelombang suara → transkripsi → kartu Rp 25.000 · Makan. */
const VoiceSceneInner = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const recStart = 0.8 * fps;
  const recEnd = recStart + 3 * fps;
  const recording = frame >= recStart && frame < recEnd;
  const textAt = recEnd + 0.4 * fps;
  const cardAt = textAt + 1 * fps;

  return (
    <>
      <Interactive.Div
        name="Ponsel"
        className="absolute"
        style={{
          left: 160,
          top: 118,
          opacity: interpolate(frame, [0, 0.4 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        <Phone>
          <div style={{ fontFamily }} className="absolute inset-0">
            <AddSheet
              text={frame >= textAt ? SPOKEN : ""}
              caret={false}
              micActive={recording}
              micScale={recording ? 1 + 0.08 * Math.sin(frame / 3) : 1}
            />
            {/* Panel rekaman dengan gelombang suara */}
            <div
              className="absolute inset-x-4 top-[460px] flex flex-col items-center gap-4 rounded-[26px] bg-card p-6 shadow-xl"
              style={{
                opacity: interpolate(frame, [recStart, recStart + 6, recEnd, recEnd + 8], [0, 1, 1, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            >
              <div className="flex h-24 items-center gap-[5px]">
                {Array.from({ length: BARS }, (_, i) => {
                  // ponytail: gelombang sintetis (sinus berlapis), bukan dari audio asli.
                  const h = 14 + 70 * Math.abs(Math.sin(frame / 4 + i * 0.7) * Math.cos(frame / 9 + i * 0.3));
                  return <span key={i} className="w-[6px] rounded-full bg-primary" style={{ height: h }} />;
                })}
              </div>
              <div className="text-[16px] font-semibold text-red-600">
                ● Merekam… {Math.max(1, Math.min(3, Math.ceil((frame - recStart) / fps)))} dtk
              </div>
            </div>
            {/* Transkripsi Whisper */}
            <div
              className="absolute inset-x-4 top-[460px] rounded-[22px] bg-secondary p-5 text-[17px] text-secondary-foreground"
              style={{
                opacity: interpolate(frame, [recEnd + 4, textAt, cardAt - 4, cardAt], [0, 1, 1, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            >
              <div className="text-[13px] font-semibold tracking-wide uppercase opacity-70">Whisper · teks</div>
              <div className="mt-1 font-semibold">“{SPOKEN}”</div>
            </div>
            <ConfirmCard
              raw={`“${SPOKEN}”`}
              amount="Rp 25.000"
              badge="dua puluh lima ribu"
              category="🍚 Makan"
              wallet="Tunai"
              date="Hari ini · 29 Nov"
              style={{
                translate: interpolate(frame, [cardAt, cardAt + 0.7 * fps], ["0px 640px", "0px 0px"], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                  easing: Easing.spring({ damping: 200 }),
                }),
              }}
            />
          </div>
        </Phone>
      </Interactive.Div>

      <Caption
        eyebrow="Catat dengan suara"
        title={
          <>
            Tekan, ucapkan,
            <br />
            <span className="text-primary">selesai.</span>
          </>
        }
        points={[
          "Whisper di Azure Foundry, bahasa Indonesia",
          "Masuk ke kartu konfirmasi yang sama",
          "Audio tidak disimpan",
        ]}
      />
    </>
  );
};

export const VoiceScene = Interactive.create({
  Component: VoiceSceneInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
