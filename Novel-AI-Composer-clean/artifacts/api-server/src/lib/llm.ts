import { anthropic } from "@workspace/integrations-anthropic-ai";
import OpenAI from "openai";
import {
  db,
  projectSettingsTable,
  userSecretsTable,
  learnedPreferencesTable,
} from "@workspace/db";
import { desc, eq } from "drizzle-orm";

export type LlmProvider = "anthropic" | "openai";

export type LlmTier = "default" | "quality" | "fast";

export const ANTHROPIC_MODELS: Record<LlmTier, string> = {
  default: "claude-sonnet-4-5",
  quality: "claude-opus-4-5",
  fast: "claude-haiku-4-5",
};

export const OPENAI_MODELS: Record<LlmTier, string> = {
  default: "gpt-5.4",
  quality: "gpt-5.4",
  fast: "gpt-5-mini",
};

export const MODEL_DEFAULT = ANTHROPIC_MODELS.default;
export const MODEL_QUALITY = ANTHROPIC_MODELS.quality;
export const MODEL_FAST = ANTHROPIC_MODELS.fast;

let _platformOpenai: OpenAI | null = null;
function getPlatformOpenAI(): OpenAI {
  if (_platformOpenai) return _platformOpenai;
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OpenAI API key is missing. Set OPENAI_API_KEY locally, or provision the Replit OpenAI integration.",
    );
  }
  _platformOpenai = new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });
  return _platformOpenai;
}

interface UserOpenAiCacheEntry {
  client: OpenAI | null;
  at: number;
}
const userOpenAiCache = new Map<string, UserOpenAiCacheEntry>();
const USER_OPENAI_TTL_MS = 60_000;

async function getUserOpenAI(userId: string): Promise<OpenAI | null> {
  const cached = userOpenAiCache.get(userId);
  if (cached && Date.now() - cached.at < USER_OPENAI_TTL_MS) return cached.client;
  const [row] = await db
    .select()
    .from(userSecretsTable)
    .where(eq(userSecretsTable.userId, userId));
  const key = row?.openaiApiKey?.trim() ?? "";
  const client = key ? new OpenAI({ apiKey: key }) : null;
  userOpenAiCache.set(userId, { client, at: Date.now() });
  return client;
}

export function invalidateUserOpenAi(userId: string): void {
  userOpenAiCache.delete(userId);
}

function pickModel(provider: LlmProvider, tier: LlmTier, override?: string): string {
  if (override && override.trim()) return override.trim();
  return provider === "openai" ? OPENAI_MODELS[tier] : ANTHROPIC_MODELS[tier];
}

export interface LlmCallOptions {
  system: string;
  user: string;
  tier?: LlmTier;
  maxTokens?: number;
  temperature?: number;
  provider?: LlmProvider;
  model?: string;
  projectId?: number;
  userId?: string;
}

interface ResolvedLlm {
  provider: LlmProvider;
  model?: string;
}

const projectLlmCache = new Map<number, { value: ResolvedLlm; at: number }>();
const PROJECT_LLM_TTL_MS = 30_000;

export async function resolveProjectLlm(projectId: number): Promise<ResolvedLlm> {
  const cached = projectLlmCache.get(projectId);
  if (cached && Date.now() - cached.at < PROJECT_LLM_TTL_MS) return cached.value;
  const [row] = await db
    .select()
    .from(projectSettingsTable)
    .where(eq(projectSettingsTable.projectId, projectId));
  const content = (row?.content ?? {}) as { aiProvider?: string; aiModel?: string };
  const provider: LlmProvider =
    content.aiProvider === "openai" ? "openai" : "anthropic";
  const model = content.aiModel?.trim() || undefined;
  const value: ResolvedLlm = { provider, model };
  projectLlmCache.set(projectId, { value, at: Date.now() });
  return value;
}

export function invalidateProjectLlm(projectId: number): void {
  projectLlmCache.delete(projectId);
}

const learnedPrefsCache = new Map<number, { value: string; at: number }>();
const LEARNED_PREFS_TTL_MS = 30_000;

async function loadLearnedPrefsBlock(projectId: number): Promise<string> {
  const cached = learnedPrefsCache.get(projectId);
  if (cached && Date.now() - cached.at < LEARNED_PREFS_TTL_MS) return cached.value;
  const rows = await db
    .select()
    .from(learnedPreferencesTable)
    .where(eq(learnedPreferencesTable.projectId, projectId))
    .orderBy(desc(learnedPreferencesTable.createdAt))
    .limit(40);
  const lines = rows
    .map((r) => `- (${r.kind}) ${r.content.replace(/\s+/g, " ").trim()}`)
    .filter((l) => l.length > 6);
  const value = lines.length
    ? `\n\nLEARNED AUTHOR PREFERENCES (always honor unless explicitly overridden):\n${lines.join("\n")}`
    : "";
  learnedPrefsCache.set(projectId, { value, at: Date.now() });
  return value;
}

export function invalidateLearnedPrefs(projectId: number): void {
  learnedPrefsCache.delete(projectId);
}

async function effectiveProvider(opts: LlmCallOptions): Promise<ResolvedLlm> {
  if (opts.provider) return { provider: opts.provider, model: opts.model };
  if (opts.projectId !== undefined) {
    const r = await resolveProjectLlm(opts.projectId);
    return { provider: r.provider, model: opts.model ?? r.model };
  }
  return { provider: "anthropic", model: opts.model };
}

export async function callLlm(opts: LlmCallOptions): Promise<string> {
  const { provider, model: modelOverride } = await effectiveProvider(opts);
  const tier = opts.tier ?? "default";
  const model = pickModel(provider, tier, modelOverride);
  const maxTokens = opts.maxTokens ?? 4096;

  let system = opts.system;
  if (opts.projectId !== undefined) {
    system += await loadLearnedPrefsBlock(opts.projectId);
  }

  if (provider === "openai") {
    const userClient = opts.userId ? await getUserOpenAI(opts.userId) : null;
    const client = userClient ?? getPlatformOpenAI();
    const isGpt5OrReasoning = /^gpt-5/.test(model) || /^o[34]/.test(model);
    const params: Record<string, unknown> = {
      model,
      stream: false,
      max_completion_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: opts.user },
      ],
    };
    if (!isGpt5OrReasoning) {
      params.temperature = opts.temperature ?? 0.85;
    }
    const response = await client.chat.completions.create(
      params as unknown as Parameters<typeof client.chat.completions.create>[0],
    );
    const text =
      "choices" in response ? (response.choices[0]?.message?.content ?? "") : "";
    return text.trim();
  }

  const response = await anthropic.messages.create({
    model,
    max_tokens: maxTokens,
    temperature: opts.temperature ?? 0.85,
    system,
    messages: [{ role: "user", content: opts.user }],
  });
  const textParts = response.content
    .filter((b): b is { type: "text"; text: string } & typeof b => b.type === "text")
    .map((b) => b.text);
  return textParts.join("\n").trim();
}

export async function callLlmJson<T>(opts: LlmCallOptions): Promise<T> {
  const raw = await callLlm({
    ...opts,
    system: `${opts.system}\n\nReturn ONLY raw JSON. No prose, no code fences.`,
  });
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?/, "").replace(/```$/, "").trim();
  }
  const firstBrace = cleaned.indexOf("{");
  const firstBracket = cleaned.indexOf("[");
  let start = -1;
  if (firstBrace >= 0 && (firstBracket < 0 || firstBrace < firstBracket)) start = firstBrace;
  else if (firstBracket >= 0) start = firstBracket;
  if (start > 0) cleaned = cleaned.slice(start);
  return JSON.parse(cleaned) as T;
}
