# Walkthrough video (Remotion)

Recorded walkthrough for the AI-Powered Document Intelligence System. The rendered video lives at
[`../docs/walkthrough.mp4`](../docs/walkthrough.mp4) (376.8 s / 6:17, 1920x1080 @ 30 fps,
H.264 + AAC voiceover).

## Layout

- `src/` - Remotion composition `Walkthrough` (`Composition.tsx`, `scenes.tsx`, `frames.tsx`,
  `timeline.json`, `theme.ts`, `types.ts`).
- `public/captures/` - real browser screenshots and WebM recordings, terminal output
  (`pytest_output.txt`), rendered evaluation report, and walkthrough API data.
- `public/audio/` - voiceover WAVs generated with Windows SAPI (narration text in
  `scripts/narration.json`).
- `public/architecture.svg` - copy of `docs/architecture.svg`.
- `scripts/` - capture, narration, TTS, and timeline generation scripts.

## Commands

```bash
npm install
# optional: re-capture from a running fresh walkthrough instance (frontend :3010 -> backend :8010)
node scripts/capture.cjs
# optional: regenerate narration WAVs (Windows SAPI) and timeline
pwsh -NoProfile -File scripts/tts.ps1
node scripts/make_timeline.cjs
# preview / render
npm run dev
npx remotion render src/index.ts Walkthrough out/walkthrough.mp4 --codec=h264 --crf=20 --concurrency=4
```

The render in `out/` is a high-bitrate intermediate; the committed `docs/walkthrough.mp4` was
compressed with a two-pass x264 encode to fit under GitHub's 100 MB file limit. See
[`../docs/WALKTHROUGH_SCRIPT.md`](../docs/WALKTHROUGH_SCRIPT.md) for the script and
chapter-to-source mapping.

Remotion license note: see https://github.com/remotion-dev/remotion/blob/main/LICENSE.md.
