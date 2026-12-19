import type { CSSProperties, ReactNode } from "react";
import { interpolate, staticFile, useCurrentFrame } from "remotion";
import type { TimelineChapter } from "./types";
import { COLORS, FONT, FRAME_BOUNDS, MONO } from "./theme";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

function useOverlayIn(start = 5, length = 12) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [start, start + length], [0, 1], clamp);
  const translateY = interpolate(frame, [start, start + length], [10, 0], clamp);
  return { opacity, transform: `translateY(${translateY}px)` };
}

export const OverlayBadge: React.FC<{ text: string }> = ({ text }) => {
  const anim = useOverlayIn(4, 10);
  return (
    <div
      style={{
        position: "absolute",
        top: 18,
        right: 18,
        zIndex: 30,
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "7px 14px",
        borderRadius: 999,
        background: "rgba(6, 11, 24, 0.86)",
        border: "1px solid rgba(165, 180, 252, 0.32)",
        color: "#e0e7ff",
        fontFamily: FONT,
        fontSize: 14,
        fontWeight: 600,
        letterSpacing: 0.2,
        boxShadow: "0 10px 26px rgba(0,0,0,0.35)",
        ...anim,
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: 99,
          background: COLORS.emerald,
          boxShadow: `0 0 10px ${COLORS.emerald}`,
        }}
      />
      {text}
    </div>
  );
};

export const OverlayCaption: React.FC<{ text: string }> = ({ text }) => {
  const anim = useOverlayIn(7, 12);
  return (
    <div
      style={{
        position: "absolute",
        left: 22,
        bottom: 22,
        zIndex: 30,
        maxWidth: 1350,
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 18px 12px 14px",
        borderRadius: 14,
        background: "rgba(6, 11, 24, 0.88)",
        border: "1px solid rgba(148, 163, 184, 0.26)",
        boxShadow: "0 14px 34px rgba(0,0,0,0.38)",
        color: COLORS.text,
        fontFamily: FONT,
        fontSize: 17,
        fontWeight: 500,
        lineHeight: 1.35,
        ...anim,
      }}
    >
      <span
        style={{
          width: 4,
          alignSelf: "stretch",
          minHeight: 24,
          borderRadius: 4,
          background: `linear-gradient(180deg, ${COLORS.indigoLight}, ${COLORS.violet})`,
        }}
      />
      <span>{text}</span>
    </div>
  );
};

export const BrowserFrame: React.FC<{
  url: string;
  badge?: string;
  caption?: string;
  children: ReactNode;
}> = ({ url, badge, caption, children }) => {
  return (
    <div
      style={{
        position: "absolute",
        left: FRAME_BOUNDS.left,
        top: FRAME_BOUNDS.top,
        width: FRAME_BOUNDS.width,
        height: FRAME_BOUNDS.height + FRAME_BOUNDS.chrome,
        borderRadius: 18,
        overflow: "hidden",
        background: "#0b1220",
        boxShadow:
          "0 30px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(148,163,184,0.22)",
      }}
    >
      <div
        style={{
          height: FRAME_BOUNDS.chrome,
          background: "linear-gradient(180deg, #1e293b, #162033)",
          borderBottom: "1px solid rgba(148,163,184,0.16)",
          display: "flex",
          alignItems: "center",
          padding: "0 18px",
          gap: 8,
          position: "relative",
        }}
      >
        {["#fb7185", "#fbbf24", "#34d399"].map((c) => (
          <span
            key={c}
            style={{
              width: 11,
              height: 11,
              borderRadius: 99,
              background: c,
              display: "inline-block",
              opacity: 0.95,
            }}
          />
        ))}
        <div
          style={{
            position: "absolute",
            left: "50%",
            transform: "translateX(-50%)",
            height: 25,
            maxWidth: 980,
            padding: "0 16px",
            borderRadius: 8,
            background: "rgba(2,6,23,0.55)",
            border: "1px solid rgba(148,163,184,0.18)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontFamily: MONO,
            fontSize: 13,
            color: "#cbd5e1",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          <span style={{ color: COLORS.emerald, fontSize: 10 }}>●</span>
          {url}
        </div>
      </div>
      <div
        style={{
          position: "relative",
          width: FRAME_BOUNDS.width,
          height: FRAME_BOUNDS.height,
          overflow: "hidden",
          background: "#f8fafc",
        }}
      >
        {children}
        {badge ? <OverlayBadge text={badge} /> : null}
        {caption ? <OverlayCaption text={caption} /> : null}
      </div>
    </div>
  );
};

export const CustomPanel: React.FC<{
  badge?: string;
  caption?: string;
  children: ReactNode;
  style?: CSSProperties;
}> = ({ badge, caption, children, style }) => {
  return (
    <div
      style={{
        position: "absolute",
        left: FRAME_BOUNDS.left,
        top: FRAME_BOUNDS.top,
        width: FRAME_BOUNDS.width,
        height: FRAME_BOUNDS.height + FRAME_BOUNDS.chrome,
        borderRadius: 18,
        overflow: "hidden",
        background:
          "linear-gradient(155deg, #0b1324 0%, #0e172a 52%, #0a1020 100%)",
        boxShadow:
          "0 30px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(148,163,184,0.22)",
        ...style,
      }}
    >
      {children}
      {badge ? <OverlayBadge text={badge} /> : null}
      {caption ? <OverlayCaption text={caption} /> : null}
    </div>
  );
};

export const BrandMark: React.FC<{ size?: number; withName?: boolean }> = ({
  size = 44,
  withName = false,
}) => {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.28,
          background: `linear-gradient(135deg, ${COLORS.indigo}, ${COLORS.violet})`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff",
          fontFamily: FONT,
          fontWeight: 800,
          fontSize: size * 0.42,
          letterSpacing: -0.5,
          boxShadow: "0 10px 26px rgba(99,102,241,0.4)",
        }}
      >
        DI
      </div>
      {withName ? (
        <div>
          <div
            style={{
              fontFamily: FONT,
              fontWeight: 700,
              fontSize: size * 0.52,
              color: COLORS.text,
              lineHeight: 1.1,
            }}
          >
            DocIntel
          </div>
          <div
            style={{
              fontFamily: FONT,
              fontSize: size * 0.28,
              color: COLORS.muted,
              marginTop: 2,
            }}
          >
            AI Document Intelligence
          </div>
        </div>
      ) : null}
    </div>
  );
};

export const ChapterHeader: React.FC<{
  chapter: TimelineChapter;
  totalChapters: number;
  opacity?: number;
}> = ({ chapter, totalChapters, opacity = 1 }) => {
  return (
    <div
      style={{
        position: "absolute",
        top: 20,
        left: FRAME_BOUNDS.left,
        width: FRAME_BOUNDS.width,
        height: 62,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        opacity,
        zIndex: 40,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div
          style={{
            padding: "5px 12px",
            borderRadius: 999,
            background: "rgba(99,102,241,0.16)",
            border: "1px solid rgba(129,140,248,0.4)",
            color: COLORS.indigoLight,
            fontFamily: MONO,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: 1,
            whiteSpace: "nowrap",
          }}
        >
          {String(chapter.index + 1).padStart(2, "0")} /{" "}
          {String(totalChapters).padStart(2, "0")}
        </div>
        <div>
          <div
            style={{
              fontFamily: FONT,
              fontSize: 30,
              fontWeight: 700,
              color: COLORS.text,
              lineHeight: 1.05,
              letterSpacing: -0.4,
            }}
          >
            {chapter.title}
          </div>
          <div
            style={{
              fontFamily: FONT,
              fontSize: 14,
              color: COLORS.muted,
              marginTop: 4,
              letterSpacing: 0.1,
            }}
          >
            {chapter.subtitle}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 13px",
            borderRadius: 999,
            background: "rgba(15,23,42,0.8)",
            border: "1px solid rgba(148,163,184,0.22)",
            color: "#cbd5e1",
            fontFamily: MONO,
            fontSize: 12,
            letterSpacing: 0.8,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: 99,
              background: COLORS.emerald,
              display: "inline-block",
            }}
          />
          REAL CAPTURE · 2026-12-18
        </div>
      </div>
    </div>
  );
};

export const AssetImg: React.FC<{
  src: string;
  style?: CSSProperties;
}> = ({ src, style }) => {
  return <img src={staticFile(src)} alt="" style={style} />;
};
