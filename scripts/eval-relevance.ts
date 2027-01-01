import { readDiscoverCacheUnfiltered } from "../lib/discover";
import {
  classifyBookRelevance,
  formatRelevanceSignals,
  type BookRelevance,
} from "../lib/book-summary";

type EvalKind = "in-scope" | "off-topic" | "must-hold";

type EvalCase = {
  name: string;
  slug: string;
  expected: BookRelevance[];
  kind: EvalKind;
  note: string;
};

type EvalSet = {
  label: string;
  cases: EvalCase[];
};

// Read-only live check for the owner. Does not write cache files.
// TUNED_CASES are the owner-reported examples. HELD_OUT_CASES were chosen
// from the discover cache after the classifier rules were written.
const TUNED_CASES: EvalCase[] = [
  {
    name: "Sarah Wigglesworth",
    slug: "the-everyday-and-architecture",
    expected: ["relevant"],
    kind: "in-scope",
    note: "in-scope architecture title despite messy author metadata",
  },
  {
    name: "Joseph Rykwert",
    slug: "seduction-of-place-the-city-in-the-twenty-first-century-and-beyond",
    expected: ["relevant"],
    kind: "in-scope",
    note: "city/architecture book; author field conflicts with title",
  },
  {
    name: "Andrea Branzi",
    slug: "adolf-loos-theory-and-works",
    expected: ["relevant"],
    kind: "in-scope",
    note: "architecture monograph found under another architect",
  },
  {
    name: "Hannes Meyer",
    slug: "bauhaus-hannes-meyer",
    expected: ["relevant"],
    kind: "in-scope",
    note: "Bauhaus architecture title",
  },
  {
    name: "Fernando Higueras",
    slug: "space-drawing",
    expected: ["relevant"],
    kind: "in-scope",
    note: "listing headline describes architectural drawings",
  },
  {
    name: "Craig Hodgetts",
    slug: "reading-design-the-visual-language-of-common-objects",
    expected: ["relevant"],
    kind: "in-scope",
    note: "design title",
  },
  {
    name: "Art & Language",
    slug: "a-dictionary-of-color-combinations-1",
    expected: ["relevant"],
    kind: "in-scope",
    note: "color and design reference found under a collective",
  },
  {
    name: "Roger Boltshauser",
    slug: "louis-kahn-kontinuit-t-und-innovation",
    expected: ["relevant"],
    kind: "in-scope",
    note: "Louis Kahn architecture title",
  },
  {
    name: "Paolo Portoghesi",
    slug: "grosset-dunlap-living-architecture-series",
    expected: ["relevant"],
    kind: "in-scope",
    note: "Living Architecture series",
  },
  {
    name: "Quaderns d'Arquitectura i Urbanisme",
    slug: "quaderns-d-arquitectura-i-urbanisme-bercedo-ivan-und-jorge-mestre",
    expected: ["relevant"],
    kind: "in-scope",
    note: "architecture journal",
  },
  {
    name: "Electa",
    slug: "jean-michel-basquiat-king-pleasure",
    expected: ["relevant"],
    kind: "in-scope",
    note: "artist monograph found under a publisher",
  },
  {
    name: "Escher GuneWardena",
    slug: "m-c-escher-the-graphic-work",
    expected: ["relevant"],
    kind: "in-scope",
    note: "artist monograph; catalogue name is a different practice",
  },
  {
    name: "Lannoo",
    slug: "margiela-the-herm-s-years",
    expected: ["relevant"],
    kind: "in-scope",
    note: "fashion design exhibition catalogue; fashion design treated as in scope",
  },
  {
    name: "Yale University Press",
    slug: "krasner-and-pollock-past-continuous",
    expected: ["relevant"],
    kind: "in-scope",
    note: "artist monograph found under a publisher",
  },
  {
    name: "Éditions Hazan",
    slug: "zurbar-n-vres-choisies-1625-1644",
    expected: ["relevant"],
    kind: "in-scope",
    note: "painting monograph",
  },
  {
    name: "Thames & Hudson",
    slug: "art-deco-jewelry",
    expected: ["relevant"],
    kind: "in-scope",
    note: "jewelry design",
  },
  {
    name: "Merge Architects",
    slug: "the-architect-s-mandate",
    expected: ["relevant"],
    kind: "in-scope",
    note: "architecture title",
  },
  {
    name: "Forensic Architecture",
    slug: "the-duke-of-brooklyn-a-novel",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "novel, with a conflicting listing headline",
  },
  {
    name: "Wes Jones",
    slug: "tell-your-neighbor-cookbook-wmfr-1230-high-point",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "cookbook name collision",
  },
  {
    name: "Sarah Whiting",
    slug: "the-women-in-white-a-novel",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "unrelated novel",
  },
  {
    name: "Marshall McLuhan",
    slug: "follow-image-2-to-get-40-off",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "promotional catalogue title",
  },
  {
    name: "Greene & Greene",
    slug: "concise-5-set",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "Robert Greene self-help set",
  },
  {
    name: "Giancarlo De Carlo",
    slug: "suburra-by-bonini-carlo-de-cataldo-giancarlo",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "crime novel",
  },
  {
    name: "Metabolism",
    slug: "the-power-of-your-metabolism",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "health book, name collision",
  },
  {
    name: "Frank Lloyd Wright",
    slug: "frank-lloyd-wright-150-anniversary-gilded-b5-journal",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "blank journal, not a book",
  },
  {
    name: "Turner",
    slug: "buffalo-bills-wall-calendar-other-by-turner-sports",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "sports calendar",
  },
  {
    name: "CoBrA",
    slug: "ac-and-cobra",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "car history, name collision",
  },
  {
    name: "Ant Farm",
    slug: "ant-farms-the-ultimate-formicarium-handbook-detailed-step-by-step-guide-to-setti",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "ant-keeping handbook",
  },
  {
    name: "Dogma",
    slug: "history-of-dogma",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "theology, name collision",
  },
  {
    name: "Marco Casagrande",
    slug: "seaports-in-international-law-by-marco-casagrande",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "law book",
  },
  {
    name: "Martin Heidegger",
    slug: "heidegger-basic-writings",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "general philosophy with no visible design connection",
  },
  {
    name: "Giorgio Agamben",
    slug: "estado-de-excepcion-homo-sacer-ii-1",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "political philosophy with no visible design connection",
  },
  {
    name: "Gilbert Simondon",
    slug: "gilbert-simondon-deux-le-ons-sur-l-animal-et-l-homme-ellipses-french",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "philosophy lectures with no visible design connection",
  },
  {
    name: "Raul Lino",
    slug: "algarve-merian-heft-2-21-jahrgang-lino-raul-luis-forjaz-trigueiros-h",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "travel magazine",
  },
  {
    name: "Georg Simmel",
    slug: "goethe-von-georg-simmel",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "literary study with no visible design connection",
  },
  {
    name: "Jacques Derrida",
    slug: "jacques-derrida-of-grammatology-translated-1st-am-johns-hopkins",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "general philosophy with no visible design connection",
  },
  {
    name: "Cini Boeri",
    slug: "prada-spring-summer-show-invitations-cini-boeri-elizabeth-diller-kazuyo-s",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "show invitations, not a book",
  },
];

const HELD_OUT_CASES: EvalCase[] = [
  {
    name: "Emilio Ambasz",
    slug: "the-architecture-of-luis-barragan",
    expected: ["relevant"],
    kind: "in-scope",
    note: "architecture monograph",
  },
  {
    name: "Bernard Rudofsky",
    slug: "architecture-without-architects",
    expected: ["relevant"],
    kind: "in-scope",
    note: "architecture title",
  },
  {
    name: "Adrian Forty",
    slug: "objects-of-desire-design-and-society-from-wedgwood-to-ibm",
    expected: ["relevant"],
    kind: "in-scope",
    note: "design history",
  },
  {
    name: "Walker Evans",
    slug: "walker-evans-at-work",
    expected: ["relevant"],
    kind: "in-scope",
    note: "photography monograph",
  },
  {
    name: "Archizoom",
    slug: "no-stop-city",
    expected: ["relevant"],
    kind: "in-scope",
    note: "urbanism and architecture",
  },
  {
    name: "Wim Crouwel",
    slug: "wim-crouwel-a-graphic-odyssey-catalogue",
    expected: ["relevant"],
    kind: "in-scope",
    note: "graphic design catalogue",
  },
  {
    name: "Arquine",
    slug: "mexico-city-architecture-guide",
    expected: ["relevant"],
    kind: "in-scope",
    note: "city architecture guide",
  },
  {
    name: "Ernst Gombrich",
    slug: "the-story-of-art",
    expected: ["relevant"],
    kind: "in-scope",
    note: "art history",
  },
  {
    name: "Susan Sontag",
    slug: "on-photography-by-susan-sontag",
    expected: ["relevant"],
    kind: "in-scope",
    note: "photography criticism",
  },
  {
    name: "Owen Jones",
    slug: "decorative-ornament",
    expected: ["relevant"],
    kind: "in-scope",
    note: "decorative arts",
  },
  {
    name: "DOM Publishers",
    slug: "urban-catalyst-the-power-of-temporary-use",
    expected: ["relevant"],
    kind: "in-scope",
    note: "urbanism",
  },
  {
    name: "Jeff Wall",
    slug: "jeff-wall",
    expected: ["relevant"],
    kind: "in-scope",
    note: "artist monograph",
  },
  {
    name: "Bureau Spectacular",
    slug: "audubon-engagement-calendar-a-tribute-to-nature-and-its-spe",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "calendar, not a book",
  },
  {
    name: "Gilles Clément",
    slug: "fundamentals-of-space-medicine",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "medicine textbook, name collision",
  },
  {
    name: "Zero Group",
    slug: "zero-a-approach-to-non-alcoholic-drinks",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "drinks book, name collision",
  },
  {
    name: "Superflex",
    slug: "you-are-a-social-detective-teaching-curriculum-support-guide",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "teaching curriculum, name collision",
  },
  {
    name: "Mondadori Electa",
    slug: "gladiatores-categories-and-fighting-techniques-mondadori-electa",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "ancient combat history under a design publisher",
  },
  {
    name: "Stewart Brand",
    slug: "mysterious-benedict-society-boxed-set",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "children's novel set, name collision",
  },
  {
    name: "Jonathan Hill",
    slug: "tales-of-a-seventh-grade-lizard-boy-a-graphic-novel",
    expected: ["irrelevant"],
    kind: "off-topic",
    note: "unrelated graphic novel",
  },
  {
    name: "William Curtis",
    slug: "faith-learning-to-live-without-fear",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "self-help, name collision",
  },
  {
    name: "Terry Farrell",
    slug: "follow-image-2-to-get-40-off",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "promotional catalogue title",
  },
  {
    name: "Gilles Deleuze",
    slug: "anti-oedipus-capitalism-and-schizophrenia",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "general philosophy with no visible design connection",
  },
  {
    name: "Sigmund Freud",
    slug: "interpretation-of-dreams",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "general psychology with no visible design connection",
  },
  {
    name: "Michel Foucault",
    slug: "foucault-reader",
    expected: ["irrelevant", "uncertain"],
    kind: "must-hold",
    note: "general philosophy with no visible design connection",
  },
  {
    name: "Pallas Athene",
    slug: "budapest-a-critical-guide",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "general city travel guide",
  },
  {
    name: "Peter Walker",
    slug: "in-the-steps-of-jesus-an-illustrated-guide-to-the-places-of-the-holy-land",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "general travel guide",
  },
  {
    name: "Park Associati",
    slug: "yosemite-the-first-national-park-yosemite-journal-of-the-yosem",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "park travel journal, name collision",
  },
  {
    name: "Hermann Czech",
    slug: "a-history-of-the-czechs",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "national history, name collision",
  },
  {
    name: "Rural Office",
    slug: "r-f-d-coountry-mailboxes-and-post-offices-of-rural-america",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "object and hobby history",
  },
  {
    name: "Jane Drew",
    slug: "jane-magazine-drew-barrymoore-june-july",
    expected: ["irrelevant", "uncertain"],
    kind: "off-topic",
    note: "general magazine, name collision",
  },
  {
    name: "Jean Prouvé",
    slug: "passion-for-jean-prouv-from-furniture-to-architecture-the-laurence-and-patrick-s",
    expected: ["relevant"],
    kind: "in-scope",
    note: "furniture and architecture design",
  },
  {
    name: "Meinhard von Gerkan",
    slug: "m-bel-furniture",
    expected: ["relevant"],
    kind: "in-scope",
    note: "furniture design",
  },
  {
    name: "Victor Papanek",
    slug: "victor-papanek-design-for-the-real-world-an",
    expected: ["relevant"],
    kind: "in-scope",
    note: "product and industrial design",
  },
  {
    name: "Kevin Lynch",
    slug: "city-form",
    expected: ["relevant"],
    kind: "in-scope",
    note: "city form and urban design",
  },
  {
    name: "Rowan Moore",
    slug: "panoramas-of-london",
    expected: ["relevant"],
    kind: "in-scope",
    note: "city architecture",
  },
  {
    name: "Pevsner Architectural Guides",
    slug: "gwynedd-by-richard-haslam",
    expected: ["relevant"],
    kind: "in-scope",
    note: "architectural guide; title clearly shows an architecture focus",
  },
];

const SETS: EvalSet[] = [
  { label: "tuned", cases: TUNED_CASES },
  { label: "held-out", cases: HELD_OUT_CASES },
];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isHeld(relevance: BookRelevance): boolean {
  return relevance === "irrelevant" || relevance === "uncertain";
}

async function runSet(
  entries: ReturnType<typeof readDiscoverCacheUnfiltered>,
  set: EvalSet,
) {
  let matched = 0;
  let mismatched = 0;
  let failed = 0;
  let inScope = 0;
  let inScopeHeld = 0;
  let offTopicRelevant = 0;
  let mustHoldRelevant = 0;

  console.log(`\n== ${set.label} (${set.cases.length} cases) ==\n`);

  for (const testCase of set.cases) {
    const entry = entries.find(
      (item) => item.name === testCase.name && item.slug === testCase.slug,
    );
    assert(entry, `missing catalogue entry ${testCase.name} / ${testCase.slug}`);

    const verdict = await classifyBookRelevance(entry);
    const expected = testCase.expected.join(" or ");
    if (testCase.kind === "in-scope") inScope++;

    if (!verdict) {
      failed++;
      if (testCase.kind === "in-scope") inScopeHeld++;
      console.log(`FAIL  ${testCase.name} — ${entry.title}`);
      console.log(`  expected: ${expected}`);
      console.log("  actual:   Grok call failed");
      console.log(`  note:     ${testCase.note}`);
      console.log(`  signals:\n${formatRelevanceSignals(entry)}\n`);
      continue;
    }

    const ok =
      testCase.kind === "must-hold"
        ? isHeld(verdict.relevance)
        : testCase.expected.includes(verdict.relevance);
    if (ok) matched++;
    else mismatched++;
    if (testCase.kind === "in-scope" && isHeld(verdict.relevance)) inScopeHeld++;
    if (testCase.kind === "off-topic" && verdict.relevance === "relevant") {
      offTopicRelevant++;
    }
    if (testCase.kind === "must-hold" && verdict.relevance === "relevant") {
      mustHoldRelevant++;
    }

    console.log(`${ok ? "OK  " : "MISS"}  ${testCase.name} — ${entry.title}`);
    console.log(`  expected: ${expected}`);
    console.log(`  actual:   ${verdict.relevance}`);
    console.log(`  reason:   ${verdict.relevanceReason}`);
    console.log(`  note:     ${testCase.note}\n`);
  }

  const heldRate = inScope === 0 ? 0 : inScopeHeld / inScope;
  console.log(
    `${set.label}: ${matched} matched, ${mismatched} mismatched, ${failed} failed.`,
  );
  console.log(
    `${set.label}: ${inScopeHeld}/${inScope} clearly in-scope books held (${(heldRate * 100).toFixed(1)}%).`,
  );
  console.log(
    `${set.label}: ${offTopicRelevant} clearly off-topic books marked relevant; ${mustHoldRelevant} must-hold books marked relevant.`,
  );

  return {
    matched,
    mismatched,
    failed,
    inScope,
    inScopeHeld,
    heldRate,
    offTopicRelevant,
    mustHoldRelevant,
  };
}

async function main() {
  if (!process.env.XAI_API_KEY?.trim()) {
    console.error(
      "XAI_API_KEY is missing. This read-only eval needs a live Grok key and does not write cache data.",
    );
    process.exit(1);
  }

  const entries = readDiscoverCacheUnfiltered();
  console.log(
    "Evaluating relevance with live Grok. Tuned and held-out results are reported separately. Cache files are not written.",
  );

  const results = [];
  for (const set of SETS) {
    results.push({ label: set.label, ...(await runSet(entries, set)) });
  }

  console.log("\n== summary ==");
  let exitCode = 0;
  for (const result of results) {
    console.log(
      `${result.label}: ${result.matched} matched, ${result.mismatched} mismatched, ${result.failed} failed, in-scope held ${result.inScopeHeld}/${result.inScope}, off-topic relevant ${result.offTopicRelevant}, must-hold relevant ${result.mustHoldRelevant}.`,
    );
    if (
      result.failed > 0 ||
      result.offTopicRelevant > 0 ||
      result.mustHoldRelevant > 0 ||
      result.heldRate > 0.1
    ) {
      exitCode = 1;
    }
  }

  console.log("No cache files were written.");
  if (exitCode !== 0) {
    console.error(
      "Eval failed: a clearly off-topic or must-hold book became relevant, a Grok call failed, or more than 10% of clearly in-scope books were held.",
    );
  }
  process.exit(exitCode);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
