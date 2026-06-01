import { useCallback, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  UploadCloud,
  Film,
  Sparkles,
  Loader2,
  Link2,
  Youtube,
  Type,
  Stamp,
  Mic,
  ChevronDown,
  Clapperboard,
  Image as ImageIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { PreviewMock } from "@/components/PreviewMock";
import { uploadLogo } from "@/lib/api";
import { cn } from "@/lib/utils";
import type {
  Aspect,
  CaptionPreset,
  TranscribeMode,
  WatermarkPosition,
  WatermarkType,
} from "@/lib/types";

const PRESETS: { id: CaptionPreset; label: string; desc: string; swatch: string }[] = [
  { id: "bold", label: "Bold", desc: "White + yellow pop", swatch: "from-white to-yellow-400" },
  { id: "neon", label: "Neon", desc: "Cyan/magenta glow", swatch: "from-cyan-400 to-fuchsia-500" },
  { id: "karaoke", label: "Karaoke", desc: "Word-by-word fill", swatch: "from-emerald-300 to-emerald-500" },
  { id: "minimal", label: "Minimal", desc: "Clean, no fuss", swatch: "from-zinc-200 to-zinc-400" },
];

const DEFAULT_FONTS = [
  "Arial",
  "Arial Black",
  "Impact",
  "Bahnschrift",
  "Segoe UI",
  "Verdana",
  "Tahoma",
  "Georgia",
  "Trebuchet MS",
  "Comic Sans MS",
];

export interface SubmitOptions {
  aspect: Aspect;
  preset: CaptionPreset;
  font: string;
  captionPosition: number;
  transcribeMode: TranscribeMode;
  titleCard: boolean;
  outro: boolean;
  watermark: boolean;
  watermarkType: WatermarkType;
  watermarkText: string;
  watermarkLogoPath: string;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number;
  watermarkScale: number;
}

interface Props {
  fonts?: string[];
  onSubmitFile: (opts: SubmitOptions & { file: File }) => void;
  onSubmitUrl: (opts: SubmitOptions & { url: string }) => void;
  uploading: boolean;
  uploadPct: number;
  submittingUrl: boolean;
  disabled?: boolean;
}

export function UploadPanel({
  fonts,
  onSubmitFile,
  onSubmitUrl,
  uploading,
  uploadPct,
  submittingUrl,
  disabled,
}: Props) {
  const [tab, setTab] = useState<"file" | "url">("file");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const [preset, setPreset] = useState<CaptionPreset>("bold");
  const [font, setFont] = useState("Arial");
  const [captionPosition, setCaptionPosition] = useState(0.82);
  const [transcribeMode, setTranscribeMode] = useState<TranscribeMode>("local");
  const [titleCard, setTitleCard] = useState(true);
  const [outro, setOutro] = useState(true);
  const [wm, setWm] = useState(false);
  const [wmType, setWmType] = useState<WatermarkType>("text");
  const [wmText, setWmText] = useState("@yourhandle");
  const [wmLogoPath, setWmLogoPath] = useState("");
  const [wmLogoUrl, setWmLogoUrl] = useState("");
  const [wmLogoUploading, setWmLogoUploading] = useState(false);
  const [wmPos, setWmPos] = useState<WatermarkPosition>("br");
  const [wmOpacity, setWmOpacity] = useState(0.7);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);

  const fontList = fonts && fonts.length ? fonts : DEFAULT_FONTS;

  const pick = useCallback((f: File | null) => {
    if (f && f.type.startsWith("video/")) setFile(f);
  }, []);

  const onLogoPick = async (f: File | null) => {
    if (!f) return;
    setWmLogoUploading(true);
    try {
      const res = await uploadLogo(f);
      setWmLogoPath(res.path);
      setWmLogoUrl(res.previewUrl);
    } catch {
      setWmLogoPath("");
      setWmLogoUrl("");
    } finally {
      setWmLogoUploading(false);
    }
  };

  const busy = uploading || submittingUrl;
  const canSubmit = tab === "file" ? Boolean(file) : url.trim().length > 5;

  const opts = (): SubmitOptions => ({
    aspect,
    preset,
    font,
    captionPosition,
    transcribeMode,
    titleCard,
    outro,
    watermark: wm,
    watermarkType: wmType,
    watermarkText: wmText,
    watermarkLogoPath: wmLogoPath,
    watermarkPosition: wmPos,
    watermarkOpacity: wmOpacity,
    watermarkScale: 0.18,
  });

  const submit = () => {
    if (tab === "file" && file) onSubmitFile({ ...opts(), file });
    else if (tab === "url" && url.trim()) onSubmitUrl({ ...opts(), url: url.trim() });
  };

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-5 p-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "file" | "url")}>
          <TabsList className="w-full">
            <TabsTrigger value="file" className="flex-1">
              <UploadCloud className="size-4" /> Upload file
            </TabsTrigger>
            <TabsTrigger value="url" className="flex-1">
              <Link2 className="size-4" /> Paste URL
            </TabsTrigger>
          </TabsList>

          <TabsContent value="file">
            <motion.div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pick(e.dataTransfer.files?.[0] ?? null);
              }}
              onClick={() => inputRef.current?.click()}
              animate={{ scale: dragging ? 1.01 : 1 }}
              className={cn(
                "relative cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-colors",
                dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
              )}
            >
              <input
                ref={inputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => pick(e.target.files?.[0] ?? null)}
              />
              <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-accent/20">
                {file ? (
                  <Film className="size-7 text-primary" />
                ) : (
                  <UploadCloud className="size-7 text-primary" />
                )}
              </div>
              {file ? (
                <div className="mt-4">
                  <p className="font-medium">{file.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {(file.size / 1024 / 1024).toFixed(1)} MB · click to replace
                  </p>
                </div>
              ) : (
                <div className="mt-4">
                  <p className="font-display text-lg font-semibold">Drop a long-form video</p>
                  <p className="text-sm text-muted-foreground">
                    podcasts, interviews, webinars, vlogs — MP4, MOV, MKV up to 2GB
                  </p>
                </div>
              )}
            </motion.div>
          </TabsContent>

          <TabsContent value="url">
            <div className="rounded-2xl border border-border p-6">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500/20 to-accent/20">
                <Youtube className="size-7 text-rose-400" />
              </div>
              <Input
                type="url"
                inputMode="url"
                placeholder="https://youtube.com/watch?v=…  ·  TikTok, Instagram, X, Vimeo…"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="h-12 text-center"
              />
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Powered by yt-dlp. We download the source, then run the same AI pipeline.
              </p>
            </div>
          </TabsContent>
        </Tabs>

        {/* Core options + live preview */}
        <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Aspect ratio
                </p>
                <Select value={aspect} onValueChange={(v) => setAspect(v as Aspect)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="9:16">9:16 — Reels / TikTok / Shorts</SelectItem>
                    <SelectItem value="1:1">1:1 — Square feed</SelectItem>
                    <SelectItem value="16:9">16:9 — Landscape</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Caption style
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPreset(p.id)}
                      className={cn(
                        "group flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all",
                        preset === p.id
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/40"
                      )}
                    >
                      <span className={cn("size-6 shrink-0 rounded-md bg-gradient-to-br", p.swatch)} />
                      <span className="leading-tight">
                        <span className="block text-sm font-medium">{p.label}</span>
                        <span className="block text-[10px] text-muted-foreground">{p.desc}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Intro / outro toggles */}
            <div className="grid grid-cols-2 gap-3">
              <label
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 transition-colors",
                  titleCard ? "border-primary bg-primary/10" : "border-border"
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Clapperboard className="size-4 text-primary" /> Title card
                </span>
                <input
                  type="checkbox"
                  checked={titleCard}
                  onChange={(e) => setTitleCard(e.target.checked)}
                  className="size-4 accent-primary"
                />
              </label>
              <label
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 transition-colors",
                  outro ? "border-primary bg-primary/10" : "border-border"
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Film className="size-4 text-primary" /> Outro card
                </span>
                <input
                  type="checkbox"
                  checked={outro}
                  onChange={(e) => setOutro(e.target.checked)}
                  className="size-4 accent-primary"
                />
              </label>
            </div>
          </div>

          {/* Live preview */}
          <div className="flex flex-col items-center justify-start gap-1 rounded-xl border border-border bg-secondary/20 p-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Live preview
            </p>
            <PreviewMock
              aspect={aspect}
              preset={preset}
              font={font}
              captionPosition={captionPosition}
              uppercase={preset !== "minimal"}
              titleCard={titleCard}
              outro={outro}
              watermark={wm}
              watermarkType={wmType}
              watermarkText={wmText}
              watermarkLogoUrl={wmLogoUrl}
              watermarkPosition={wmPos}
              watermarkOpacity={wmOpacity}
            />
          </div>
        </div>

        {/* Advanced toggle */}
        <button
          onClick={() => setShowAdvanced((s) => !s)}
          className="flex w-full items-center justify-between rounded-lg bg-secondary/40 px-3 py-2 text-sm transition-colors hover:bg-secondary/60"
        >
          <span className="font-medium">Advanced — font, position, watermark, transcription</span>
          <ChevronDown className={cn("size-4 transition-transform", showAdvanced && "rotate-180")} />
        </button>

        {showAdvanced && (
          <div className="space-y-4 rounded-xl border border-border p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Type className="size-3.5" /> Caption font
                </p>
                <Select value={font} onValueChange={setFont}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {fontList.map((f) => (
                      <SelectItem key={f} value={f}>
                        <span style={{ fontFamily: f }}>{f}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Mic className="size-3.5" /> Transcription
                </p>
                <Select
                  value={transcribeMode}
                  onValueChange={(v) => setTranscribeMode(v as TranscribeMode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="local">Local — faster-whisper (free)</SelectItem>
                    <SelectItem value="api">API — cloud Whisper (set key in Settings)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium uppercase tracking-wide text-muted-foreground">
                  Caption position
                </span>
                <span className="text-muted-foreground">
                  {captionPosition < 0.4 ? "top" : captionPosition > 0.7 ? "bottom" : "middle"}
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.92}
                step={0.01}
                value={captionPosition}
                onChange={(e) => setCaptionPosition(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>

            {/* Watermark */}
            <div className="space-y-3 rounded-lg bg-secondary/30 p-3">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Stamp className="size-4 text-primary" /> Watermark
                </span>
                <input
                  type="checkbox"
                  checked={wm}
                  onChange={(e) => setWm(e.target.checked)}
                  className="size-4 accent-primary"
                />
              </label>

              {wm && (
                <div className="space-y-3">
                  {/* type selector */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "text", label: "Text" },
                        { id: "title", label: "Clip title" },
                        { id: "logo", label: "Logo" },
                      ] as { id: WatermarkType; label: string }[]
                    ).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setWmType(t.id)}
                        className={cn(
                          "rounded-md border px-2 py-1.5 text-xs font-medium transition-colors",
                          wmType === t.id
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border hover:border-primary/40"
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {wmType === "text" && (
                    <Input
                      placeholder="@yourhandle"
                      value={wmText}
                      onChange={(e) => setWmText(e.target.value)}
                    />
                  )}
                  {wmType === "title" && (
                    <p className="text-xs text-muted-foreground">
                      Each clip's AI-generated title is stamped on the video.
                    </p>
                  )}
                  {wmType === "logo" && (
                    <div className="flex items-center gap-3">
                      <input
                        ref={logoRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => onLogoPick(e.target.files?.[0] ?? null)}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => logoRef.current?.click()}
                        disabled={wmLogoUploading}
                      >
                        {wmLogoUploading ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <ImageIcon className="size-4" />
                        )}
                        {wmLogoUrl ? "Replace logo" : "Upload logo"}
                      </Button>
                      {wmLogoUrl && (
                        <img
                          src={wmLogoUrl}
                          alt="logo preview"
                          className="h-8 w-auto rounded bg-black/30 object-contain p-0.5"
                        />
                      )}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select value={wmPos} onValueChange={(v) => setWmPos(v as WatermarkPosition)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="br">Bottom right</SelectItem>
                        <SelectItem value="bl">Bottom left</SelectItem>
                        <SelectItem value="tr">Top right</SelectItem>
                        <SelectItem value="tl">Top left</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Opacity</span>
                        <span>{Math.round(wmOpacity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={wmOpacity}
                        onChange={(e) => setWmOpacity(Number(e.target.value))}
                        className="w-full accent-primary"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {uploading && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Uploading…</span>
              <span>{uploadPct}%</span>
            </div>
            <Progress value={uploadPct} />
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="muted">{transcribeMode === "local" ? "local whisper" : "cloud whisper"}</Badge>
            {titleCard && <Badge variant="muted">title card</Badge>}
            {outro && <Badge variant="muted">outro</Badge>}
            {wm && <Badge variant="muted">watermark</Badge>}
          </div>
          <Button
            variant="gradient"
            size="lg"
            disabled={!canSubmit || busy || disabled}
            onClick={submit}
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" />{" "}
                {submittingUrl ? "Fetching…" : "Forging…"}
              </>
            ) : (
              <>
                <Sparkles className="size-4" /> Forge clips
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
