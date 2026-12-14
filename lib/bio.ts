import Anthropic from "@anthropic-ai/sdk";

export type Bio = {
  text: string;
  source: "wikipedia" | "claude";
  url?: string;
};

type CacheEntry = Bio | { source: "none" };

const cache = new Map<string, CacheEntry>();
const MAX_CACHE = 2000;

const UA = "arch-books/0.1 (mimi@spacial.io)";

async function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

// Keywords that indicate the Wikipedia page is actually about an architect,
// designer, urbanist, architectural critic/historian, or related figure.
const ARCH_KEYWORDS = [
  "architect",
  "architecture",
  "architectural",
  "urbanist",
  "urbanism",
  "urban plan",
  "urban design",
  "interior design",
  "industrial design",
  "furniture design",
  "landscape design",
  "theorist",
  "architecture critic",
  "architectural critic",
  "architectural historian",
  "pritzker",
  "aga khan award",
  "royal gold medal",
  "aia gold medal",
  "architectural photograph",
  "built environment",
  "architectural practice",
  "architectural firm",
  "modernism",
  "brutalism",
  "deconstructivism",
  "postmodernism",
  "bauhaus",
  "metabolism",
];

function isArchitecturalExtract(extract: string): boolean {
  const lower = extract.toLowerCase();
  return ARCH_KEYWORDS.some((kw) => lower.includes(kw));
}

type WikiResponse = {
  type?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
};

async function wikiLookup(title: string): Promise<WikiResponse | null> {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": UA },
        next: { revalidate: 604800 },
      });
      if (r.status === 429 || r.status >= 500) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      if (r.status === 404) return null;
      if (!r.ok) return null;
      return (await r.json()) as WikiResponse;
    } catch {
      await sleep(500 * (attempt + 1));
    }
  }
  return null;
}

async function fetchWikipediaSummary(
  name: string,
): Promise<{ extract: string; url: string } | null> {
  const baseTitle = name.replace(/ /g, "_");

  // Try the exact title first.
  const first = await wikiLookup(baseTitle);
  if (
    first &&
    first.type !== "disambiguation" &&
    first.extract &&
    first.extract.length >= 40 &&
    isArchitecturalExtract(first.extract)
  ) {
    return {
      extract: truncateToSentence(first.extract, 400),
      url:
        first.content_urls?.desktop?.page ??
        `https://en.wikipedia.org/wiki/${encodeURIComponent(baseTitle)}`,
    };
  }

  // If the exact title missed or returned the wrong person, try the
  // (architect) disambiguator — Wikipedia's convention for the arch namesake.
  const disambigTitle = `${baseTitle}_(architect)`;
  const second = await wikiLookup(disambigTitle);
  if (
    second &&
    second.type !== "disambiguation" &&
    second.extract &&
    second.extract.length >= 40 &&
    isArchitecturalExtract(second.extract)
  ) {
    return {
      extract: truncateToSentence(second.extract, 400),
      url:
        second.content_urls?.desktop?.page ??
        `https://en.wikipedia.org/wiki/${encodeURIComponent(disambigTitle)}`,
    };
  }

  return null;
}

function truncateToSentence(text: string, max: number): string {
  if (text.length <= max) return text.trim();
  const slice = text.slice(0, max);
  const lastPeriod = slice.lastIndexOf(". ");
  if (lastPeriod > max * 0.5) return slice.slice(0, lastPeriod + 1).trim();
  return slice.trim() + "…";
}

let anthropicClient: Anthropic | null = null;
function getAnthropic(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!anthropicClient) anthropicClient = new Anthropic();
  return anthropicClient;
}

async function fetchClaudeBio(name: string): Promise<string | null> {
  const client = getAnthropic();
  if (!client) return null;

  try {
    const response = await client.messages.create({
      model: "claude-opus-4-7",
      max_tokens: 400,
      output_config: { effort: "low" },
      system:
        "You write concise, factual biographies of architects, designers, critics, and theorists. Output exactly 2-3 sentences covering nationality, era, signature projects, and notable contributions. If you are not confident the person exists or cannot cite specific factual details, respond with exactly UNKNOWN and nothing else. Never fabricate project names, dates, or affiliations.",
      messages: [
        {
          role: "user",
          content: `Write a bio for the architect/designer/theorist named "${name}".`,
        },
      ],
    });

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();

    if (!text || text.toUpperCase().startsWith("UNKNOWN")) return null;
    return text;
  } catch {
    return null;
  }
}

export async function fetchBio(name: string): Promise<Bio | null> {
  const cached = cache.get(name);
  if (cached !== undefined) {
    return cached.source === "none" ? null : (cached as Bio);
  }

  const wiki = await fetchWikipediaSummary(name);
  if (wiki) {
    const bio: Bio = { text: wiki.extract, source: "wikipedia", url: wiki.url };
    cache.set(name, bio);
    return bio;
  }

  const claudeText = await fetchClaudeBio(name);
  if (claudeText) {
    const bio: Bio = { text: claudeText, source: "claude" };
    cache.set(name, bio);
    return bio;
  }

  cache.set(name, { source: "none" });

  // Light cap to avoid unbounded growth.
  if (cache.size > MAX_CACHE) {
    const keys = cache.keys();
    for (let i = 0; i < 100; i++) {
      const next = keys.next();
      if (next.done) break;
      cache.delete(next.value);
    }
  }

  return null;
}
