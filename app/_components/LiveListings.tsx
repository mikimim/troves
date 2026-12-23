import Image from "next/image";
import { sizedEbayImage } from "@/lib/ebay";
import { listingItemHref } from "@/lib/ebay-url";
import type { BookDetail } from "@/lib/book-resolve";

export function LiveListings({ book }: { book: BookDetail }) {
  const listings =
    book.listings.length > 0
      ? book.listings
      : [
          {
            itemId: book.itemId ?? book.slug,
            title: book.title,
            price: book.price,
            currency: book.currency,
            image: book.image,
            url: book.url ?? "",
            condition: null,
            seller: null,
          },
        ];

  return (
    <>
      <div className="h-px bg-black mb-10" />
      <div className="flex items-baseline justify-between mb-10">
        <h2 className="text-xs uppercase tracking-[0.3em]">All Listings</h2>
        <span className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
          {listings.length > 0
            ? `${listings.length} ${listings.length === 1 ? "seller" : "sellers"}`
            : "From this week's issue"}
        </span>
      </div>

      {listings.length > 0 ? (
        <ul className="border-t border-black">
          {listings.map((listing) => {
            const href = listingItemHref(listing);
            const price = Number.parseFloat(listing.price);
            const body = (
              <>
                <div className="col-span-2 sm:col-span-1 aspect-square relative bg-[#F2F2F2] overflow-hidden">
                  {listing.image && (
                    <Image
                      src={sizedEbayImage(listing.image, 140) ?? listing.image}
                      alt=""
                      fill
                      sizes="80px"
                      className="object-contain p-1"
                      unoptimized
                    />
                  )}
                </div>
                <div className="col-span-7 sm:col-span-8 min-w-0">
                  <p className="text-sm leading-snug line-clamp-2 mb-2 group-hover:underline">
                    {listing.title}
                  </p>
                  <p className="text-xs uppercase tracking-[0.15em] text-[#777]">
                    {listing.condition ?? "Saved listing"}
                    {listing.seller && ` · ${listing.seller}`}
                  </p>
                </div>
                <div className="col-span-3 text-right">
                  {Number.isFinite(price) && (
                    <div className="text-base font-[family-name:var(--font-mono)] mb-1">
                      {listing.currency} {price.toFixed(2)}
                    </div>
                  )}
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A] group-hover:text-black">
                    {href ? "View listing →" : "Listing link unavailable"}
                  </div>
                </div>
              </>
            );

            return (
              <li key={listing.itemId} className="border-b border-[#E5E5E5]">
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group grid grid-cols-12 gap-6 items-center py-6 hover:bg-[#FAFAFA] px-2 -mx-2"
                  >
                    {body}
                  </a>
                ) : (
                  <div className="group grid grid-cols-12 gap-6 items-center py-6 px-2 -mx-2">
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="border-t border-black py-10">
          <p className="text-xs uppercase tracking-[0.25em] mb-3">
            No saved listing
          </p>
          <p className="text-sm text-[#555] leading-[1.6]">
            This week&apos;s cache does not include seller links for this
            title. Check back after the next weekly update.
          </p>
        </div>
      )}
    </>
  );
}
