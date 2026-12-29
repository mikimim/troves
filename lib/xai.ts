const XAI_CHAT_URL = "https://api.x.ai/v1/chat/completions";
// Fast current non-reasoning Grok model. Override with XAI_MODEL if needed.
export const DEFAULT_XAI_MODEL = "grok-4.20-non-reasoning";

export type GrokCompleteOptions = {
  system: string;
  user: string;
  maxTokens: number;
  temperature?: number;
};

type GrokCompleter = (options: GrokCompleteOptions) => Promise<string | null>;

let grokCompleterForTests: GrokCompleter | null = null;

export function getXaiModel(): string {
  return process.env.XAI_MODEL?.trim() || DEFAULT_XAI_MODEL;
}

// Check scripts mock Grok here so classification can be exercised without a
// live xAI key. Production callers leave this unset.
export function setGrokCompleterForTests(completer: GrokCompleter | null): void {
  grokCompleterForTests = completer;
}

export function grokCompleterIsMocked(): boolean {
  return grokCompleterForTests !== null;
}

export function canCallGrok(): boolean {
  return Boolean(process.env.XAI_API_KEY?.trim()) || grokCompleterIsMocked();
}

export async function completeGrok(
  options: GrokCompleteOptions,
): Promise<string | null> {
  if (grokCompleterForTests) return grokCompleterForTests(options);

  const apiKey = process.env.XAI_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const response = await fetch(XAI_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: getXaiModel(),
        max_tokens: options.maxTokens,
        temperature: options.temperature ?? 0.3,
        messages: [
          { role: "system", content: options.system },
          { role: "user", content: options.user },
        ],
      }),
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    return typeof content === "string" ? content.trim() : null;
  } catch {
    return null;
  }
}
