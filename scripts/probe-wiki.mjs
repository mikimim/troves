import { readFileSync } from "node:fs";

const src = readFileSync("./lib/architects.ts", "utf8");
const names = [...src.matchAll(/^\s*"(.+)",\s*$/gm)].map((m) => m[1]);
console.log(`Probing Wikipedia for ${names.length} architects (with fallbacks)…\n`);

const UA = "arch-books-probe/0.2 (mimi@spacial.io)";

async function trySummary(title) {
  const r = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
    { headers: { "User-Agent": UA }, redirect: "follow" },
  );
  if (!r.ok) return null;
  const j = await r.json();
  if (j.type === "disambiguation") return { disambig: true };
  if (j.extract && j.extract.length > 30) return { extract: j.extract, resolvedTitle: j.title };
  return null;
}

async function searchFallback(query) {
  // Use the MediaWiki search to find best article, then fetch its summary.
  const q = encodeURIComponent(`${query} architect`);
  const r = await fetch(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q}&srlimit=1&format=json&origin=*`,
    { headers: { "User-Agent": UA } },
  );
  if (!r.ok) return null;
  const j = await r.json();
  const top = j?.query?.search?.[0];
  if (!top) return null;
  return trySummary(top.title);
}

async function check(name) {
  // Strip slash-suffixes like "Amale Andraos / WORKac" → try "Amale Andraos" first.
  const cleaned = name.split(/\s*\/\s*/)[0].split(/\s*\(/)[0].trim();

  // 1. As-is
  let hit = await trySummary(cleaned.replace(/ /g, "_"));
  if (hit?.extract) return { name, source: "exact", ...hit };

  // 2. Disambiguator
  if (!hit?.disambig && cleaned.split(" ").length <= 4) {
    hit = await trySummary(`${cleaned.replace(/ /g, "_")}_(architect)`);
    if (hit?.extract) return { name, source: "disambiguator", ...hit };
  }

  // 3. Search fallback
  hit = await searchFallback(cleaned);
  if (hit?.extract) return { name, source: "search", ...hit };

  return { name, missing: true };
}

const results = { exact: [], disambiguator: [], search: [], missing: [] };
const batchSize = 20;
for (let i = 0; i < names.length; i += batchSize) {
  const batch = await Promise.all(names.slice(i, i + batchSize).map(check));
  for (const r of batch) {
    if (r.missing) results.missing.push(r.name);
    else if (r.source === "exact") results.exact.push(r.name);
    else if (r.source === "disambiguator") results.disambiguator.push(r.name);
    else if (r.source === "search") results.search.push(r);
  }
  process.stdout.write(".");
}
console.log("\n");

const total = names.length;
const hits = results.exact.length + results.disambiguator.length + results.search.length;
console.log(`✅ Total covered: ${hits}/${total} (${((hits/total)*100).toFixed(0)}%)`);
console.log(`     exact:          ${results.exact.length}`);
console.log(`     _(architect):   ${results.disambiguator.length}`);
console.log(`     search:         ${results.search.length}`);
console.log(`❌ Missing:         ${results.missing.length}\n`);

console.log("--- 15 sample 'search' hits (less confident; verify quality) ---");
results.search.slice(0, 15).forEach((r) =>
  console.log(`  ${r.name}  →  ${r.resolvedTitle}`)
);

console.log("\n--- 30 still-missing names (candidates for LLM fallback) ---");
results.missing.slice(0, 30).forEach((n) => console.log(`  ${n}`));
