import { CaptionStyle, Watermark, WordStamp } from "./types.js";

/** Convert seconds -> ASS timestamp h:mm:ss.cc */
function ts(sec: number): string {
  if (sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.round((sec - Math.floor(sec)) * 100);
  const pad = (n: number, l = 2) => n.toString().padStart(l, "0");
  return `${h}:${pad(m)}:${pad(s)}.${pad(cs)}`;
}

/** hex "RRGGBB" -> ASS "&HBBGGRR" */
function assColor(hex: string): string {
  const clean = hex.replace("#", "").padEnd(6, "0").slice(0, 6);
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `&H00${b}${g}${r}`.toUpperCase();
}

/** alpha 0..1 (1 = opaque) -> ASS alpha override "&HAA&" (00 = opaque) */
function assAlpha(opacity: number): string {
  const a = Math.round((1 - Math.max(0, Math.min(1, opacity))) * 255);
  return `&H${a.toString(16).padStart(2, "0").toUpperCase()}&`;
}

function escapeText(t: string): string {
  return t.replace(/\n/g, " ").replace(/\{/g, "(").replace(/\}/g, ")").trim();
}

export interface CaptionOpts {
  words: WordStamp[];
  clipStart: number;
  clipEnd: number;
  style: CaptionStyle;
  /** ACTUAL rendered dimensions of the clip (required for correct placement) */
  videoW: number;
  videoH: number;
  /** optional hook text shown at the top for the first ~2.5s */
  hook?: string;
  watermark?: Watermark;
}

/**
 * Build an ASS subtitle file with word-level karaoke highlight.
 *
 * IMPORTANT: PlayResX/Y are set to the *actual* output dimensions so libass
 * does not anamorphically stretch text (the previous bug that pushed captions
 * out of frame for 1:1 / 16:9). MarginL/R keep multi-line wrapping inside the
 * safe area, and font size scales with the smaller dimension.
 */
export function buildAss(opts: CaptionOpts): string {
  const { words, clipStart, clipEnd, style } = opts;
  const W = opts.videoW;
  const H = opts.videoH;

  const local = words
    .filter((w) => w.end > clipStart && w.start < clipEnd)
    .map((w) => ({
      word: escapeText(style.uppercase ? w.word.toUpperCase() : w.word),
      start: Math.max(0, w.start - clipStart),
      end: Math.max(0, Math.min(w.end, clipEnd) - clipStart),
    }))
    .filter((w) => w.word.length > 0);

  const primary = assColor(style.primary);
  const outline = assColor(style.outline);
  const highlight = assColor(style.highlight);
  const font = style.font || "Arial";

  // Scale font relative to a 1080-wide reference so presets look consistent
  // across aspect ratios. Clamp so 16:9 (1920 wide) doesn't get huge text.
  const ref = Math.min(W, H);
  const fontSize = Math.round((style.fontSize * ref) / 1080);

  // Side margins keep wrapped lines inside the frame (the safe area).
  const marginLR = Math.round(W * 0.06);
  // Vertical position from style.position (0 top .. 1 bottom).
  const pos = Math.max(0, Math.min(1, style.position ?? 0.82));
  const marginV = Math.round(H * (1 - pos));

  const borderStyle = style.preset === "minimal" ? 1 : 3;
  const outlineW = style.preset === "neon" ? 2 : style.preset === "minimal" ? 1 : 4;
  const shadow = style.preset === "neon" ? 0 : 1;
  const hookSize = Math.round(fontSize * 1.05);
  const hookMarginV = Math.round(H * 0.08);

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,${font},${fontSize},${primary},${highlight},${outline},&H64000000,1,0,0,0,100,100,0.4,0,${borderStyle},${outlineW},${shadow},2,${marginLR},${marginLR},${marginV},1
Style: Hook,${font},${hookSize},${assColor("FFFFFF")},${highlight},${assColor("111111")},&H64000000,1,0,0,0,100,100,0,0,3,5,1,8,${marginLR},${marginLR},${hookMarginV},1
Style: Mark,${font},${Math.round(ref * 0.032)},${primary},${primary},${assColor("000000")},&H64000000,0,0,0,0,100,100,0,0,1,1,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines: string[] = [];
  const clipDur = clipEnd - clipStart;

  // Text watermark across the whole clip, pinned to a corner. Logo watermarks
  // are composited by ffmpeg instead, so skip them here.
  if (
    opts.watermark?.enabled &&
    opts.watermark.type !== "logo" &&
    opts.watermark.text.trim()
  ) {
    lines.push(buildWatermark(opts.watermark, W, H, ref, clipDur, font));
  }

  // Optional hook overlay at the top for the first beats of the clip.
  if (opts.hook && opts.hook.trim()) {
    const hookEnd = Math.min(clipDur, 2.6);
    lines.push(
      `Dialogue: 0,${ts(0)},${ts(hookEnd)},Hook,,0,0,0,,{\\fad(200,200)}${escapeText(
        opts.hook
      ).toUpperCase()}`
    );
  }

  // Group words into short phrases (max ~4 words / ~2.2s).
  const groups: (typeof local)[] = [];
  let cur: typeof local = [];
  let groupStart = 0;
  for (const w of local) {
    if (cur.length === 0) groupStart = w.start;
    cur.push(w);
    const span = w.end - groupStart;
    if (cur.length >= 4 || span >= 2.2) {
      groups.push(cur);
      cur = [];
    }
  }
  if (cur.length) groups.push(cur);

  const karaoke = style.preset === "karaoke" || style.preset === "neon";

  for (const g of groups) {
    if (!g.length) continue;
    const gStart = g[0].start;
    const gEnd = g[g.length - 1].end;
    let text: string;
    if (karaoke) {
      // Highlight each word as it is spoken, then settle back to primary.
      text = g
        .map(
          (w) =>
            `{\\1c${highlight}\\t(${Math.round((w.start - gStart) * 1000)},${Math.round(
              (w.end - gStart) * 1000
            )},\\1c${primary})}${w.word}`
        )
        .join(" ");
    } else {
      text = g.map((w) => w.word).join(" ");
    }
    lines.push(`Dialogue: 0,${ts(gStart)},${ts(gEnd)},Cap,,0,0,0,,{\\fad(80,80)}${text}`);
  }

  return header + lines.join("\n") + "\n";
}

function buildWatermark(
  wm: Watermark,
  W: number,
  H: number,
  ref: number,
  dur: number,
  _font: string
): string {
  const pad = Math.round(ref * 0.03);
  // \an anchor + \pos for precise corner placement.
  const map: Record<Watermark["position"], { an: number; x: number; y: number }> = {
    tl: { an: 7, x: pad, y: pad },
    tr: { an: 9, x: W - pad, y: pad },
    bl: { an: 1, x: pad, y: H - pad },
    br: { an: 3, x: W - pad, y: H - pad },
  };
  const p = map[wm.position] ?? map.br;
  const alpha = assAlpha(wm.opacity);
  return `Dialogue: 0,${ts(0)},${ts(dur)},Mark,,0,0,0,,{\\an${p.an}\\pos(${p.x},${p.y})\\alpha${alpha}}${escapeText(
    wm.text
  )}`;
}

/** Wrap text to roughly `max` characters per line, on word boundaries. */
function wrapText(text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [text];
}

export interface TitleCardOpts {
  /** big headline (the hook) */
  title: string;
  /** small kicker line above the headline */
  kicker?: string;
  style: CaptionStyle;
  videoW: number;
  videoH: number;
  durationSec: number;
}

/**
 * A bold, thumbnail-style intro card. Big centered headline with the preset's
 * highlight colour as an accent, a small kicker line, and a fade in/out so the
 * cut into the clip body is smooth.
 */
export function buildTitleCardAss(opts: TitleCardOpts): string {
  const { videoW: W, videoH: H, style } = opts;
  const ref = Math.min(W, H);
  const font = style.font || "Arial";
  const big = Math.round(ref * 0.115);
  const kickerSize = Math.round(ref * 0.04);
  const primary = assColor("FFFFFF");
  const outline = assColor("0A0A0A");
  const accent = assColor(style.highlight);
  const marginLR = Math.round(W * 0.08);
  const dur = Math.max(0.6, opts.durationSec);

  const headline = wrapText(
    (style.uppercase ? opts.title.toUpperCase() : opts.title).trim(),
    16
  ).join("\\N");
  const kicker = (opts.kicker ?? "").trim();

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,${font},${big},${primary},${primary},${outline},&H64000000,1,0,0,0,100,100,1,0,3,${Math.round(
    ref * 0.006
  )},2,5,${marginLR},${marginLR},0,1
Style: Kick,${font},${kickerSize},${accent},${accent},${outline},&H64000000,1,0,0,0,100,100,3,0,3,2,1,5,${marginLR},${marginLR},0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines: string[] = [];
  const fade = `\\fad(280,260)`;
  // Headline anchored at vertical centre.
  lines.push(
    `Dialogue: 0,${ts(0)},${ts(dur)},Title,,0,0,0,,{${fade}\\an5\\pos(${Math.round(
      W / 2
    )},${Math.round(H * 0.5)})}${escapeText(headline).replace(/\\N/g, "\\N")}`
  );
  if (kicker) {
    lines.push(
      `Dialogue: 0,${ts(0)},${ts(dur)},Kick,,0,0,0,,{${fade}\\an5\\pos(${Math.round(
        W / 2
      )},${Math.round(H * 0.32)})}${escapeText(
        style.uppercase ? kicker.toUpperCase() : kicker
      )}`
    );
  }
  return header + lines.join("\n") + "\n";
}

export interface OutroOpts {
  title: string;
  subtitle?: string;
  style: CaptionStyle;
  videoW: number;
  videoH: number;
  durationSec: number;
}

/** A simple closing card so clips don't end abruptly. */
export function buildOutroAss(opts: OutroOpts): string {
  const { videoW: W, videoH: H, style } = opts;
  const ref = Math.min(W, H);
  const font = style.font || "Arial";
  const big = Math.round(ref * 0.085);
  const subSize = Math.round(ref * 0.045);
  const primary = assColor("FFFFFF");
  const outline = assColor("0A0A0A");
  const accent = assColor(style.highlight);
  const marginLR = Math.round(W * 0.08);
  const dur = Math.max(0.6, opts.durationSec);

  const title = wrapText(
    (style.uppercase ? opts.title.toUpperCase() : opts.title).trim(),
    20
  ).join("\\N");
  const sub = (opts.subtitle ?? "").trim();

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: OTitle,${font},${big},${primary},${primary},${outline},&H64000000,1,0,0,0,100,100,1,0,3,3,1,5,${marginLR},${marginLR},0,1
Style: OSub,${font},${subSize},${accent},${accent},${outline},&H64000000,1,0,0,0,100,100,2,0,3,2,1,5,${marginLR},${marginLR},0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines: string[] = [];
  const fade = `\\fad(300,300)`;
  lines.push(
    `Dialogue: 0,${ts(0)},${ts(dur)},OTitle,,0,0,0,,{${fade}\\an5\\pos(${Math.round(
      W / 2
    )},${Math.round(H * (sub ? 0.46 : 0.5))})}${escapeText(title)}`
  );
  if (sub) {
    lines.push(
      `Dialogue: 0,${ts(0)},${ts(dur)},OSub,,0,0,0,,{${fade}\\an5\\pos(${Math.round(
        W / 2
      )},${Math.round(H * 0.58)})}${escapeText(style.uppercase ? sub.toUpperCase() : sub)}`
    );
  }
  return header + lines.join("\n") + "\n";
}
