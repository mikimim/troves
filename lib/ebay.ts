const EBAY_ENV = process.env.EBAY_ENV === "sandbox" ? "sandbox" : "production";

const OAUTH_URL =
  EBAY_ENV === "sandbox"
    ? "https://api.sandbox.ebay.com/identity/v1/oauth2/token"
    : "https://api.ebay.com/identity/v1/oauth2/token";

const BROWSE_URL =
  EBAY_ENV === "sandbox"
    ? "https://api.sandbox.ebay.com/buy/browse/v1/item_summary/search"
    : "https://api.ebay.com/buy/browse/v1/item_summary/search";

const ITEM_URL =
  EBAY_ENV === "sandbox"
    ? "https://api.sandbox.ebay.com/buy/browse/v1/item"
    : "https://api.ebay.com/buy/browse/v1/item";

const SCOPE = "https://api.ebay.com/oauth/api_scope";

let cachedToken: { value: string; expiresAt: number } | null = null;
let browseApiCalls = 0;

export function getEbayBrowseCallCount(): number {
  return browseApiCalls;
}

function countBrowseCall() {
  browseApiCalls += 1;
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }

  const appId = process.env.EBAY_APP_ID;
  const certId = process.env.EBAY_CERT_ID;
  if (!appId || !certId) {
    throw new Error("Missing EBAY_APP_ID or EBAY_CERT_ID env vars");
  }

  const basic = Buffer.from(`${appId}:${certId}`).toString("base64");
  const res = await fetch(OAUTH_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: `grant_type=client_credentials&scope=${encodeURIComponent(SCOPE)}`,
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`eBay OAuth failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cachedToken.value;
}

export type Listing = {
  itemId: string;
  title: string;
  price: string;
  currency: string;
  image: string | null;
  url: string;
  condition: string | null;
  seller: string | null;
};

type BrowseItem = {
  itemId: string;
  title: string;
  price?: { value: string; currency: string };
  image?: { imageUrl: string };
  thumbnailImages?: { imageUrl: string }[];
  itemWebUrl: string;
  condition?: string;
  seller?: { username?: string };
};

export async function searchArchitectureBooks(
  query: string,
  limit = 24,
  gtin?: string | null,
): Promise<Listing[]> {
  const token = await getAccessToken();

  const params = new URLSearchParams({
    limit: String(limit),
    category_ids: "261186",
    filter: "buyingOptions:{FIXED_PRICE}",
  });
  if (query.trim()) params.set("q", query);
  if (gtin?.trim()) params.set("gtin", gtin.trim());
  if (!params.has("q") && !params.has("gtin")) {
    throw new Error("eBay search requires a query or GTIN");
  }

  countBrowseCall();
  const res = await fetch(`${BROWSE_URL}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
    },
    next: { revalidate: 21600 },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`eBay Browse failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as { itemSummaries?: BrowseItem[] };
  return (data.itemSummaries ?? []).map((item) => ({
    itemId: item.itemId,
    title: item.title,
    price: item.price?.value ?? "",
    currency: item.price?.currency ?? "USD",
    image: item.image?.imageUrl ?? item.thumbnailImages?.[0]?.imageUrl ?? null,
    url: item.itemWebUrl,
    condition: item.condition ?? null,
    seller: item.seller?.username ?? null,
  }));
}

// ISBN-10 and ISBN-13 for the same book share a 9-digit core
// (ISBN-13 = "978" or "979" + ISBN-10[0..9] with a different check digit).
// Reducing to the core lets us match across both formats without checksums.
// eBay serves image URLs like .../s-l1600.jpg or .../s-l140.jpg where the
// number is the max dimension. Swap it to request a specific size directly
// from eBay's CDN instead of paying Vercel to re-optimize.
export function sizedEbayImage(
  url: string | null | undefined,
  size: number,
): string | null {
  if (!url) return null;
  return url.replace(/\/s-l\d+\./, `/s-l${size}.`);
}

export function canonicalIsbn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\dXx]/g, "").toUpperCase();
  if (!digits || digits === "NA") return null;
  if (digits.length === 10) return digits.slice(0, 9);
  if (digits.length === 13 && (digits.startsWith("978") || digits.startsWith("979"))) {
    return digits.slice(3, 12);
  }
  return null;
}

export type ItemDetails = {
  isbn: string | null;
  title: string | null;
  author: string | null;
  publisher: string | null;
  year: string | null;
  format: string | null;
};

type ItemAspect = { name: string; value: string };
type ItemDetail = { localizedAspects?: ItemAspect[]; ean?: string[] };

const detailsCache = new Map<string, ItemDetails>();
const MAX_DETAILS_CACHE = 5000;

const EMPTY_DETAILS: ItemDetails = {
  isbn: null,
  title: null,
  author: null,
  publisher: null,
  year: null,
  format: null,
};

// Reject junk values sellers often type into required fields.
function clean(v: string | undefined | null): string | null {
  if (!v) return null;
  const trimmed = v.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === "na" || lower === "n/a" || lower === "none" || lower === "-") {
    return null;
  }
  return trimmed;
}

function cleanYear(v: string | undefined | null): string | null {
  const c = clean(v);
  if (!c) return null;
  const m = c.match(/\b(1[89]\d{2}|20\d{2})\b/);
  return m ? m[1] : null;
}

async function fetchItemDetail(
  itemId: string,
  token: string,
): Promise<ItemDetails> {
  const cached = detailsCache.get(itemId);
  if (cached !== undefined) return cached;
  try {
    countBrowseCall();
    const res = await fetch(`${ITEM_URL}/${encodeURIComponent(itemId)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
      },
      next: { revalidate: 86400 },
    });
    if (!res.ok) {
      detailsCache.set(itemId, EMPTY_DETAILS);
      return EMPTY_DETAILS;
    }
    const d = (await res.json()) as ItemDetail;
    const aspects = d.localizedAspects ?? [];
    const lookup = (name: string) =>
      aspects.find((a) => a.name.toLowerCase() === name.toLowerCase())?.value;
    const rawIsbn =
      lookup("ISBN") ||
      lookup("ISBN-13") ||
      lookup("ISBN-10") ||
      d.ean?.[0] ||
      lookup("EAN") ||
      null;
    const details: ItemDetails = {
      isbn: canonicalIsbn(rawIsbn),
      title: clean(lookup("Book Title")),
      author: clean(lookup("Author")),
      publisher: clean(lookup("Publisher")),
      year: cleanYear(lookup("Publication Year") ?? lookup("Year Published")),
      format: clean(lookup("Format")),
    };
    detailsCache.set(itemId, details);
    return details;
  } catch {
    detailsCache.set(itemId, EMPTY_DETAILS);
    return EMPTY_DETAILS;
  }
}

export async function fetchItemDetails(
  itemIds: readonly string[],
): Promise<Map<string, ItemDetails>> {
  const token = await getAccessToken();
  const unique = Array.from(new Set(itemIds));

  const results = await Promise.all(
    unique.map(async (id) => [id, await fetchItemDetail(id, token)] as const),
  );

  if (detailsCache.size > MAX_DETAILS_CACHE) {
    const excess = detailsCache.size - MAX_DETAILS_CACHE;
    const keys = detailsCache.keys();
    for (let i = 0; i < excess; i++) {
      const next = keys.next();
      if (next.done) break;
      detailsCache.delete(next.value);
    }
  }

  const out = new Map<string, ItemDetails>();
  for (const [id, d] of results) out.set(id, d);
  return out;
}
