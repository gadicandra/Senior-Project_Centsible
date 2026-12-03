import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { Audio, staticFile, useVideoConfig } from "remotion";
import { ArchitectureScene } from "./scenes/ArchitectureScene";
import { ClosingScene } from "./scenes/ClosingScene";
import { DataFlowScene } from "./scenes/DataFlowScene";
import { HookScene } from "./scenes/HookScene";
import { InsightScene } from "./scenes/InsightScene";
import { SlangScene } from "./scenes/SlangScene";
import { VoiceScene } from "./scenes/VoiceScene";

/**
 * Demo produk Centsible (70 dtk, 1920×1080, 30 fps).
 * Durasi scene + transisi 15 frame: 8,5 + 12,5 + 10,5 + 12,5 + 7 + 14 + 8 dtk − 6 × 0,5 dtk = 70 dtk.
 */
export const CentsibleDemo = () => {
  const { fps } = useVideoConfig();
  return (
    <>
      {/* Musik orisinal dari scripts/music.py; fade in/out sudah ada di berkasnya. */}
      <Audio src={staticFile("music.mp3")} volume={0.6} />
      <TransitionSeries>
        <TransitionSeries.Sequence name="1 Hook" durationInFrames={8.5 * fps}>
          <HookScene
            name="Hook & masalah"
            style={{ backgroundColor: "oklch(0.975 0.004 270)" }}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: 15 })}
        />
        <TransitionSeries.Sequence
          name="2 Kalimat slang"
          durationInFrames={12.5 * fps}
        >
          <SlangScene
            name="Kalimat slang & AI"
            style={{ backgroundColor: "oklch(0.975 0.004 270)" }}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={linearTiming({ durationInFrames: 15 })}
        />
        <TransitionSeries.Sequence name="3 Suara" durationInFrames={10.5 * fps}>
          <VoiceScene
            name="Suara (Whisper)"
            style={{ backgroundColor: "oklch(0.975 0.004 270)" }}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={linearTiming({ durationInFrames: 15 })}
        />
        <TransitionSeries.Sequence
          name="4 Analisis"
          durationInFrames={12.5 * fps}
        >
          <InsightScene
            name="Anggaran & peringatan"
            style={{ backgroundColor: "oklch(0.975 0.004 270)" }}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: 15 })}
        />
        <TransitionSeries.Sequence
          name="5 Arsitektur"
          durationInFrames={7 * fps}
        >
          <ArchitectureScene
            name="Arsitektur sistem"
            style={{ backgroundColor: "oklch(0.975 0.004 270)" }}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: 15 })}
        />
        <TransitionSeries.Sequence
          name="6 Perjalanan data"
          durationInFrames={14 * fps}
        >
          <DataFlowScene
            name="Perjalanan data"
            style={{ backgroundColor: "oklch(0.975 0.004 270)" }}
          />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: 15 })}
        />
        <TransitionSeries.Sequence name="7 Penutup" durationInFrames={8 * fps}>
          <ClosingScene
            name="Metrik & penutup"
            style={{
              backgroundImage:
                "linear-gradient(135deg, oklch(0.6 0.19 278), oklch(0.5 0.21 272))",
            }}
          />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </>
  );
};
