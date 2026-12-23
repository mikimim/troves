// Recover a full ISBN-10 from the 9-digit core we store for grouping.
// Returns null for malformed input.
export function isbn10FromCore(core: string): string | null {
  if (!/^\d{9}$/.test(core)) return null;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(core[i], 10) * (10 - i);
  const check = (11 - (sum % 11)) % 11;
  return core + (check === 10 ? "X" : String(check));
}

export function isbn13FromCore(core: string, prefix: "978" | "979" = "978"): string | null {
  if (!/^\d{9}$/.test(core)) return null;
  const body = `${prefix}${core}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += parseInt(body[i], 10) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${body}${check}`;
}

const AFFILIATE_TAG = process.env.AMAZON_ASSOCIATE_TAG;

export function amazonUrl(opts: {
  isbn?: string | null;
  title: string;
  author?: string | null;
}): string {
  const base = opts.isbn ? isbn10FromCore(opts.isbn) : null;
  const url = new URL(
    base
      ? `https://www.amazon.com/dp/${base}/`
      : "https://www.amazon.com/s",
  );
  if (!base) {
    const q = [opts.title, opts.author].filter(Boolean).join(" ");
    url.searchParams.set("k", q);
    url.searchParams.set("i", "stripbooks");
  }
  if (AFFILIATE_TAG) url.searchParams.set("tag", AFFILIATE_TAG);
  return url.toString();
}
