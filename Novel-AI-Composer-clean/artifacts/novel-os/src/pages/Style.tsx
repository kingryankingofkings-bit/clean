import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { useGetStyle, useGetProjectSettings } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardDescription, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, Cpu } from "lucide-react";
import { toast } from "sonner";

type AiProvider = "anthropic" | "openai";

const AUTO_MODEL = "__auto__";
const PROVIDER_MODELS: Record<AiProvider, Array<{ value: string; label: string }>> = {
  anthropic: [
    { value: AUTO_MODEL, label: "Auto (tier-based)" },
    { value: "claude-opus-4-5", label: "Claude Opus 4.5 — quality" },
    { value: "claude-sonnet-4-5", label: "Claude Sonnet 4.5 — default" },
    { value: "claude-haiku-4-5", label: "Claude Haiku 4.5 — fast" },
  ],
  openai: [
    { value: AUTO_MODEL, label: "Auto (tier-based)" },
    { value: "gpt-5.4", label: "GPT-5.4 — quality" },
    { value: "gpt-5", label: "GPT-5" },
    { value: "gpt-5-mini", label: "GPT-5 mini — fast" },
    { value: "gpt-5-nano", label: "GPT-5 nano — fastest" },
  ],
};

const SLIDERS: Array<{ key: keyof api.StyleContent; label: string; hint: string }> = [
  { key: "narrationDistance", label: "Narration Distance", hint: "Tight intimate ↔ Cosmic distant" },
  { key: "omniscientScope", label: "Omniscient Scope", hint: "Single-mind ↔ All-knowing" },
  { key: "proseDensity", label: "Prose Density", hint: "Sparse ↔ Lush" },
  { key: "sensoryDensity", label: "Sensory Density", hint: "Surface ↔ Saturated" },
  { key: "descriptiveRichness", label: "Descriptive Richness", hint: "Plain ↔ Ornate" },
  { key: "actionChoreography", label: "Action Choreography", hint: "Restrained ↔ Visceral" },
  { key: "horrorDread", label: "Horror Dread", hint: "Atmospheric ↔ Suffocating" },
  { key: "bodyHorror", label: "Body Horror", hint: "Suggested ↔ Graphic" },
  { key: "philosophicalDepth", label: "Philosophical Depth", hint: "Surface ↔ Existential" },
  { key: "sexualityIntensity", label: "Sexuality Intensity", hint: "Off-page ↔ Explicit" },
  { key: "profanity", label: "Profanity", hint: "Clean ↔ Unrestricted" },
  { key: "technoDetail", label: "Techno Detail", hint: "Minimal ↔ Hard SF" },
  { key: "pacing", label: "Pacing", hint: "Languid ↔ Breakneck" },
  { key: "darkness", label: "Darkness", hint: "Light ↔ Pitch black" },
  { key: "hopeVsDespair", label: "Hope vs Despair", hint: "Despairing ↔ Hopeful" },
];

const RATINGS: api.StyleContentRatingPreset[] = ["Clean", "PG-13", "R", "Hard-R Custom"];

export default function Style() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const styleQ = useGetStyle(projectId);
  const settingsQ = useGetProjectSettings(projectId);
  const update = api.useUpdateStyle();
  const updateSettings = api.useUpdateProjectSettings();

  const [content, setContent] = useState<api.StyleContent>({});
  const [provider, setProvider] = useState<AiProvider>("anthropic");
  const [model, setModel] = useState<string>(AUTO_MODEL);

  useEffect(() => {
    if (styleQ.data?.content) setContent(styleQ.data.content);
  }, [styleQ.data]);

  useEffect(() => {
    const c = settingsQ.data?.content;
    if (!c) return;
    const p = c.aiProvider === "openai" ? "openai" : "anthropic";
    setProvider(p);
    setModel(c.aiModel && c.aiModel.length > 0 ? c.aiModel : AUTO_MODEL);
  }, [settingsQ.data]);

  const onSave = () => {
    update.mutate(
      { id: projectId, data: { content } },
      {
        onSuccess: () => {
          toast.success("Style saved");
          qc.invalidateQueries({ queryKey: api.getGetStyleQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onSaveAi = () => {
    const persistedModel = model === AUTO_MODEL ? "" : model;
    updateSettings.mutate(
      {
        id: projectId,
        data: { content: { aiProvider: provider, aiModel: persistedModel } },
      },
      {
        onSuccess: () => {
          toast.success(
            `AI engine set to ${provider === "openai" ? "ChatGPT" : "Claude"}${
              persistedModel ? ` · ${persistedModel}` : " · Auto"
            }`,
          );
          qc.invalidateQueries({ queryKey: api.getGetProjectSettingsQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Style & Rating</h1>
          <p className="text-sm text-muted-foreground">Steer prose intensity, distance, and content rating.</p>
        </div>
        <Button onClick={onSave} disabled={update.isPending}>
          <Save className="h-4 w-4 mr-2" />
          Save
        </Button>
      </div>

      <Card data-testid="card-ai-engine">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            <CardTitle>AI Engine</CardTitle>
          </div>
          <CardDescription>
            Choose which model writes for this project. Switch any time — it applies to drafts, scene actions, suggestions, the master outline, the gap detector, and the continuity scanner.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Provider
              </Label>
              <Select
                value={provider}
                onValueChange={(v) => {
                  const next = v as AiProvider;
                  setProvider(next);
                  setModel("");
                }}
              >
                <SelectTrigger className="w-56" data-testid="select-ai-provider">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="anthropic">Claude (Anthropic)</SelectItem>
                  <SelectItem value="openai">ChatGPT (OpenAI)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Model
              </Label>
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger className="w-72" data-testid="select-ai-model">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_MODELS[provider].map((m) => (
                    <SelectItem key={m.value || "auto"} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={onSaveAi}
              disabled={updateSettings.isPending}
              variant="secondary"
              data-testid="button-save-ai"
            >
              <Save className="h-4 w-4 mr-2" />
              Save engine
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Content Rating</CardTitle>
        </CardHeader>
        <CardContent>
          <Select
            value={content.ratingPreset ?? "R"}
            onValueChange={(v) => setContent({ ...content, ratingPreset: v as api.StyleContentRatingPreset })}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RATINGS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Style Sliders</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {SLIDERS.map(({ key, label, hint }) => {
            const value = (content[key] as number | undefined) ?? 50;
            return (
              <div key={key as string}>
                <div className="flex items-baseline justify-between">
                  <Label>{label}</Label>
                  <span className="text-sm font-mono text-muted-foreground">{value}</span>
                </div>
                <Slider
                  value={[value]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={(v) => setContent({ ...content, [key]: v[0] })}
                  className="mt-2"
                />
                <p className="text-xs text-muted-foreground mt-1">{hint}</p>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sentence Rhythm</CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            value={content.sentenceRhythm ?? ""}
            onChange={(e) => setContent({ ...content, sentenceRhythm: e.target.value })}
            placeholder="Notes on sentence cadence (e.g. short→long pulses; long winding clauses)"
          />
        </CardContent>
      </Card>
    </div>
  );
}
