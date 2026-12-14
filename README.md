# Arch Books

A shopping site for architecture books, sourced live from the eBay Browse API.

## Setup

1. Install deps (already done by the scaffolder):
   ```bash
   npm install
   ```

2. Get eBay developer credentials:
   - Sign up at https://developer.ebay.com
   - Create a keyset (production or sandbox)
   - Copy the **App ID (Client ID)** and **Cert ID (Client Secret)**

3. Fill in `.env.local`:
   ```
   EBAY_APP_ID=your-app-id
   EBAY_CERT_ID=your-cert-id
   EBAY_ENV=production   # or "sandbox"
   ```

4. Run the dev server:
   ```bash
   npm run dev
   ```
   Then open http://localhost:3000.

## How it works

- `lib/ebay.ts` — OAuth 2.0 client-credentials token fetch (cached in memory until expiry), plus `searchArchitectureBooks(query, limit)` that calls the Browse API with category `261186` (Nonfiction Books) filtered to fixed-price items.
- `app/page.tsx` — server component that runs the search on request and renders a book grid. Search query is read from the `?q=` URL param.
- `app/api/search/route.ts` — JSON API at `/api/search?q=...` for client-side use.

## Next steps to consider

- **Cache results** in Postgres (Supabase/Neon) + a nightly cron, instead of hitting eBay on every request
- **eBay Partner Network affiliate links** — wrap `itemWebUrl` to earn commission
- **Filters** — era, author, condition, price range
- **Better category targeting** — eBay's category tree has subcategories like "Architecture" (`171223`) under Nonfiction
