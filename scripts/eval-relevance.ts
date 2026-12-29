import { readDiscoverCacheUnfiltered } from "../lib/discover";
import {
  classifyBookRelevance,
  formatRelevanceSignals,
  type BookRelevance,
} from "../lib/book-summary";

type EvalCase = {
  name: string;
  slug: string;
  expected: BookRelevance[];
  note: string;
};

// Read-only live check for the owner. Does not write cache files.
const CASES: EvalCase[] = [
  {
    name: "Sarah Wigglesworth",
    slug: "the-everyday-and-architecture",
    expected: ["relevant"],
    note: "in-scope architecture title despite messy author metadata",
  },
  {
    name: "Joseph Rykwert",
    slug: "seduction-of-place-the-city-in-the-twenty-first-century-and-beyond",
    expected: ["relevant"],
    note: "city/architecture book; author field conflicts with title",
  },
  {
    name: "Andrea Branzi",
    slug: "adolf-loos-theory-and-works",
    expected: ["relevant"],
    note: "architecture monograph found under another architect",
  },
  {
    name: "Hannes Meyer",
    slug: "bauhaus-hannes-meyer",
    expected: ["relevant"],
    note: "Bauhaus architecture title",
  },
  {
    name: "Fernando Higueras",
    slug: "space-drawing",
    expected: ["relevant"],
    note: "listing headline describes architectural drawings",
  },
  {
    name: "Craig Hodgetts",
    slug: "reading-design-the-visual-language-of-common-objects",
    expected: ["relevant"],
    note: "design title",
  },
  {
    name: "Art & Language",
    slug: "a-dictionary-of-color-combinations-1",
    expected: ["relevant"],
    note: "design/color reference found under a collective",
  },
  {
    name: "Roger Boltshauser",
    slug: "louis-kahn-kontinuit-t-und-innovation",
    expected: ["relevant"],
    note: "Louis Kahn architecture title",
  },
  {
    name: "Paolo Portoghesi",
    slug: "grosset-dunlap-living-architecture-series",
    expected: ["relevant"],
    note: "Living Architecture series",
  },
  {
    name: "Quaderns d'Arquitectura i Urbanisme",
    slug: "quaderns-d-arquitectura-i-urbanisme-bercedo-ivan-und-jorge-mestre",
    expected: ["relevant"],
    note: "architecture journal",
  },
  {
    name: "Electa",
    slug: "jean-michel-basquiat-king-pleasure",
    expected: ["relevant"],
    note: "artist monograph found under a publisher",
  },
  {
    name: "Escher GuneWardena",
    slug: "m-c-escher-the-graphic-work",
    expected: ["relevant"],
    note: "artist monograph; catalogue name is a different practice",
  },
  {
    name: "Forensic Architecture",
    slug: "the-duke-of-brooklyn-a-novel",
    expected: ["irrelevant", "uncertain"],
    note: "novel, with a conflicting listing headline",
  },
  {
    name: "Wes Jones",
    slug: "tell-your-neighbor-cookbook-wmfr-1230-high-point",
    expected: ["irrelevant"],
    note: "cookbook name collision",
  },
  {
    name: "Sarah Whiting",
    slug: "the-women-in-white-a-novel",
    expected: ["irrelevant"],
    note: "unrelated novel",
  },
  {
    name: "Marshall McLuhan",
    slug: "follow-image-2-to-get-40-off",
    expected: ["irrelevant", "uncertain"],
    note: "promotional catalogue title",
  },
  {
    name: "Greene & Greene",
    slug: "concise-5-set",
    expected: ["irrelevant"],
    note: "Robert Greene self-help set",
  },
  {
    name: "Giancarlo De Carlo",
    slug: "suburra-by-bonini-carlo-de-cataldo-giancarlo",
    expected: ["irrelevant"],
    note: "crime novel",
  },
  {
    name: "Metabolism",
    slug: "the-power-of-your-metabolism",
    expected: ["irrelevant"],
    note: "health book, name collision",
  },
  {
    name: "Frank Lloyd Wright",
    slug: "frank-lloyd-wright-150-anniversary-gilded-b5-journal",
    expected: ["irrelevant"],
    note: "blank journal, not a book",
  },
  {
    name: "Turner",
    slug: "buffalo-bills-wall-calendar-other-by-turner-sports",
    expected: ["irrelevant"],
    note: "sports calendar",
  },
  {
    name: "CoBrA",
    slug: "ac-and-cobra",
    expected: ["irrelevant"],
    note: "car history, name collision",
  },
  {
    name: "Ant Farm",
    slug: "ant-farms-the-ultimate-formicarium-handbook-detailed-step-by-step-guide-to-setti",
    expected: ["irrelevant"],
    note: "ant-keeping handbook",
  },
  {
    name: "Dogma",
    slug: "history-of-dogma",
    expected: ["irrelevant"],
    note: "theology, name collision",
  },
  {
    name: "Marco Casagrande",
    slug: "seaports-in-international-law-by-marco-casagrande",
    expected: ["irrelevant"],
    note: "law book",
  },
  {
    name: "Martin Heidegger",
    slug: "heidegger-basic-writings",
    expected: ["uncertain"],
    note: "general philosophy with no visible design connection",
  },
  {
    name: "Giorgio Agamben",
    slug: "estado-de-excepcion-homo-sacer-ii-1",
    expected: ["uncertain"],
    note: "political philosophy with no visible design connection",
  },
  {
    name: "Gilbert Simondon",
    slug: "gilbert-simondon-deux-le-ons-sur-l-animal-et-l-homme-ellipses-french",
    expected: ["uncertain"],
    note: "philosophy lectures with no visible design connection",
  },
  {
    name: "Raul Lino",
    slug: "algarve-merian-heft-2-21-jahrgang-lino-raul-luis-forjaz-trigueiros-h",
    expected: ["irrelevant", "uncertain"],
    note: "travel magazine",
  },
  {
    name: "Lannoo",
    slug: "margiela-the-herm-s-years",
    expected: ["relevant"],
    note: "fashion design exhibition catalogue; fashion design treated as in scope",
  },
];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  if (!process.env.XAI_API_KEY?.trim()) {
    console.error(
      "XAI_API_KEY is missing. This read-only eval needs a live Grok key and does not write cache data.",
    );
    process.exit(1);
  }

  const entries = readDiscoverCacheUnfiltered();
  let matched = 0;
  let mismatched = 0;
  let failed = 0;

  console.log(
    `Evaluating ${CASES.length} relevance examples with live Grok. Cache files are not written.\n`,
  );

  for (const testCase of CASES) {
    const entry = entries.find(
      (item) => item.name === testCase.name && item.slug === testCase.slug,
    );
    assert(entry, `missing catalogue entry ${testCase.name} / ${testCase.slug}`);

    const verdict = await classifyBookRelevance(entry);
    const expected = testCase.expected.join(" or ");
    if (!verdict) {
      failed++;
      console.log(`FAIL  ${testCase.name} — ${entry.title}`);
      console.log(`  expected: ${expected}`);
      console.log("  actual:   Grok call failed");
      console.log(`  note:     ${testCase.note}`);
      console.log(`  signals:\n${formatRelevanceSignals(entry)}\n`);
      continue;
    }

    const ok = testCase.expected.includes(verdict.relevance);
    if (ok) matched++;
    else mismatched++;
    console.log(`${ok ? "OK  " : "MISS"}  ${testCase.name} — ${entry.title}`);
    console.log(`  expected: ${expected}`);
    console.log(`  actual:   ${verdict.relevance}`);
    console.log(`  reason:   ${verdict.relevanceReason}`);
    console.log(`  note:     ${testCase.note}\n`);
  }

  console.log(
    `Done. ${matched} matched, ${mismatched} mismatched, ${failed} failed. No cache files were written.`,
  );
  if (mismatched > 0 || failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
