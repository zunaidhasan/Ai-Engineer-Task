import { Composition } from "remotion";
import { Walkthrough } from "./Composition";
import timelineJson from "./timeline.json";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="Walkthrough"
      component={Walkthrough}
      durationInFrames={timelineJson.totalFrames}
      fps={timelineJson.fps}
      width={timelineJson.width}
      height={timelineJson.height}
    />
  );
};
