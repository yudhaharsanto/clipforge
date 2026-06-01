import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import type { Aspect, CaptionPreset, WatermarkPosition, WatermarkType } from "@/lib/types";

const PRESET_COLORS: Record<CaptionPreset, { fill: string; accent: string }> = {
  bold: { fill: "#FFFFFF", accent: "#FFD400" },
  neon: { fill: "#FFFFFF", accent: "#FF2BD6" },
  karaoke: { fill: "#FFFFFF", accent: "#29F19C" },
  minimal: { fill: "#FFFFFF", accent: "#FFFFFF" },
};

const CORNER: Record<WatermarkPosition, string> = {
  tl: "top-2 left-2",
  tr: "top-2 right-2",
  bl: "bottom-2 left-2",
  br: "bottom-2 right-2",
};

interface Props {
  aspect: Aspect;
  preset: CaptionPreset;
  font: string;
  captionPosition: number;
  uppercase: boolean;
  hookSample?: string;
  captionSample?: string;
  titleCard: boolean;
  outro: boolean;
  watermark: boolean;
  watermarkType: WatermarkType;
  watermarkText: string;
  watermarkLogoUrl?: string;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number;
}

type Phase = "intro" | "body" | "outro";

export function PreviewMock(props: Props) {
  const {
    aspect,
    preset,
    font,
    captionPosition,
    uppercase,
    hookSample = "You won't believe this",
    captionSample = "this is exactly how it works",
    titleCard,
    outro,
    watermark,
    watermarkType,
    watermarkText,
    watermarkLogoUrl,
    watermarkPosition,
    watermarkOpacity,
  } = props;

  const colors = PRESET_COLORS[preset];
  const aspectClass =
    aspect === "9:16" ? "aspect-[9/16]" : aspect === "1:1" ? "aspect-square" : "aspect-video";

  // Cycle intro -> body -> outro so the preview demonstrates the full flow.
  const [phase, setPhase] = useState<Phase>(titleCard ? "intro" : "body");
  useEffect(() => {
    const seq: Phase[] = [];
    if (titleCard) seq.push("intro");
    seq.push("body");
    if (outro) seq.push("outro");
    if (seq.length === 1) {
      setPhase("body");
      return;
    }
    let i = 0;
    setPhase(seq[0]);
    const t = setInterval(() => {
      i = (i + 1) % seq.length;
      setPhase(seq[i]);
    }, 1600);
    return () => clearInterval(t);
  }, [titleCard, outro]);

  const tx = (s: string) => (uppercase ? s.toUpperCase() : s);
  const wmText = watermarkType === "title" ? "Your Clip Title" : watermarkText || "@yourhandle";

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className={cn(
          "relative w-full max-w-[200px] overflow-hidden rounded-[1.4rem] border-4 border-zinc-800 bg-zinc-900 shadow-xl",
          aspectClass
        )}
        style={{ fontFamily: font }}
      >
        {/* faux video background */}
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-900/70 via-zinc-800 to-rose-900/50" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.12),transparent_60%)]" />

        {/* watermark */}
        {watermark && (
          <div className={cn("absolute z-20", CORNER[watermarkPosition])} style={{ opacity: watermarkOpacity }}>
            {watermarkType === "logo" && watermarkLogoUrl ? (
              <img src={watermarkLogoUrl} alt="logo" className="h-6 w-auto object-contain" />
            ) : (
              <span className="text-[8px] font-bold text-white drop-shadow">{wmText}</span>
            )}
          </div>
        )}

        <AnimatePresence mode="wait">
          {phase === "intro" && (
            <motion.div
              key="intro"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/45 px-3 text-center backdrop-blur-[1px]"
            >
              <span className="mb-1 text-[7px] font-bold" style={{ color: colors.accent }}>
                #topic
              </span>
              <span
                className="text-[15px] font-extrabold leading-tight text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]"
              >
                {tx(hookSample)}
              </span>
            </motion.div>
          )}

          {phase === "body" && (
            <motion.div
              key="body"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-10"
            >
              <div
                className="absolute inset-x-2 flex justify-center"
                style={{ top: `${captionPosition * 100}%`, transform: "translateY(-50%)" }}
              >
                <span
                  className="rounded px-1 text-center text-[10px] font-extrabold leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                  style={{ color: colors.fill }}
                >
                  {tx(captionSample).split(" ").map((w, i) => (
                    <span key={i} style={{ color: i === 2 ? colors.accent : colors.fill }}>
                      {w}{" "}
                    </span>
                  ))}
                </span>
              </div>
            </motion.div>
          )}

          {phase === "outro" && (
            <motion.div
              key="outro"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/55 px-3 text-center backdrop-blur-[1px]"
            >
              <span className="text-[13px] font-extrabold text-white">Follow for more</span>
              <span className="mt-1 text-[7px] font-semibold" style={{ color: colors.accent }}>
                Your Clip Title
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
        {(["intro", "body", "outro"] as Phase[])
          .filter((p) => (p === "intro" ? titleCard : p === "outro" ? outro : true))
          .map((p) => (
            <span
              key={p}
              className={cn(
                "rounded-full px-1.5 py-0.5 capitalize transition-colors",
                phase === p ? "bg-primary/20 text-primary" : "bg-secondary/40"
              )}
            >
              {p}
            </span>
          ))}
      </div>
    </div>
  );
}
