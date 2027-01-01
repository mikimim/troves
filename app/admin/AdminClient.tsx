"use client";

import Image from "next/image";
import { sizedEbayImage } from "@/lib/ebay";
import { useEffect, useMemo, useState, useTransition } from "react";
import { CATEGORIES, type Category } from "@/lib/architects";
import {
  blockedListingFromBook,
  blockedRecordsMatch,
  filterBlockedBooks,
  isBlockedBook,
} from "@/lib/blocked";
import type { BlockedListing, DiscoverEntry } from "@/lib/discover-types";
import type { RelevanceReviewItem } from "@/lib/relevance-review-types";
import { ebayLinkForEntry } from "@/lib/ebay-url";
import { deleteEntry, keepFlaggedBook, unblockListing, updateEntry } from "./actions";
import { useAdminMode } from "@/app/_components/useAdminMode";

type EditableFields = {
  category: Category;
  title: string;
  author: string;
  publisher: string;
  year: string;
  isbn: string;
  image: string;
  price: string;
  currency: string;
};

export function AdminClient({
  entries,
  blocklist,
  reviewQueue,
}: {
  entries: DiscoverEntry[];
  blocklist: BlockedListing[];
  reviewQueue: RelevanceReviewItem[];
}) {
  const [books, setBooks] = useState(entries);
  const [blocked, setBlocked] = useState(blocklist);
  const [filter, setFilter] = useState("");
  const [blockedFilter, setBlockedFilter] = useState("");
  const [category, setCategory] = useState<Category | "All">("All");
  const [editingName, setEditingName] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditableFields | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [queue, setQueue] = useState(reviewQueue);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();
  const [adminMode, setAdminMode] = useAdminMode();

  useEffect(() => {
    setBooks(entries);
  }, [entries]);

  useEffect(() => {
    setBlocked(blocklist);
  }, [blocklist]);

  useEffect(() => {
    setQueue(reviewQueue);
    setSelectedKeys((current) =>
      current.filter((key) => reviewQueue.some((item) => item.key === key)),
    );
  }, [reviewQueue]);

  const filtered = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return books.filter((e) => {
      if (category !== "All" && e.category !== category) return false;
      if (!needle) return true;
      return (
        e.name.toLowerCase().includes(needle) ||
        e.title.toLowerCase().includes(needle) ||
        (e.author?.toLowerCase().includes(needle) ?? false) ||
        (e.publisher?.toLowerCase().includes(needle) ?? false)
      );
    });
  }, [books, filter, category]);

  const filteredBlocked = useMemo(() => {
    const newestFirst = [...blocked].sort((a, b) =>
      b.blockedAt.localeCompare(a.blockedAt),
    );
    const needle = blockedFilter.trim().toLowerCase();
    if (!needle) return newestFirst;
    return newestFirst.filter((b) => blockedSearchText(b).includes(needle));
  }, [blocked, blockedFilter]);

  const startEdit = (e: DiscoverEntry) => {
    setEditingName(e.name);
    setDraft({
      category: e.category as Category,
      title: e.title,
      author: e.author ?? "",
      publisher: e.publisher ?? "",
      year: e.year ?? "",
      isbn: e.isbn ?? "",
      image: e.image ?? "",
      price: e.price,
      currency: e.currency,
    });
    setStatus(null);
  };

  const closeEdit = () => {
    setEditingName(null);
    setDraft(null);
  };

  const submit = () => {
    if (!editingName || !draft) return;
    startTransition(async () => {
      const result = await updateEntry(editingName, {
        category: draft.category,
        title: draft.title,
        author: draft.author.trim() || null,
        publisher: draft.publisher.trim() || null,
        year: draft.year.trim() || null,
        isbn: draft.isbn.trim() || null,
        image: draft.image.trim() || null,
        price: draft.price,
        currency: draft.currency,
      });
      if (result.ok) {
        setStatus(`Saved. Refresh to see updated row.`);
        closeEdit();
      } else {
        setStatus("Save failed — entry not found.");
      }
    });
  };

  const doDelete = (name: string, title: string) => {
    if (!confirm(`Block "${title}"?`)) return;
    const entry = books.find((e) => e.name.toLowerCase() === name.toLowerCase());
    startTransition(async () => {
      const result = await deleteEntry(name);
      if (!result.ok) {
        setStatus("Delete failed.");
        return;
      }
      const blockedBook = entry
        ? blockedListingFromBook({
            itemId: entry.itemId ?? null,
            isbn: entry.isbn ?? null,
            title: entry.title,
            slug: entry.slug,
            name: entry.name,
            url: entry.url ?? null,
          })
        : null;
      setBooks((current) =>
        blockedBook
          ? filterBlockedBooks(current, [blockedBook])
          : current.filter((e) => e.name.toLowerCase() !== name.toLowerCase()),
      );
      setQueue((current) =>
        current.filter((item) => {
          if (item.name.toLowerCase() === name.toLowerCase()) return false;
          return blockedBook ? !isBlockedBook(item, [blockedBook]) : true;
        }),
      );
      setSelectedKeys((current) =>
        current.filter((key) => {
          const item = queue.find((entryItem) => entryItem.key === key);
          if (!item) return false;
          if (item.name.toLowerCase() === name.toLowerCase()) return false;
          return blockedBook ? !isBlockedBook(item, [blockedBook]) : true;
        }),
      );
      if (blockedBook) {
        setBlocked((current) => [blockedBook, ...current]);
      }
      setStatus(`Blocked "${result.title ?? title}".`);
    });
  };

  const doKeep = (name: string, title: string) => {
    startTransition(async () => {
      const result = await keepFlaggedBook(name);
      if (!result.ok) {
        setStatus("Keep failed — no current relevance verdict for this book.");
        return;
      }
      setQueue((current) =>
        current.filter((item) => item.name.toLowerCase() !== name.toLowerCase()),
      );
      setSelectedKeys((current) =>
        current.filter((key) => {
          const item = queue.find((entry) => entry.key === key);
          return item ? item.name.toLowerCase() !== name.toLowerCase() : false;
        }),
      );
      setStatus(
        `Kept "${result.title ?? title}". It will stay off the review queue.`,
      );
    });
  };

  const selectedCount = selectedKeys.length;
  const allSelected = queue.length > 0 && selectedCount === queue.length;

  const toggleSelected = (key: string) => {
    setSelectedKeys((current) =>
      current.includes(key)
        ? current.filter((value) => value !== key)
        : [...current, key],
    );
  };

  const applyBulkResult = (
    action: "keep" | "block",
    result: {
      succeeded: Array<{ key: string; name: string; title: string }>;
      failed: Array<{ key: string; reason: string }>;
      queue: RelevanceReviewItem[];
    },
  ) => {
    const succeededKeys = new Set(result.succeeded.map((item) => item.key));
    setQueue(result.queue);
    setSelectedKeys((current) =>
      current.filter((key) => !succeededKeys.has(key)),
    );
    if (action === "block") {
      const additions = result.succeeded
        .map((item) => books.find((entry) => entry.name === item.name))
        .filter((entry): entry is DiscoverEntry => Boolean(entry))
        .map((entry) =>
          blockedListingFromBook({
            itemId: entry.itemId ?? null,
            isbn: entry.isbn ?? null,
            title: entry.title,
            slug: entry.slug,
            name: entry.name,
            url: entry.url ?? null,
          }),
        );
      setBooks((current) => filterBlockedBooks(current, additions));
      setBlocked((current) => [...additions, ...current]);
    }
    const verb = action === "keep" ? "Kept" : "Blocked";
    const titles =
      result.succeeded.length > 0 && result.succeeded.length <= 3
        ? `: ${result.succeeded
            .map((item) => item.title.replace(/\.+$/, ""))
            .join("; ")}`
        : "";
    const failedText =
      result.failed.length > 0
        ? ` ${result.failed.length} failed: ${result.failed
            .map((item) => `${item.key} (${item.reason})`)
            .join("; ")}.`
        : "";
    setStatus(
      `${verb} ${result.succeeded.length} book${
        result.succeeded.length === 1 ? "" : "s"
      }${titles}.${failedText}`,
    );
  };

  const runBulkReview = (action: "keep" | "block") => {
    if (selectedKeys.length === 0) return;
    if (
      action === "block" &&
      !confirm(
        `Block ${selectedKeys.length} selected book${
          selectedKeys.length === 1 ? "" : "s"
        }? This is hard to undo.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const response = await fetch("/admin/relevance-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, keys: selectedKeys }),
      });
      if (!response.ok) {
        setStatus(
          action === "keep"
            ? "Keep selected failed."
            : "Block selected failed.",
        );
        return;
      }
      const result = (await response.json()) as {
        succeeded: Array<{ key: string; name: string; title: string }>;
        failed: Array<{ key: string; reason: string }>;
        queue: RelevanceReviewItem[];
      };
      applyBulkResult(action, result);
    });
  };

  const doUnblock = (b: BlockedListing) => {
    startTransition(async () => {
      const result = await unblockListing({
        itemId: b.itemId,
        isbn: b.isbn,
        titleKey: b.titleKey,
        name: b.name,
      });
      if (!result.ok) {
        setStatus("Unblock failed.");
        return;
      }
      setBlocked((current) =>
        current.filter((entry) => !blockedRecordsMatch(b, entry)),
      );
      setStatus(
        `Unblocked "${b.title}". It can appear again on the next warmup.`,
      );
    });
  };

  return (
    <div className="min-h-screen bg-white text-[#111]">
      <main className="mx-auto max-w-7xl px-10 py-16">
        <div className="mb-12">
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
            Local admin · unprotected
          </p>
          <h1 className="text-5xl font-normal leading-[1.05] tracking-tight mb-6">
            Admin
          </h1>
          <p className="text-sm text-[#555] max-w-2xl mb-6">
            Edit or delete entries in the discover cache, and review or unblock
            books on the blocklist. Changes are persisted immediately to{" "}
            <code className="font-[family-name:var(--font-mono)]">data/discover-cache.json</code>.
            Not auth-gated — don&apos;t expose this route in production.
          </p>

          <label className="inline-flex items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={adminMode}
              onChange={(e) => setAdminMode(e.target.checked)}
              className="w-4 h-4 accent-black cursor-pointer"
            />
            <span className="text-xs uppercase tracking-[0.25em] text-[#555]">
              Inline admin mode
            </span>
            <span className="text-xs text-[#9A9A9A]">
              {adminMode
                ? "ON — × Block button shows on every book card across the site."
                : "OFF — enable to delete books from homepage, discover, and book detail pages."}
            </span>
          </label>
        </div>

        {status && (
          <p className="mb-6 text-xs uppercase tracking-[0.25em] text-[#555]">
            {status}
          </p>
        )}

        <details className="group mb-16">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-black">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-3">
                  Curation
                </p>
                <h2
                  id="blocked-books-heading"
                  className="text-3xl font-normal tracking-tight"
                >
                  Blocked Books · {blocked.length}
                </h2>
              </div>
              <p className="text-xs uppercase tracking-[0.25em] text-[#555]">
                <span className="group-open:hidden">Show +</span>
                <span className="hidden group-open:inline">Hide −</span>
              </p>
            </div>
          </summary>

          <div className="pt-6">
            <div className="flex flex-wrap items-end justify-between gap-6 mb-6">
              <div className="flex-1 min-w-[16rem]">
                <label
                  htmlFor="blocked-books-search"
                  className="block text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-2"
                >
                  Search blocked books
                </label>
                <input
                  id="blocked-books-search"
                  type="search"
                  value={blockedFilter}
                  onChange={(e) => setBlockedFilter(e.target.value)}
                  placeholder="Title, ISBN, name, or item ID…"
                  className="w-full bg-transparent border-b border-black px-0 py-2 text-sm placeholder:text-[#9A9A9A] outline-none focus:border-b-2"
                />
              </div>
              <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
                {filteredBlocked.length} of {blocked.length}
              </p>
            </div>

            {blocked.length === 0 ? (
              <p className="text-sm text-[#555] py-6">
                No books are blocked. Blocking a catalogue entry adds it here.
              </p>
            ) : filteredBlocked.length === 0 ? (
              <p className="text-sm text-[#555] py-6">
                No blocked books match “{blockedFilter.trim()}”.
              </p>
            ) : (
              <ul className="border-t border-black">
                {filteredBlocked.map((b) => {
                  const isbns = blockedIsbnList(b);
                  const itemId = displayItemId(b.itemId);
                  const link = ebayLinkForEntry({
                    url: b.url,
                    itemId: b.itemId,
                    title: b.title,
                    author: null,
                  });
                  return (
                    <li
                      key={blockedKey(b)}
                      className="grid grid-cols-12 gap-4 items-start py-4 border-b border-[#E5E5E5]"
                    >
                      <div className="col-span-12 md:col-span-5">
                        <p className="text-sm leading-snug">{b.title}</p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#777] mt-1">
                          {b.name}
                        </p>
                      </div>
                      <div className="col-span-12 md:col-span-5 text-xs text-[#555] font-[family-name:var(--font-mono)] space-y-1">
                        {isbns.length > 0 ? <p>ISBN {isbns.join(" · ")}</p> : null}
                        {itemId ? <p>Item {itemId}</p> : null}
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A] font-[family-name:var(--font-sans)]">
                          Blocked {formatBlockedDate(b.blockedAt)}
                        </p>
                      </div>
                      <div className="col-span-12 md:col-span-2 flex gap-3 justify-start md:justify-end items-center">
                        {link ? (
                          <a
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline"
                          >
                            {link.exact ? "View ↗" : "Search ↗"}
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => doUnblock(b)}
                          disabled={isPending}
                          className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline disabled:opacity-50"
                        >
                          Unblock
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </details>

        <div className="mb-6">
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-3">
            Catalogue
          </p>
          <h2 className="text-3xl font-normal tracking-tight">Current books</h2>
        </div>

        <div className="flex flex-wrap gap-6 items-end mb-8 pb-6 border-b border-black">
          <div className="flex-1 min-w-[16rem]">
            <label className="block text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-2">
              Search
            </label>
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Name, title, author, publisher…"
              className="w-full bg-transparent border-b border-black px-0 py-2 text-sm placeholder:text-[#9A9A9A] outline-none focus:border-b-2"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-2">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Category | "All")}
              className="bg-transparent border-b border-black px-0 py-2 text-sm outline-none cursor-pointer"
            >
              <option value="All">All · {books.length}</option>
              {CATEGORIES.map((cat) => {
                const n = books.filter((e) => e.category === cat).length;
                if (n === 0) return null;
                return (
                  <option key={cat} value={cat}>
                    {cat} · {n}
                  </option>
                );
              })}
            </select>
          </div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
            {filtered.length} of {books.length}
          </p>
        </div>

        <details className="mb-10 border border-[#E5E5E5]" open>
          <summary className="cursor-pointer px-4 py-3 text-xs uppercase tracking-[0.25em] text-[#555] hover:bg-[#FAFAFA]">
            Relevance review · {queue.length}
          </summary>
          {status ? (
            <p className="px-4 py-3 text-xs uppercase tracking-[0.25em] text-[#555] border-t border-[#E5E5E5]">
              {status}
            </p>
          ) : null}
          {queue.length === 0 ? (
            <p className="px-4 py-4 text-sm text-[#555] border-t border-[#E5E5E5]">
              No books are waiting for review. After relevance is classified,
              titles flagged as irrelevant or uncertain appear here and stay
              off the public site until you Keep or Block them.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 border-t border-[#E5E5E5]">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setSelectedKeys(queue.map((item) => item.key))}
                    disabled={isPending || allSelected}
                    className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline disabled:opacity-50"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedKeys([])}
                    disabled={isPending || selectedCount === 0}
                    className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline disabled:opacity-50"
                  >
                    Clear
                  </button>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#555]">
                    {selectedCount} selected
                  </p>
                </div>
                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => runBulkReview("keep")}
                    disabled={isPending || selectedCount === 0}
                    className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline disabled:opacity-50"
                  >
                    Keep selected
                  </button>
                  <button
                    type="button"
                    onClick={() => runBulkReview("block")}
                    disabled={isPending || selectedCount === 0}
                    className="text-xs uppercase tracking-[0.2em] text-[#B00] hover:underline disabled:opacity-50"
                  >
                    Block selected
                  </button>
                </div>
              </div>
              <ul>
                {queue.map((item) => (
                  <li
                    key={item.key}
                    className="px-4 py-5 border-t border-[#E5E5E5]"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedKeys.includes(item.key)}
                          onChange={() => toggleSelected(item.key)}
                          className="mt-1 w-4 h-4 accent-black cursor-pointer"
                          aria-label={`Select ${item.title}`}
                        />
                        <span>
                          <span className="block text-sm font-medium">
                            {item.name}
                          </span>
                          <span className="block text-[10px] uppercase tracking-[0.2em] text-[#777]">
                            {item.relevance}
                            {item.isbn ? ` · isbn ${item.isbn}` : ""}
                          </span>
                        </span>
                      </label>
                      <div className="flex gap-4">
                        {item.ebayHref ? (
                          <a
                            href={item.ebayHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline"
                          >
                            View on eBay ↗
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => doKeep(item.name, item.title)}
                          disabled={isPending}
                          className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline disabled:opacity-50"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={() => doDelete(item.name, item.title)}
                          disabled={isPending}
                          className="text-xs uppercase tracking-[0.2em] text-[#B00] hover:underline disabled:opacity-50"
                        >
                          Block
                        </button>
                      </div>
                    </div>
                    <p className="text-sm mb-2">{item.title}</p>
                    {item.summary ? (
                      <p className="text-sm text-[#555] mb-2">{item.summary}</p>
                    ) : null}
                    <p className="text-xs text-[#777]">{item.relevanceReason}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </details>


        <ul className="border-t border-black">
          {filtered.map((e) => (
            <li key={e.name} className="border-b border-[#E5E5E5]">
              <div className="grid grid-cols-12 gap-4 items-center py-4">
                <div className="col-span-1">
                  <div className="w-12 h-16 relative bg-[#F2F2F2]">
                    {e.image && (
                      <Image
                        src={sizedEbayImage(e.image, 140) ?? e.image}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-contain p-0.5"
                        unoptimized
                      />
                    )}
                  </div>
                </div>
                <div className="col-span-3">
                  <p className="text-sm font-medium">{e.name}</p>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[#777]">
                    {e.category}
                  </p>
                </div>
                <div className="col-span-5">
                  <p className="text-sm line-clamp-1">{e.title}</p>
                  <p className="text-xs text-[#555] line-clamp-1">
                    {[e.author, e.publisher, e.year].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="col-span-1 text-xs text-[#555] font-[family-name:var(--font-mono)]">
                  {e.isbn || "—"}
                </div>
                <div className="col-span-2 flex gap-3 justify-end items-center">
                  {(() => {
                    const link = ebayLinkForEntry({
                      url: e.url,
                      itemId: e.itemId,
                      title: e.title,
                      author: e.author,
                      listings: e.listings,
                    });
                    return link ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline"
                      >
                        {link.exact ? "View ↗" : "Search ↗"}
                      </a>
                    ) : null;
                  })()}
                  <button
                    type="button"
                    onClick={() => startEdit(e)}
                    className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => doDelete(e.name, e.title)}
                    disabled={isPending}
                    className="text-xs uppercase tracking-[0.2em] text-[#B00] hover:underline disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </main>

      {editingName && draft && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-start justify-center overflow-y-auto"
          onClick={closeEdit}
        >
          <div
            className="bg-white my-16 w-full max-w-2xl mx-4 p-10"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="flex items-baseline justify-between mb-8 pb-4 border-b border-black">
              <h2 className="text-3xl font-normal leading-tight">
                Edit {editingName}
              </h2>
              <button
                type="button"
                onClick={closeEdit}
                className="text-xs uppercase tracking-[0.25em] text-[#555] hover:text-black hover:underline"
              >
                Close ×
              </button>
            </div>

            <div className="space-y-6">
              <Field label="Category">
                <select
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value as Category })
                  }
                  className="w-full bg-transparent border-b border-black py-2 text-sm outline-none"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Title">
                <TextInput
                  value={draft.title}
                  onChange={(v) => setDraft({ ...draft, title: v })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-6">
                <Field label="Author">
                  <TextInput
                    value={draft.author}
                    onChange={(v) => setDraft({ ...draft, author: v })}
                  />
                </Field>
                <Field label="Publisher">
                  <TextInput
                    value={draft.publisher}
                    onChange={(v) => setDraft({ ...draft, publisher: v })}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-3 gap-6">
                <Field label="Year">
                  <TextInput
                    value={draft.year}
                    onChange={(v) => setDraft({ ...draft, year: v })}
                  />
                </Field>
                <Field label="Price">
                  <TextInput
                    value={draft.price}
                    onChange={(v) => setDraft({ ...draft, price: v })}
                  />
                </Field>
                <Field label="Currency">
                  <TextInput
                    value={draft.currency}
                    onChange={(v) => setDraft({ ...draft, currency: v })}
                  />
                </Field>
              </div>
              <Field label="ISBN (9-digit core)">
                <TextInput
                  value={draft.isbn}
                  onChange={(v) => setDraft({ ...draft, isbn: v })}
                />
              </Field>
              <Field label="Image URL">
                <TextInput
                  value={draft.image}
                  onChange={(v) => setDraft({ ...draft, image: v })}
                />
                <p className="text-[10px] text-[#777] mt-1">
                  Host must be in <code>next.config.ts</code> <code>images.remotePatterns</code> (ebayimg allowed).
                </p>
              </Field>
            </div>

            <div className="mt-10 pt-6 border-t border-[#E5E5E5] flex justify-end gap-6">
              <button
                type="button"
                onClick={closeEdit}
                className="text-xs uppercase tracking-[0.25em] text-[#555] hover:text-black hover:underline"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={isPending}
                className="text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2 disabled:opacity-50"
              >
                {isPending ? "Saving…" : "Save changes →"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-2">
        {label}
      </label>
      {children}
    </div>
  );
}

function TextInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-transparent border-b border-black py-2 text-sm outline-none focus:border-b-2"
    />
  );
}

function blockedKey(block: BlockedListing): string {
  return [
    block.name,
    block.itemId ?? "",
    block.isbn ?? "",
    block.titleKey,
    block.blockedAt,
  ].join(":");
}

function blockedIsbnList(block: BlockedListing): string[] {
  const values = [block.isbn, ...(block.isbns ?? [])]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));
  return [...new Set(values)];
}

function displayItemId(itemId: string | null): string | null {
  if (!itemId) return null;
  const parts = itemId.split("|");
  return parts.length >= 2 ? parts[1] : itemId;
}

function blockedSearchText(block: BlockedListing): string {
  return [
    block.title,
    block.name,
    block.itemId,
    displayItemId(block.itemId),
    block.titleKey,
    ...blockedIsbnList(block),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function formatBlockedDate(value: string): string {
  const isoDay = value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return isoDay;
  return value;
}
