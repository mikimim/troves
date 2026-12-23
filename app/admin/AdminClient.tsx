"use client";

import Image from "next/image";
import { sizedEbayImage } from "@/lib/ebay";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CATEGORIES, type Category } from "@/lib/architects";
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
  const [filter, setFilter] = useState("");
  const [category, setCategory] = useState<Category | "All">("All");
  const [editingName, setEditingName] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditableFields | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [adminMode, setAdminMode] = useAdminMode();
  const router = useRouter();

  const filtered = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return entries.filter((e) => {
      if (category !== "All" && e.category !== category) return false;
      if (!needle) return true;
      return (
        e.name.toLowerCase().includes(needle) ||
        e.title.toLowerCase().includes(needle) ||
        (e.author?.toLowerCase().includes(needle) ?? false) ||
        (e.publisher?.toLowerCase().includes(needle) ?? false)
      );
    });
  }, [entries, filter, category]);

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
    startTransition(async () => {
      const result = await deleteEntry(name);
      setStatus(
        result.ok
          ? `Blocked "${result.title ?? title}".`
          : "Delete failed.",
      );
      if (result.ok) router.refresh();
    });
  };

  const doKeep = (name: string, title: string) => {
    startTransition(async () => {
      const result = await keepFlaggedBook(name);
      setStatus(
        result.ok
          ? `Kept "${result.title ?? title}". It will stay off the review queue.`
          : "Keep failed — no cached summary for this book.",
      );
      if (result.ok) router.refresh();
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
      setStatus(
        result.ok
          ? `Unblocked "${b.title}". Will be eligible again on the next warmup.`
          : "Unblock failed.",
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
            Edit or delete entries in the discover cache. Changes are persisted
            immediately to <code className="font-[family-name:var(--font-mono)]">data/discover-cache.json</code>.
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
              <option value="All">All · {entries.length}</option>
              {CATEGORIES.map((cat) => {
                const n = entries.filter((e) => e.category === cat).length;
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
            {filtered.length} of {entries.length}
          </p>
        </div>

        {status && (
          <p className="mb-6 text-xs uppercase tracking-[0.25em] text-[#555]">
            {status}
          </p>
        )}

        <details className="mb-10 border border-[#E5E5E5]" open>
          <summary className="cursor-pointer px-4 py-3 text-xs uppercase tracking-[0.25em] text-[#555] hover:bg-[#FAFAFA]">
            Relevance review · {reviewQueue.length}
          </summary>
          {reviewQueue.length === 0 ? (
            <p className="px-4 py-4 text-sm text-[#555] border-t border-[#E5E5E5]">
              No books are waiting for review. After summaries are generated,
              titles flagged as irrelevant or uncertain appear here and stay
              off the public site until you Keep or Block them.
            </p>
          ) : (
            <ul>
              {reviewQueue.map((item) => (
                <li
                  key={item.key}
                  className="px-4 py-5 border-t border-[#E5E5E5]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
                    <div>
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#777]">
                        {item.relevance}
                        {item.isbn ? ` · isbn ${item.isbn}` : ""}
                      </p>
                    </div>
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
                  <p className="text-sm text-[#555] mb-2">{item.summary}</p>
                  <p className="text-xs text-[#777]">{item.relevanceReason}</p>
                </li>
              ))}
            </ul>
          )}
        </details>

        {blocklist.length > 0 && (
          <details className="mb-10 border border-[#E5E5E5]" open>
            <summary className="cursor-pointer px-4 py-3 text-xs uppercase tracking-[0.25em] text-[#555] hover:bg-[#FAFAFA]">
              Blocked listings · {blocklist.length}
            </summary>
            <ul>
              {blocklist.map((b) => (
                <li
                  key={`${b.name}:${b.itemId ?? b.isbn ?? b.titleKey}`}
                  className="grid grid-cols-12 gap-4 items-center px-4 py-3 border-t border-[#E5E5E5]"
                >
                  <div className="col-span-3">
                    <p className="text-sm font-medium">{b.name}</p>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#777] font-[family-name:var(--font-mono)]">
                      {[
                        b.itemId && `itemId ${b.itemId}`,
                        b.isbn && `isbn ${b.isbn}`,
                        !b.itemId && !b.isbn && "title match (legacy)",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="col-span-7">
                    <p className="text-sm line-clamp-1">{b.title}</p>
                    <p className="text-[10px] text-[#777] font-[family-name:var(--font-mono)]">
                      blocked {new Date(b.blockedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="col-span-2 flex gap-3 justify-end items-center">
                    {(() => {
                      const link = ebayLinkForEntry({
                        url: b.url,
                        itemId: b.itemId,
                        title: b.title,
                        author: null,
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
                      onClick={() => doUnblock(b)}
                      disabled={isPending}
                      className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline disabled:opacity-50"
                    >
                      Unblock
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}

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
