export type Focus = { x: number; y: number; scale: number };

export type SceneKind =
  | "image"
  | "video"
  | "title"
  | "terminal"
  | "metrics"
  | "evalchecks"
  | "limitations"
  | "architecture"
  | "outro";

export type TimelineScene = {
  kind: SceneKind;
  cut: number;
  startFrame: number;
  src?: string;
  url?: string;
  badge?: string;
  caption?: string;
  focus?: Focus;
};

export type TimelineChapter = {
  id: string;
  title: string;
  subtitle: string;
  narration: string;
  index: number;
  audioFile: string;
  audioFrames: number;
  leadFrames: number;
  durationInFrames: number;
  startFrame: number;
  scenes: TimelineScene[];
};

export type Timeline = {
  generatedAt: string;
  fps: number;
  width: number;
  height: number;
  fadeFrames: number;
  leadFrames: number;
  tailFrames: number;
  totalFrames: number;
  totalSeconds: number;
  chapters: TimelineChapter[];
};
