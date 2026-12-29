# Deploying Troves

End-to-end: GitHub → Vercel → first live URL in ~15 minutes.

## 1. Push to GitHub

From the project directory:

```bash
gh repo create troves --public --source=. --remote=origin
git add .
git commit -m "Initial commit"
git push -u origin main
```

(Or create a repo via the web UI, then `git remote add origin git@github.com:<you>/troves.git && git push -u origin main`.)

The discover cache (`data/discover-cache.json`, ~700 KB) is committed intentionally — it holds snapshots of ~1,300 books so the site serves instantly instead of hitting eBay on every page view.

## 2. Add GitHub Actions secrets

The twice-daily cache refresh runs in GitHub Actions and needs your eBay keys. In the repo settings on github.com:

**Settings → Secrets and variables → Actions → New repository secret**

Add:
- `EBAY_APP_ID` — your eBay App ID
- `EBAY_CERT_ID` — your eBay Cert ID
- `EBAY_ENV` — `production` (or `sandbox`)
- `XAI_API_KEY` — from console.x.ai; used for Grok architect-bio fallback and cached book summaries after the weekly warmup
- `XAI_MODEL` — optional; defaults to `grok-4.20-non-reasoning`
- `GOOGLE_BOOKS_API_KEY` — optional; improves Google Books lookups used to ground book summaries

The workflow at `.github/workflows/warm-cache.yml` runs at **06:00 UTC** and **18:00 UTC** every day. It commits the refreshed cache back to the repo, which auto-triggers a Vercel redeploy. You can also trigger it manually from the **Actions** tab.

## 3. Connect to Vercel

1. Go to https://vercel.com/new and import the GitHub repo.
2. Framework preset: **Next.js** (auto-detected).
3. Add the environment variables (under **Environment Variables**):

| Variable | Value | Notes |
|---|---|---|
| `EBAY_APP_ID` | your App ID | Same as the GitHub Actions secret |
| `EBAY_CERT_ID` | your Cert ID | Same |
| `EBAY_ENV` | `production` | Same |
| `XAI_API_KEY` | from console.x.ai | Needed for Grok bio fallback and book-detail summaries |
| `XAI_MODEL` | *(optional)* | Defaults to `grok-4.20-non-reasoning` |
| `GOOGLE_BOOKS_API_KEY` | *(optional)* | Helps Google Books lookups that ground book summaries |
| `ADMIN_PASSWORD` | choose a strong password | Gates `/admin` behind HTTP Basic auth |
| `AMAZON_ASSOCIATE_TAG` | *(optional)* | If you've joined Amazon Associates — appends `?tag=` to product links |

4. Click **Deploy**. First build takes 2–4 minutes.

## 4. Verify

- **Homepage** — https://your-project.vercel.app → hero eyebrow should show `Last pull · <date>`
- **Browse** — https://your-project.vercel.app/browse?q=Le%20Corbusier → live eBay results
- **Discover** — https://your-project.vercel.app/discover → shuffled grid from cache
- **Admin** — https://your-project.vercel.app/admin → prompts for password (username can be anything; password is `ADMIN_PASSWORD`)

## 5. Custom domain (optional)

Buy a domain (Namecheap, Cloudflare Registrar, etc.), then in Vercel: **Project → Settings → Domains → Add**. Vercel will tell you which DNS records to add at your registrar.

---

## Operating notes

- **Cache lifecycle**: GitHub Actions rewrites `data/discover-cache.json` twice a day and commits back; Vercel auto-redeploys on commit. The eyebrow on the homepage reflects the last commit's timestamp.
- **Manual refresh**: In the **Actions** tab on GitHub, pick "Warm discover cache" → **Run workflow**. The eBay pass takes ~5 minutes; summary generation then fills any missing book notes and reuses summaries already stored in `data/book-summaries.json`.
- **Listing titles**: Warmup keeps the eBay listing headline when the seller "Book Title" value is only a short fragment such as `Military`. Existing caches that already stored those fragments can be repaired with `npm run warm:discover:repair-titles` (needs eBay keys when the cache has no stored listing headlines). That pass also drops summaries generated from the overwritten titles so `npm run warm:summaries` can regenerate them.
- **Book summaries**: Each `/book/[slug]` page shows a cached 2–3 sentence summary when one is available. Summaries are grounded in Open Library and Google Books records plus Troves catalogue signals, and each cache entry stores the sources used. If a grounded summary cannot be written, the page omits the summary and still uses any current relevance verdict. Run `npm run warm:summaries` locally (needs `XAI_API_KEY` in `.env.local`) to pre-generate notes and fill missing verdicts. The warmup reuses current summaries, classifies books that have no grounded note from catalogue metadata, and makes no eBay calls. Relevance is judged from the book itself; a catalogue-name, author, or publisher mismatch is not treated as proof that an architecture, design, or art book is off-topic. A held first verdict gets one title-only second look. After a relevance-rule change, the next warmup redoes first-pass title/listing verdicts once and leaves existing summaries in place. Held books stay hidden while that redo is pending. Preview the tuned and held-out examples with `npm run eval:relevance` before a full rerun. Set `XAI_MODEL` to override the default `grok-4.20-non-reasoning` model. If the key is missing, sources are too thin, or a generation call fails, the page simply omits the summary.
- **Irrelevant-book review**: Flagged titles are never auto-deleted. Until they are kept, books marked `irrelevant` or `uncertain` stay off the public homepage, discover, browse, search, and book-detail pages, even when they have no summary. Books that have not yet received a current verdict stay public so a deploy does not hide unclassified titles; `npm run warm:summaries` lists any book that is still unclassified after the run. A verdict goes stale when the book's identifying metadata changes. Open `/admin` and use the Relevance review section, or run `npm run review:irrelevant`, to inspect them and open the original eBay listing. **Keep** dismisses a title from the queue and makes it public again; **Block** writes the existing blocklist format (ISBN/title/name) and removes the discover-cache entry.
- **Admin edits**: Changes you make in `/admin` are written to the live JSON on the Vercel filesystem — but the serverless filesystem is **ephemeral**. Admin edits only persist until the next deploy or cache refresh overwrites them. If you want admin edits to stick, pull the repo, edit locally, and push.
- **Rate limit**: eBay free tier is 5,000/day. Twice-daily warmups use ~2,000 (×2 = ~4,000). Live `/browse` traffic shares the remaining headroom. If you hit the ceiling, apply for eBay's "Application Growth Check" (free, ~a week).
- **Monitoring**: Vercel's project dashboard shows runtime logs. Failing eBay requests will surface there.

## Future hardening (not blockers)

- Move the cache from committed JSON to **Vercel Blob** so admin edits persist and refresh doesn't require a deploy
- Move auth to **NextAuth + Clerk** if you'll ever have multiple admins
- Add **Open Graph image** for shareable thumbnails
- Add **Vercel Analytics** (free tier) for usage insight
