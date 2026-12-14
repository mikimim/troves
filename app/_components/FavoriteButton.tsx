"use client";

import { useEffect, useState } from "react";
import {
  isFavorited,
  onBookshelfChange,
  toggleFavorite,
  type FavoriteBook,
} from "@/lib/bookshelf";

type Props = {
  book: Omit<FavoriteBook, "addedAt">;
  variant?: "icon" | "text";
};

export function FavoriteButton({ book, variant = "icon" }: Props) {
  const [hydrated, setHydrated] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setHydrated(true);
    setSaved(isFavorited(book.slug));
    return onBookshelfChange(() => setSaved(isFavorited(book.slug)));
  }, [book.slug]);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(book);
  };

  if (variant === "text") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={saved ? "Remove from bookshelf" : "Add to bookshelf"}
        className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
      >
        <Bookmark filled={hydrated && saved} />
        {hydrated && saved ? "Saved to Bookshelf" : "Save to Bookshelf"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={saved ? "Remove from bookshelf" : "Add to bookshelf"}
      className="w-7 h-7 flex items-center justify-center bg-white/90 hover:bg-white backdrop-blur text-[#555] hover:text-black"
    >
      <Bookmark filled={hydrated && saved} />
    </button>
  );
}

function Bookmark({ filled }: { filled: boolean }) {
  return (
    <svg
      width="14"
      height="16"
      viewBox="0 0 14 16"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.25"
      aria-hidden
    >
      <path d="M1 1 h12 v14 l-6 -4 l-6 4 z" />
    </svg>
  );
}
