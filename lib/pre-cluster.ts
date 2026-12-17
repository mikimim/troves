import type { Listing, ItemDetails } from "./ebay";
import { fetchItemDetails } from "./ebay";
import { hashImages, hamming } from "./phash";

// Perceptual-hash distance below which two listings are treated as the same
// cover. Same value the downstream groupListings uses — stay consistent.
const PHASH_MATCH_THRESHOLD = 10;

// Cluster listings whose cover images visually match (same cover → same book
// from different sellers). Listings with no image each go in their own cluster
// so they don't get bucketed together by accident.
function clusterByPhash(
  listings: readonly Listing[],
  phashes: Map<string, bigint>,
): Listing[][] {
  const clusters: Listing[][] = [];
  for (const listing of listings) {
    const h = listing.image ? phashes.get(listing.image) ?? null : null;
    if (h === null) {
      clusters.push([listing]);
      continue;
    }
    const existing = clusters.find((cluster) => {
      const head = cluster[0];
      const headH = head.image ? phashes.get(head.image) ?? null : null;
      return headH !== null && hamming(h, headH) <= PHASH_MATCH_THRESHOLD;
    });
    if (existing) existing.push(listing);
    else clusters.push([listing]);
  }
  return clusters;
}

// Fetch item details intelligently: cluster listings by cover first, fetch
// details only for one representative per cluster, then expand the result so
// every listing in the cluster is served the representative's details.
// Collapses ~50 Item API calls per browse request down to ~10.
//
// Returns the usual (phashes, details) pair so callers can drop this in as a
// replacement for the two parallel fetches.
export async function hashAndFetchDetailsClustered(
  listings: readonly Listing[],
): Promise<{
  phashes: Map<string, bigint>;
  details: Map<string, ItemDetails>;
  clusters: Listing[][];
}> {
  const phashes = await hashImages(listings.map((l) => l.image));
  const clusters = clusterByPhash(listings, phashes);

  // One representative per cluster — prefer the first with an image.
  const representatives = clusters.map(
    (cluster) => cluster.find((l) => l.image) ?? cluster[0],
  );
  const repDetails = await fetchItemDetails(
    representatives.map((r) => r.itemId),
  );

  // Fan the rep's details out to every listing in its cluster.
  const details = new Map<string, ItemDetails>();
  for (let i = 0; i < clusters.length; i++) {
    const rep = representatives[i];
    const d = repDetails.get(rep.itemId);
    if (!d) continue;
    for (const listing of clusters[i]) {
      details.set(listing.itemId, d);
    }
  }

  return { phashes, details, clusters };
}
