import Image from "next/image";
import { sizedEbayImage } from "@/lib/ebay";
import { ebayLinkForEntry } from "@/lib/ebay-url";
import type { BookDetail } from "@/lib/book-resolve";

export function LiveListings({ book }: { book: BookDetail }) {
  const link = ebayLinkForEntry(book);
  const price = Number.parseFloat(book.price);

  return (
    <>
      <div className="h-px bg-black mb-10" />
      <div className="flex items-baseline justify-between mb-10">
        <h2 className="text-xs uppercase tracking-[0.3em]">Cached listing</h2>
        <span className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
          From this week&apos;s issue
        </span>
      </div>

      {link ? (
        <ul className="border-t border-black">
          <li className="border-b border-[#E5E5E5]">
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group grid grid-cols-12 gap-6 items-center py-6 hover:bg-[#FAFAFA] px-2 -mx-2"
            >
              <div className="col-span-2 sm:col-span-1 aspect-square relative bg-[#F2F2F2] overflow-hidden">
                {book.image && (
                  <Image
                    src={sizedEbayImage(book.image, 140) ?? book.image}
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
                  {book.title}
                </p>
                <p className="text-xs uppercase tracking-[0.15em] text-[#777]">
                  {link.exact ? "Saved listing" : "Search similar copies"}
                </p>
              </div>
              <div className="col-span-3 text-right">
                {Number.isFinite(price) && (
                  <div className="text-base font-[family-name:var(--font-mono)] mb-1">
                    {book.currency} {price.toFixed(2)}
                  </div>
                )}
                <div className="text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A] group-hover:text-black">
                  View listing →
                </div>
              </div>
            </a>
          </li>
        </ul>
      ) : (
        <div className="border-t border-black py-10">
          <p className="text-xs uppercase tracking-[0.25em] mb-3">
            No saved listing
          </p>
          <p className="text-sm text-[#555] leading-[1.6]">
            This week&apos;s cache does not include a seller link for this
            title. Check back after the next weekly update.
          </p>
        </div>
      )}
    </>
  );
}
