import { useEffect, useState } from "react";
import { Settings, KeyRound, Check, ExternalLink, Loader2, RefreshCw, Cpu, Mic, ChevronDown } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getStoredKey,
  setStoredKey,
  getStoredBaseUrl,
  setStoredBaseUrl,
  getStoredModel,
  setStoredModel,
  getStoredTranscribeKey,
  setStoredTranscribeKey,
  getStoredTranscribeBaseUrl,
  setStoredTranscribeBaseUrl,
  getStoredTranscribeModel,
  setStoredTranscribeModel,
  fetchModels,
  type Health,
} from "@/lib/api";

export function SettingsDialog({
  health,
  onSaved,
}: {
  health: Health | null;
  onSaved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Cloud transcription (Whisper) fields.
  const [showWhisper, setShowWhisper] = useState(false);
  const [tKey, setTKey] = useState("");
  const [tBaseUrl, setTBaseUrl] = useState("");
  const [tModel, setTModel] = useState("");

  useEffect(() => {
    if (open) {
      setKey(getStoredKey());
      setBaseUrl(getStoredBaseUrl());
      setModel(getStoredModel());
      setTKey(getStoredTranscribeKey());
      setTBaseUrl(getStoredTranscribeBaseUrl());
      setTModel(getStoredTranscribeModel());
      setShowWhisper(
        Boolean(getStoredTranscribeKey() || getStoredTranscribeBaseUrl() || getStoredTranscribeModel())
      );
      setModelError(null);
    }
  }, [open]);

  // Persist key + base URL first so fetchModels picks them up, then load.
  const loadModels = async () => {
    setStoredKey(key.trim());
    setStoredBaseUrl(baseUrl.trim());
    setLoadingModels(true);
    setModelError(null);
    try {
      const res = await fetchModels();
      setModels(res.models);
      if (!model && res.models.length) {
        setModel(res.models.includes(res.default) ? res.default : res.models[0]);
      }
    } catch (e: any) {
      setModelError(e?.message ?? "Failed to load models");
      setModels([]);
    } finally {
      setLoadingModels(false);
    }
  };

  const save = () => {
    setStoredKey(key.trim());
    setStoredBaseUrl(baseUrl.trim());
    setStoredModel(model.trim());
    setStoredTranscribeKey(tKey.trim());
    setStoredTranscribeBaseUrl(tBaseUrl.trim());
    setStoredTranscribeModel(tModel.trim());
    setSaved(true);
    onSaved?.();
    setTimeout(() => setSaved(false), 1500);
    setTimeout(() => setOpen(false), 700);
  };

  const hasKey = Boolean(getStoredKey()) || health?.hasServerKey;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Settings className="size-4" />
          Settings
          {!hasKey && <span className="size-2 rounded-full bg-rose-500 animate-glow-pulse" />}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-5 text-primary" /> Provider settings
          </DialogTitle>
          <DialogDescription>
            Stored only in your browser (localStorage) and sent per-request. Works with OpenAI
            or any compatible gateway (Azure, OpenRouter, local LLM).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="apikey">API key</Label>
            <Input
              id="apikey"
              type="password"
              placeholder="sk-..."
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="baseurl">API base URL (optional)</Label>
            <Input
              id="baseurl"
              type="text"
              placeholder="https://api.openai.com/v1"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Leave blank for OpenAI. Example: https://openrouter.ai/api/v1
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="model" className="flex items-center gap-1.5">
                <Cpu className="size-3.5" /> Model
              </Label>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 px-2 text-xs"
                onClick={loadModels}
                disabled={loadingModels || !key.trim()}
              >
                {loadingModels ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                {models.length ? "Reload" : "Load models"}
              </Button>
            </div>

            {models.length > 0 ? (
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger id="model">
                  <SelectValue placeholder="Select a model" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {models.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id="model"
                type="text"
                placeholder="gpt-4o (or load the list)"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            )}

            {modelError && <p className="text-[11px] text-rose-400">{modelError}</p>}
            {models.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                {models.length} models available
              </p>
            )}
          </div>

          <div className="space-y-1.5 rounded-lg bg-secondary/40 px-3 py-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Server</span>
              {health ? (
                <Badge variant={health.hasServerKey ? "default" : "muted"}>
                  {health.hasServerKey ? "server key present" : "no server key"}
                </Badge>
              ) : (
                <Badge variant="muted">offline</Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Transcription</span>
              <Badge variant="accent">
                local whisper{health?.whisperModel ? ` · ${health.whisperModel}` : ""}
              </Badge>
            </div>
          </div>

          {/* Cloud transcription (Whisper) — used when a job picks API mode */}
          <div className="rounded-lg border border-border">
            <button
              onClick={() => setShowWhisper((s) => !s)}
              className="flex w-full items-center justify-between px-3 py-2.5 text-sm"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <Mic className="size-4 text-primary" /> Cloud transcription (Whisper API)
              </span>
              <ChevronDown className={`size-4 transition-transform ${showWhisper ? "rotate-180" : ""}`} />
            </button>
            {showWhisper && (
              <div className="space-y-3 border-t border-border px-3 py-3">
                <p className="text-[11px] text-muted-foreground">
                  Only used when a job's transcription mode is set to “API”. Leave blank to
                  reuse the provider key above. Your gateway must expose an audio/transcription
                  model (e.g. whisper-1) — the local mode needs none of this.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="tkey">Whisper API key</Label>
                  <Input
                    id="tkey"
                    type="password"
                    placeholder="reuse provider key if blank"
                    value={tKey}
                    onChange={(e) => setTKey(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tbase">Whisper base URL</Label>
                  <Input
                    id="tbase"
                    type="text"
                    placeholder="https://api.openai.com/v1"
                    value={tBaseUrl}
                    onChange={(e) => setTBaseUrl(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tmodel">Whisper model</Label>
                  <Input
                    id="tmodel"
                    type="text"
                    placeholder="whisper-1"
                    value={tModel}
                    onChange={(e) => setTModel(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <a
            href="https://platform.openai.com/api-keys"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Get an API key <ExternalLink className="size-3" />
          </a>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="gradient" onClick={save}>
            {saved ? (
              <>
                <Check className="size-4" /> Saved
              </>
            ) : (
              "Save"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
