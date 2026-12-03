import "./index.css";
import { Composition, Folder } from "remotion";
import { CentsibleDemo } from "./CentsibleDemo";
import { ArchitectureScene } from "./scenes/ArchitectureScene";
import { ClosingScene } from "./scenes/ClosingScene";
import { DataFlowScene } from "./scenes/DataFlowScene";
import { HookScene } from "./scenes/HookScene";
import { InsightScene } from "./scenes/InsightScene";
import { SlangScene } from "./scenes/SlangScene";
import { VoiceScene } from "./scenes/VoiceScene";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CentsibleDemo"
        component={CentsibleDemo}
        durationInFrames={2100}
        fps={30}
        width={1920}
        height={1080}
      />
      <Folder name="Scenes">
        <Composition
          id="HookScene"
          component={HookScene}
          durationInFrames={255}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{ style: { backgroundColor: "oklch(0.975 0.004 270)" } }}
        />
        <Composition
          id="SlangScene"
          component={SlangScene}
          durationInFrames={375}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{ style: { backgroundColor: "oklch(0.975 0.004 270)" } }}
        />
        <Composition
          id="VoiceScene"
          component={VoiceScene}
          durationInFrames={315}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{ style: { backgroundColor: "oklch(0.975 0.004 270)" } }}
        />
        <Composition
          id="InsightScene"
          component={InsightScene}
          durationInFrames={375}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{ style: { backgroundColor: "oklch(0.975 0.004 270)" } }}
        />
        <Composition
          id="ArchitectureScene"
          component={ArchitectureScene}
          durationInFrames={210}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{ style: { backgroundColor: "oklch(0.975 0.004 270)" } }}
        />
        <Composition
          id="DataFlowScene"
          component={DataFlowScene}
          durationInFrames={420}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{ style: { backgroundColor: "oklch(0.975 0.004 270)" } }}
        />
        <Composition
          id="ClosingScene"
          component={ClosingScene}
          durationInFrames={240}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{
            style: { backgroundImage: "linear-gradient(135deg, oklch(0.6 0.19 278), oklch(0.5 0.21 272))" },
          }}
        />
      </Folder>
    </>
  );
};
