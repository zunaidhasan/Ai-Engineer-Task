import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import timelineJson from "./timeline.json";
import type { Timeline, TimelineChapter, TimelineScene } from "./types";
import { COLORS, FONT } from "./theme";
import { ChapterHeader } from "./frames";
import { SceneRenderer } from "./scenes";

const timeline = timelineJson as unknown as Timeline;
const FADE = timeline.fadeFrames;

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

const gridStyle: CSSProperties = {
  backgroundImage:
    "linear-gradient(rgba(148,163,184,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.045) 1px, transparent 1px)",
  backgroundSize: "64px 64px",
};

const ProgressBar: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        top: 9,
        left: 24,
        right: 24,
        height: 4,
        display: "flex",
        gap: 6,
        zIndex: 100,
      }}
    >
      {timeline.chapters.map((ch) => {
        const fill = interpolate(
          frame,
          [ch.startFrame, ch.startFrame + ch.durationInFrames],
          [0, 100],
          clamp,
        );
        return (
          <div
            key={ch.id}
            style={{
              flex: ch.durationInFrames,
              height: 4,
              borderRadius: 99,
              background: "rgba(148,163,184,0.22)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${fill}%`,
                height: "100%",
                borderRadius: 99,
                background: `linear-gradient(90deg, ${COLORS.indigoLight}, #c084fc)`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};

const SceneLayer: React.FC<{
  scene: TimelineScene;
  durationInFrames: number;
  isFirst: boolean;
}> = ({ scene, durationInFrames, isFirst }) => {
  const frame = useCurrentFrame();
  const opacity = isFirst
    ? 1
    : interpolate(frame, [0, FADE], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ opacity }}>
      <SceneRenderer scene={scene} durationInFrames={durationInFrames} />
    </AbsoluteFill>
  );
};

const ChapterBody: React.FC<{ chapter: TimelineChapter }> = ({ chapter }) => {
  const frame = useCurrentFrame();
  const chapterOpacity = interpolate(frame, [0, 14], [0, 1], clamp);
  const isIntro = chapter.id === "intro";

  let headerOpacity = 1;
  if (chapter.id === "closing") {
    const outro = chapter.scenes.find((s) => s.kind === "outro");
    if (outro) {
      headerOpacity = interpolate(
        frame,
        [outro.startFrame, outro.startFrame + 10],
        [1, 0],
        clamp,
      );
    }
  }

  return (
    <AbsoluteFill style={{ opacity: chapterOpacity }}>
      {!isIntro ? (
        <ChapterHeader
          chapter={chapter}
          totalChapters={timeline.chapters.length}
          opacity={headerOpacity}
        />
      ) : null}

      {chapter.scenes.map((scene, i) => {
        const next = chapter.scenes[i + 1];
        const from = scene.startFrame;
        const layerEnd = next
          ? Math.min(chapter.durationInFrames, next.startFrame + FADE)
          : chapter.durationInFrames;
        const layerDuration = layerEnd - from;
        const nominalDuration = next
          ? next.startFrame - scene.startFrame
          : chapter.durationInFrames - scene.startFrame;
        return (
          <Sequence key={`${chapter.id}-${i}`} from={from} durationInFrames={layerDuration}>
            <SceneLayer
              scene={scene}
              durationInFrames={nominalDuration}
              isFirst={i === 0}
            />
          </Sequence>
        );
      })}

      <Sequence from={chapter.leadFrames} durationInFrames={chapter.audioFrames}>
        <Audio src={staticFile(chapter.audioFile)} />
      </Sequence>
    </AbsoluteFill>
  );
};

const ChapterSequence: React.FC<{ chapter: TimelineChapter }> = ({ chapter }) => {
  return (
    <Sequence from={chapter.startFrame} durationInFrames={chapter.durationInFrames}>
      <ChapterBody chapter={chapter} />
    </Sequence>
  );
};

export const Walkthrough: React.FC = () => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        width,
        height,
        backgroundColor: COLORS.bg0,
        color: COLORS.text,
        fontFamily: FONT,
        overflow: "hidden",
      }}
    >
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(1200px 700px at 12% -8%, rgba(99,102,241,0.18), transparent 62%), radial-gradient(1050px 720px at 108% 108%, rgba(139,92,246,0.14), transparent 62%)",
        }}
      />
      <AbsoluteFill style={{ ...gridStyle, opacity: 0.7 }} />
      <ProgressBar />
      {timeline.chapters.map((ch) => (
        <ChapterSequence key={ch.id} chapter={ch} />
      ))}
    </AbsoluteFill>
  );
};
