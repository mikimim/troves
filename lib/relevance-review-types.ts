export type RelevanceReviewItem = {
  key: string;
  name: string;
  slug: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: string | null;
  isbn: string | null;
  summary: string | null;
  relevance: "irrelevant" | "uncertain";
  relevanceReason: string;
  ebayHref: string | null;
  ebayExact: boolean;
};
