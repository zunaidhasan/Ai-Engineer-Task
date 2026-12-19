import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import type { TimelineScene } from "./types";
import { COLORS, FONT, MONO } from "./theme";
import {
  BrandMark,
  BrowserFrame,
  CustomPanel,
} from "./frames";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

/* ------------------------------------------------------------------ images */

export const ImageScene: React.FC<{
  scene: TimelineScene;
  durationInFrames: number;
}> = ({ scene, durationInFrames }) => {
  const frame = useCurrentFrame();
  const progress = Math.min(1, frame / Math.max(1, durationInFrames));
  const focus = scene.focus ?? { x: 0.5, y: 0.5, scale: 1 };
  const zoom = focus.scale * interpolate(progress, [0, 1], [1, 1.032]);
  if (!scene.src) {
    throw new Error(`Image scene missing src (${scene.kind})`);
  }
  return (
    <BrowserFrame url={scene.url ?? ""} badge={scene.badge} caption={scene.caption}>
      <AbsoluteFill style={{ overflow: "hidden", background: "#f8fafc" }}>
        <Img
          src={staticFile(scene.src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
            transformOrigin: `${focus.x * 100}% ${focus.y * 100}%`,
            transform: `scale(${zoom})`,
          }}
        />
      </AbsoluteFill>
    </BrowserFrame>
  );
};

export const VideoScene: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  if (!scene.src) {
    throw new Error("Video scene missing src");
  }
  return (
    <BrowserFrame url={scene.url ?? ""} badge={scene.badge} caption={scene.caption}>
      <AbsoluteFill style={{ overflow: "hidden", background: "#000" }}>
        <OffthreadVideo
          src={staticFile(scene.src)}
          muted
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </AbsoluteFill>
    </BrowserFrame>
  );
};

/* ------------------------------------------------------------------- title */

export const TitleScene: React.FC = () => {
  const frame = useCurrentFrame();

  const enter = (delay: number, dur = 20) => {
    const t = interpolate(frame, [delay, delay + dur], [0, 1], clamp);
    return {
      opacity: t,
      transform: `translateY(${interpolate(t, [0, 1], [20, 0])}px)`,
    } satisfies CSSProperties;
  };

  const floatA = Math.sin(frame / 48) * 6;
  const floatB = Math.sin(frame / 56 + 1.4) * 7;
  const cardA = interpolate(frame, [8, 32], [0, 1], clamp);
  const cardB = interpolate(frame, [20, 44], [0, 1], clamp);

  const metrics = [
    { value: "8/8", label: "docs processed" },
    { value: "10", label: "invoices extracted" },
    { value: "55", label: "backend tests" },
    { value: "100%", label: "success rate" },
  ];

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: -240,
          top: -320,
          width: 980,
          height: 980,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(99,102,241,0.30) 0%, rgba(99,102,241,0) 65%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: -180,
          bottom: -420,
          width: 1050,
          height: 1050,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(139,92,246,0.24) 0%, rgba(139,92,246,0) 65%)",
        }}
      />

      <div style={{ position: "absolute", left: 120, top: 126, width: 920 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, ...enter(4) }}>
          <BrandMark size={48} />
          <div
            style={{
              fontFamily: FONT,
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: 2.6,
              color: COLORS.indigoLight,
            }}
          >
            RECORDED WALKTHROUGH
          </div>
          <div
            style={{
              padding: "4px 11px",
              borderRadius: 999,
              border: "1px solid rgba(148,163,184,0.3)",
              background: "rgba(15,23,42,0.7)",
              color: "#cbd5e1",
              fontFamily: MONO,
              fontSize: 12,
            }}
          >
            2026-12-18
          </div>
        </div>

        <div
          style={{
            marginTop: 30,
            fontFamily: FONT,
            fontSize: 128,
            fontWeight: 800,
            letterSpacing: -4.5,
            lineHeight: 0.95,
            color: "#f8fafc",
            ...enter(8, 24),
          }}
        >
          DocIntel
        </div>

        <div
          style={{
            marginTop: 22,
            fontFamily: FONT,
            fontSize: 35,
            fontWeight: 600,
            letterSpacing: -0.6,
            lineHeight: 1.2,
            color: "#c7d2fe",
            maxWidth: 880,
            ...enter(16, 22),
          }}
        >
          From messy documents to validated, auditable invoices.
        </div>

        <div
          style={{
            marginTop: 18,
            fontFamily: FONT,
            fontSize: 20,
            lineHeight: 1.55,
            color: COLORS.muted,
            maxWidth: 860,
            ...enter(24, 22),
          }}
        >
          PDF &amp; image OCR · spreadsheet registers · field-level extraction ·
          deterministic Decimal validation · cross-document verification · human
          corrections · search
        </div>

        <div
          style={{
            marginTop: 34,
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 12,
            width: 880,
            ...enter(34, 22),
          }}
        >
          {metrics.map((m) => (
            <div
              key={m.label}
              style={{
                padding: "14px 16px",
                borderRadius: 14,
                background: "rgba(15,23,42,0.72)",
                border: "1px solid rgba(148,163,184,0.2)",
                boxShadow: "0 10px 24px rgba(0,0,0,0.22)",
              }}
            >
              <div
                style={{
                  fontFamily: FONT,
                  fontSize: 30,
                  fontWeight: 800,
                  color: "#f8fafc",
                  lineHeight: 1,
                }}
              >
                {m.value}
              </div>
              <div
                style={{
                  marginTop: 7,
                  fontFamily: FONT,
                  fontSize: 13.5,
                  color: COLORS.muted,
                }}
              >
                {m.label}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 24,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontFamily: FONT,
            fontSize: 16,
            color: "#94a3b8",
            ...enter(44, 20),
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 99,
              background: COLORS.emerald,
              boxShadow: `0 0 10px ${COLORS.emerald}`,
            }}
          />
          Fresh local run · frontend :3010 → backend :8010 · synthetic sample data
        </div>
        <div
          style={{
            marginTop: 10,
            fontFamily: FONT,
            fontSize: 15,
            color: COLORS.dim,
            ...enter(50, 20),
          }}
        >
          Real screen recordings, screenshots, test output, and measured reports — no mockups.
        </div>
      </div>

      {/* Real capture collage */}
      <div
        style={{
          position: "absolute",
          right: 64,
          top: 184,
          width: 764,
          borderRadius: 16,
          overflow: "hidden",
          background: "#0b1220",
          border: "1px solid rgba(148,163,184,0.32)",
          boxShadow: "0 32px 70px rgba(0,0,0,0.55)",
          opacity: cardA,
          transform: `translateX(${interpolate(cardA, [0, 1], [70, 0])}px) rotate(-2deg) translateY(${floatA}px)`,
        }}
      >
        <div
          style={{
            height: 26,
            background: "linear-gradient(180deg,#1e293b,#162033)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "0 12px",
          }}
        >
          {["#fb7185", "#fbbf24", "#34d399"].map((c) => (
            <span
              key={c}
              style={{
                width: 8,
                height: 8,
                borderRadius: 99,
                background: c,
                display: "inline-block",
              }}
            />
          ))}
          <span
            style={{
              marginLeft: 10,
              fontFamily: MONO,
              fontSize: 10.5,
              color: "#cbd5e1",
            }}
          >
            localhost:3010 — dashboard
          </span>
        </div>
        <Img
          src={staticFile("captures/01_dashboard_top.png")}
          style={{ width: "100%", display: "block" }}
        />
      </div>

      <div
        style={{
          position: "absolute",
          right: 330,
          top: 636,
          width: 612,
          borderRadius: 16,
          overflow: "hidden",
          background: "#0b1220",
          border: "1px solid rgba(148,163,184,0.32)",
          boxShadow: "0 28px 60px rgba(0,0,0,0.58)",
          opacity: cardB,
          transform: `translateX(${interpolate(cardB, [0, 1], [60, 0])}px) rotate(2.1deg) translateY(${floatB}px)`,
        }}
      >
        <div
          style={{
            height: 24,
            background: "linear-gradient(180deg,#1e293b,#162033)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "0 12px",
          }}
        >
          {["#fb7185", "#fbbf24", "#34d399"].map((c) => (
            <span
              key={c}
              style={{
                width: 8,
                height: 8,
                borderRadius: 99,
                background: c,
                display: "inline-block",
              }}
            />
          ))}
          <span
            style={{
              marginLeft: 10,
              fontFamily: MONO,
              fontSize: 10,
              color: "#cbd5e1",
            }}
          >
            localhost:3010/validation
          </span>
        </div>
        <Img
          src={staticFile("captures/05_validation_center.png")}
          style={{ width: "100%", display: "block" }}
        />
      </div>
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- terminal */

const TerminalLine: React.FC<{
  text: string;
  color?: string;
  bold?: boolean;
  size?: number;
}> = ({ text, color = "#cbd5e1", bold = false, size = 16.5 }) => {
  return (
    <div
      style={{
        fontFamily: MONO,
        fontSize: size,
        lineHeight: 1.62,
        color,
        fontWeight: bold ? 700 : 400,
        whiteSpace: "pre",
      }}
    >
      {text.length ? text : " "}
    </div>
  );
};

export const TerminalScene: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const stats = [
    {
      value: "55",
      label: "backend tests passed",
      detail: "1 warning: Starlette TestClient/httpx deprecation (not a failure)",
      color: COLORS.emerald,
    },
    {
      value: "8",
      label: "Playwright E2E passed",
      detail: "26.2 s · clean-room dev server + clean SQLite DB",
      color: COLORS.indigoLight,
    },
    {
      value: "0",
      label: "failures",
      detail: "fresh pip install · alembic upgrade head · npm run build all exit 0",
      color: COLORS.sky,
    },
  ];
  return (
    <CustomPanel badge={scene.badge} caption={scene.caption}>
      <div
        style={{
          position: "absolute",
          left: 34,
          right: 34,
          top: 66,
          bottom: 88,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ marginBottom: 16, paddingRight: 250 }}>
          <div
            style={{
              fontFamily: FONT,
              fontSize: 28,
              fontWeight: 700,
              color: COLORS.text,
              lineHeight: 1.1,
            }}
          >
            Clean-room verification
          </div>
          <div
            style={{
              marginTop: 5,
              fontFamily: FONT,
              fontSize: 14,
              color: COLORS.muted,
            }}
          >
            copied workspace excluding .git, node_modules, .next, virtualenvs, DBs,
            storage &amp; caches · Windows · Python 3.13.5 · Node v22.18.0
          </div>
        </div>

        <div style={{ display: "flex", gap: 26, flex: 1, minHeight: 0 }}>
          <div
            style={{
              width: 990,
              borderRadius: 15,
              overflow: "hidden",
              background: "#050914",
              border: "1px solid rgba(148,163,184,0.22)",
              boxShadow: "0 18px 42px rgba(0,0,0,0.35)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                height: 36,
                background: "linear-gradient(180deg,#162033,#111a2c)",
                borderBottom: "1px solid rgba(148,163,184,0.16)",
                display: "flex",
                alignItems: "center",
                gap: 7,
                padding: "0 14px",
              }}
            >
              {["#fb7185", "#fbbf24", "#34d399"].map((c) => (
                <span
                  key={c}
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 99,
                    background: c,
                    display: "inline-block",
                  }}
                />
              ))}
              <span
                style={{
                  marginLeft: 10,
                  fontFamily: MONO,
                  fontSize: 12.5,
                  color: "#94a3b8",
                }}
              >
                PowerShell — clean-room copy
              </span>
            </div>
            <div style={{ padding: "18px 22px", overflow: "hidden" }}>
              <TerminalLine
                text="PS> pip install -r backend/requirements.txt"
                color="#93c5fd"
              />
              <TerminalLine
                text="66 packages installed · exit 0"
                color={COLORS.muted}
                size={15}
              />
              <TerminalLine text="" />
              <TerminalLine
                text="PS> alembic upgrade head && alembic check"
                color="#93c5fd"
              />
              <TerminalLine
                text="No new upgrade operations detected. · exit 0"
                color={COLORS.muted}
                size={15}
              />
              <TerminalLine text="" />
              <TerminalLine
                text="PS> python -m pytest backend/tests -q"
                color="#93c5fd"
              />
              <TerminalLine
                text={`${".".repeat(55)}                  [100%]`}
                color="#e2e8f0"
                size={15.5}
              />
              <TerminalLine
                text="55 passed, 1 warning in 40.80s"
                color={COLORS.emerald}
                bold
                size={20}
              />
              <TerminalLine text="" />
              <TerminalLine
                text="PS> cd frontend && npm install && npm run build"
                color="#93c5fd"
              />
              <TerminalLine
                text="13 build entries · exit 0"
                color={COLORS.muted}
                size={15}
              />
              <TerminalLine text="" />
              <TerminalLine text="PS> npx playwright test" color="#93c5fd" />
              <TerminalLine
                text="8 passed (26.2s)"
                color={COLORS.emerald}
                bold
                size={20}
              />
            </div>
          </div>

          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              gap: 14,
              minWidth: 0,
            }}
          >
            {stats.map((s) => (
              <div
                key={s.label}
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  gap: 20,
                  padding: "16px 22px",
                  borderRadius: 15,
                  background: "rgba(30,41,59,0.48)",
                  border: "1px solid rgba(148,163,184,0.18)",
                }}
              >
                <div
                  style={{
                    width: 96,
                    fontFamily: FONT,
                    fontSize: 62,
                    fontWeight: 800,
                    letterSpacing: -2,
                    color: s.color,
                    lineHeight: 1,
                    textAlign: "center",
                  }}
                >
                  {s.value}
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: FONT,
                      fontSize: 21,
                      fontWeight: 700,
                      color: COLORS.text,
                    }}
                  >
                    {s.label}
                  </div>
                  <div
                    style={{
                      marginTop: 6,
                      fontFamily: FONT,
                      fontSize: 14.5,
                      lineHeight: 1.45,
                      color: COLORS.muted,
                    }}
                  >
                    {s.detail}
                  </div>
                </div>
              </div>
            ))}
            <div
              style={{
                padding: "13px 18px",
                borderRadius: 13,
                background: "rgba(15,23,42,0.65)",
                border: "1px dashed rgba(148,163,184,0.25)",
                fontFamily: FONT,
                fontSize: 13,
                lineHeight: 1.55,
                color: COLORS.muted,
              }}
            >
              <span style={{ color: "#cbd5e1", fontWeight: 600 }}>
                Source:
              </span>{" "}
              docs/TESTING_REPORT.md · captures/pytest_output.txt
              <br />
              pytest output recorded during this capture run; E2E &amp; clean-room
              results recorded in docs/TESTING_REPORT.md.
            </div>
          </div>
        </div>
      </div>
    </CustomPanel>
  );
};

/* ----------------------------------------------------------------- metrics */

export const MetricsScene: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const metrics = [
    { value: "8 / 8", label: "Documents processed", sub: "100% success" },
    { value: "48 / 48", label: "Fields correct", sub: "6/6 on each of 8 fields" },
    { value: "6 / 6", label: "Invoices exact match", sub: "all extracted fields" },
    { value: "2 / 2", label: "OCR success", sub: "invoice # recovered (RapidOCR)" },
    { value: "3 / 3", label: "Register rows recovered", sub: "financial_register.xlsx + .csv" },
    { value: "2 / 2", label: "Validation checks", sub: "missing tax + arithmetic" },
    { value: "2 / 2", label: "Cross-verification checks", sub: "match (1100) + mismatch (1150)" },
    { value: "2.00 s", label: "Avg upload + process", sub: "per document (synthetic set)" },
  ];
  const accents = [
    COLORS.emerald,
    COLORS.indigoLight,
    COLORS.sky,
    COLORS.violet,
    COLORS.emerald,
    COLORS.amber,
    COLORS.rose,
    COLORS.indigoLight,
  ];
  return (
    <CustomPanel badge={scene.badge} caption={scene.caption}>
      <div
        style={{
          position: "absolute",
          left: 34,
          right: 34,
          top: 64,
          bottom: 86,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ paddingRight: 250 }}>
          <div
            style={{
              fontFamily: FONT,
              fontSize: 28,
              fontWeight: 700,
              color: COLORS.text,
              lineHeight: 1.1,
            }}
          >
            Evaluation — measured results
          </div>
          <div
            style={{
              marginTop: 5,
              fontFamily: FONT,
              fontSize: 14,
              color: COLORS.muted,
            }}
          >
            scripts/evaluate.py · synthetic sample_data · deterministic rule_based
            extractor + RapidOCR · measured 2026-12-18
          </div>
        </div>

        <div
          style={{
            marginTop: 20,
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gridAutoRows: "1fr",
            gap: 15,
            flex: 1,
            minHeight: 0,
          }}
        >
          {metrics.map((m, i) => {
            const t = interpolate(
              frame,
              [8 + i * 2.5, 20 + i * 2.5],
              [0, 1],
              clamp,
            );
            return (
              <div
                key={m.label}
                style={{
                  padding: "20px 22px",
                  borderRadius: 16,
                  background:
                    "linear-gradient(155deg, rgba(30,41,59,0.62), rgba(15,23,42,0.72))",
                  border: "1px solid rgba(148,163,184,0.2)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  opacity: t,
                  transform: `translateY(${interpolate(t, [0, 1], [12, 0])}px)`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    fontFamily: FONT,
                    fontSize: 13.5,
                    fontWeight: 600,
                    letterSpacing: 1.1,
                    textTransform: "uppercase",
                    color: COLORS.muted,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 99,
                      background: accents[i],
                      display: "inline-block",
                    }}
                  />
                  {m.label}
                </div>
                <div
                  style={{
                    fontFamily: FONT,
                    fontSize: 56,
                    fontWeight: 800,
                    letterSpacing: -1.8,
                    lineHeight: 1,
                    color: "#f8fafc",
                  }}
                >
                  {m.value}
                </div>
                <div
                  style={{
                    fontFamily: FONT,
                    fontSize: 14.5,
                    color: "#94a3b8",
                  }}
                >
                  {m.sub}
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            marginTop: 14,
            padding: "11px 16px",
            borderRadius: 12,
            background: "rgba(251,191,36,0.08)",
            border: "1px solid rgba(251,191,36,0.24)",
            fontFamily: FONT,
            fontSize: 14.5,
            color: "#fde68a",
            letterSpacing: 0.1,
          }}
        >
          <strong style={{ fontWeight: 700 }}>NOT MEASURED:</strong> Tesseract OCR
          path · live LLM provider extraction · pgvector ANN · 1,000-page load test ·
          Docker Compose runtime
        </div>
      </div>
    </CustomPanel>
  );
};

/* -------------------------------------------------------------- eval checks */

export const EvalChecksScene: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const checks = [
    {
      title: "INV-2025-001 PDF vs register total=1100.00",
      expected: "match",
      observed: "match",
      overall: "match",
    },
    {
      title: "INV-2025-001 PDF vs register total=1150.00",
      expected: "mismatch",
      observed: "mismatch",
      overall: "partial",
    },
  ];
  return (
    <CustomPanel badge={scene.badge} caption={scene.caption}>
      <div
        style={{
          position: "absolute",
          left: 38,
          right: 38,
          top: 64,
          bottom: 86,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ paddingRight: 250 }}>
          <div
            style={{
              fontFamily: FONT,
              fontSize: 28,
              fontWeight: 700,
              color: COLORS.text,
            }}
          >
            Cross-verification checks
          </div>
          <div
            style={{
              marginTop: 4,
              fontFamily: FONT,
              fontSize: 14,
              color: COLORS.muted,
            }}
          >
            docs/EVALUATION_REPORT.md → checks detail · scripts/evaluate.py
          </div>
        </div>

        <div
          style={{
            marginTop: 22,
            display: "flex",
            flexDirection: "column",
            gap: 18,
            flex: 1,
          }}
        >
          {checks.map((c) => (
            <div
              key={c.title}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                gap: 26,
                padding: "22px 28px",
                borderRadius: 16,
                background: "rgba(30,41,59,0.48)",
                border: "1px solid rgba(148,163,184,0.2)",
              }}
            >
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 99,
                  background: "rgba(52,211,153,0.14)",
                  border: "1px solid rgba(52,211,153,0.45)",
                  color: COLORS.emerald,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 30,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                ✓
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontFamily: FONT,
                    fontSize: 23,
                    fontWeight: 700,
                    color: COLORS.text,
                  }}
                >
                  {c.title}
                </div>
                <div
                  style={{
                    marginTop: 16,
                    display: "flex",
                    gap: 14,
                    flexWrap: "wrap",
                  }}
                >
                  {[
                    { k: "expected total status", v: c.expected },
                    { k: "observed total status", v: c.observed },
                    { k: "observed overall", v: c.overall },
                  ].map((row) => (
                    <div
                      key={row.k}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 15px",
                        borderRadius: 10,
                        background: "rgba(2,6,23,0.48)",
                        border: "1px solid rgba(148,163,184,0.2)",
                      }}
                    >
                      <span
                        style={{
                          fontFamily: FONT,
                          fontSize: 13.5,
                          color: COLORS.muted,
                        }}
                      >
                        {row.k}:
                      </span>
                      <span
                        style={{
                          fontFamily: MONO,
                          fontSize: 16,
                          fontWeight: 700,
                          color:
                            row.v === "match"
                              ? COLORS.emerald
                              : row.v === "mismatch"
                                ? "#fda4af"
                                : COLORS.amber,
                        }}
                      >
                        {row.v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div
                style={{
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: "rgba(52,211,153,0.14)",
                  border: "1px solid rgba(52,211,153,0.42)",
                  color: COLORS.emerald,
                  fontFamily: MONO,
                  fontSize: 14,
                  fontWeight: 700,
                  letterSpacing: 1.4,
                  flexShrink: 0,
                }}
              >
                PASS
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 16,
            fontFamily: FONT,
            fontSize: 15,
            color: COLORS.muted,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span style={{ color: COLORS.emerald, fontWeight: 700 }}>2 / 2 checks passed</span>
          <span style={{ color: COLORS.dim }}>·</span>
          The UI run above compared invoice 004 against its best auto-selected
          register candidate (INV-2025-001); the report additionally checks the
          register&apos;s 1150.00 row.
        </div>
      </div>
    </CustomPanel>
  );
};

/* ------------------------------------------------------------- limitations */

export const LimitationsScene: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const cards = [
    {
      title: "Synthetic dataset",
      pill: "SCOPE",
      pillColor: COLORS.sky,
      body: "8 clean, label-consistent synthetic files. Accuracy here is an upper-bound sanity signal, not a production guarantee for real-world invoices.",
    },
    {
      title: "Tesseract OCR path",
      pill: "NOT MEASURED",
      pillColor: COLORS.amber,
      body: "RapidOCR was measured (2/2 scanned/image invoices). The Tesseract path is implemented and preferred when available, but the binary is absent on this host.",
    },
    {
      title: "Live LLM provider",
      pill: "NOT MEASURED",
      pillColor: COLORS.amber,
      body: "The deterministic offline rule_based extractor was measured (48/48 fields). No live LLM API key was available; prompt separation is unit-tested only.",
    },
    {
      title: "Large-scale / load testing",
      pill: "NOT MEASURED",
      pillColor: COLORS.amber,
      body: "No 1,000-page PDF or thousands-of-documents benchmark was run. Also unmeasured: Docker Compose runtime, pgvector ANN, and container image builds.",
    },
  ];
  return (
    <CustomPanel badge={scene.badge} caption={scene.caption}>
      <div
        style={{
          position: "absolute",
          left: 38,
          right: 38,
          top: 64,
          bottom: 86,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ paddingRight: 250 }}>
          <div
            style={{
              fontFamily: FONT,
              fontSize: 28,
              fontWeight: 700,
              color: COLORS.text,
            }}
          >
            Scope &amp; limitations
          </div>
          <div
            style={{
              marginTop: 4,
              fontFamily: FONT,
              fontSize: 14,
              color: COLORS.muted,
            }}
          >
            docs/EVALUATION_REPORT.md — unmeasured work is labelled rather than implied
          </div>
        </div>

        <div
          style={{
            marginTop: 20,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gridAutoRows: "1fr",
            gap: 16,
            flex: 1,
          }}
        >
          {cards.map((c) => (
            <div
              key={c.title}
              style={{
                padding: "22px 26px",
                borderRadius: 16,
                background: "rgba(30,41,59,0.48)",
                border: "1px solid rgba(148,163,184,0.2)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div
                  style={{
                    fontFamily: FONT,
                    fontSize: 23,
                    fontWeight: 700,
                    color: COLORS.text,
                  }}
                >
                  {c.title}
                </div>
                <div
                  style={{
                    padding: "5px 12px",
                    borderRadius: 999,
                    border: `1px solid ${c.pillColor}55`,
                    background: `${c.pillColor}18`,
                    color: c.pillColor,
                    fontFamily: MONO,
                    fontSize: 12.5,
                    fontWeight: 700,
                    letterSpacing: 1.1,
                    whiteSpace: "nowrap",
                  }}
                >
                  {c.pill}
                </div>
              </div>
              <div
                style={{
                  marginTop: 14,
                  fontFamily: FONT,
                  fontSize: 18,
                  lineHeight: 1.55,
                  color: "#cbd5e1",
                }}
              >
                {c.body}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 14,
            padding: "11px 16px",
            borderRadius: 12,
            background: "rgba(15,23,42,0.62)",
            border: "1px dashed rgba(148,163,184,0.25)",
            fontFamily: FONT,
            fontSize: 14.5,
            color: COLORS.muted,
          }}
        >
          Anything not measured is explicitly labelled{" "}
          <span style={{ color: COLORS.amber, fontWeight: 700 }}>NOT MEASURED</span>{" "}
          in docs/EVALUATION_REPORT.md and docs/SUBMISSION_CHECKLIST.md.
        </div>
      </div>
    </CustomPanel>
  );
};

/* ------------------------------------------------------------ architecture */

export const ArchitectureScene: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  return (
    <CustomPanel
      badge={scene.badge}
      caption={scene.caption}
      style={{
        background: "#f8fafc",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 34,
          top: 22,
          fontFamily: FONT,
          color: "#0f172a",
        }}
      >
        <div style={{ fontSize: 23, fontWeight: 700 }}>System architecture</div>
        <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>
          docs/architecture.svg · regenerated deterministically by
          scripts/make_architecture_svg.py
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 28,
          right: 28,
          top: 86,
          bottom: 84,
          borderRadius: 14,
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          boxShadow: "0 16px 40px rgba(15,23,42,0.10)",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Img
          src={staticFile("architecture.svg")}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block",
          }}
        />
      </div>
    </CustomPanel>
  );
};

/* ------------------------------------------------------------------- outro */

export const OutroScene: React.FC = () => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, 18], [0, 1], clamp);
  const files = [
    "docs/EVALUATION_REPORT.md",
    "docs/TESTING_REPORT.md",
    "docs/SUBMISSION_CHECKLIST.md",
    "docs/architecture.svg",
    "docs/WALKTHROUGH_SCRIPT.md",
    "README.md",
  ];
  return (
    <CustomPanel>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 80px",
          textAlign: "center",
          opacity: t,
          transform: `translateY(${interpolate(t, [0, 1], [14, 0])}px)`,
        }}
      >
        <BrandMark size={72} />
        <div
          style={{
            marginTop: 24,
            fontFamily: FONT,
            fontSize: 56,
            fontWeight: 800,
            letterSpacing: -1.8,
            color: "#f8fafc",
          }}
        >
          Walkthrough complete
        </div>
        <div
          style={{
            marginTop: 14,
            fontFamily: FONT,
            fontSize: 22,
            lineHeight: 1.5,
            color: "#cbd5e1",
            maxWidth: 1120,
          }}
        >
          Every screen recording, screenshot, terminal result, and metric in this
          video was captured from a fresh local run of the current application.
        </div>

        <div
          style={{
            marginTop: 30,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 10,
            maxWidth: 1180,
          }}
        >
          {files.map((f) => (
            <div
              key={f}
              style={{
                padding: "9px 15px",
                borderRadius: 10,
                background: "rgba(30,41,59,0.55)",
                border: "1px solid rgba(148,163,184,0.24)",
                fontFamily: MONO,
                fontSize: 14,
                color: "#cbd5e1",
              }}
            >
              {f}
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 34,
            display: "flex",
            alignItems: "center",
            gap: 14,
            fontFamily: FONT,
            fontSize: 16,
            color: COLORS.muted,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 99,
              background: COLORS.emerald,
              boxShadow: `0 0 10px ${COLORS.emerald}`,
            }}
          />
          Synthetic sample data · captured 2026-12-18 · frontend :3010 → backend
          :8010 · 55 backend tests + 8 Playwright E2E passed
        </div>
      </div>
    </CustomPanel>
  );
};

/* ---------------------------------------------------------------- renderer */

export const SceneRenderer: React.FC<{
  scene: TimelineScene;
  durationInFrames: number;
}> = ({ scene, durationInFrames }) => {
  switch (scene.kind) {
    case "image":
      return <ImageScene scene={scene} durationInFrames={durationInFrames} />;
    case "video":
      return <VideoScene scene={scene} />;
    case "title":
      return <TitleScene />;
    case "terminal":
      return <TerminalScene scene={scene} />;
    case "metrics":
      return <MetricsScene scene={scene} />;
    case "evalchecks":
      return <EvalChecksScene scene={scene} />;
    case "limitations":
      return <LimitationsScene scene={scene} />;
    case "architecture":
      return <ArchitectureScene scene={scene} />;
    case "outro":
      return <OutroScene />;
    default:
      return null;
  }
};
