import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

function getAnthropicClient(): Anthropic {
  if (client) return client;

  const apiKey =
    process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_API_KEY;
  const baseURL = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL;

  if (!apiKey) {
    throw new Error(
      "Anthropic API key is missing. Set ANTHROPIC_API_KEY locally, or provision the Replit Anthropic integration.",
    );
  }

  client = new Anthropic({
    apiKey,
    ...(baseURL ? { baseURL } : {}),
  });

  return client;
}

export const anthropic = {
  messages: {
    create: (...args: Parameters<Anthropic["messages"]["create"]>) =>
      getAnthropicClient().messages.create(...args),
  },
} as Anthropic;
