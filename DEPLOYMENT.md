# DEPLOYMENT.md — Publish OPERATION BATTLESTORM X Free on Google

Your game builds to a static `dist/` folder with **zero external 3D asset dependencies**, so you can host it **100% FREE forever** on Vercel, Netlify, Cloudflare Pages, or GitHub Pages and get it indexed on Google Search.

---

## Option 1: Free Deploy on Vercel (Fastest — 2 Minutes)
1. Push the `operation-thunder/` folder to a GitHub repository.
2. Go to [vercel.com](https://vercel.com), click **Add New → Project**, and import your repo.
3. Settings:
   - **Root Directory**: `operation-thunder` (if inside your Portfolio repo)
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Click **Deploy**. You'll get a live HTTPS link (e.g. `https://operation-battlestorm-x.vercel.app`).

---

## Option 2: Free Deploy on Netlify (Drag & Drop!)
1. Run `npm run build` inside `operation-thunder/`.
2. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
3. Drag the `operation-thunder/dist` folder onto the page — live in 10 seconds!

---

## Option 3: Free Deploy on GitHub Pages
1. In your GitHub repo, go to **Settings → Pages → Build and deployment**.
2. Set Source to **GitHub Actions** (or push `dist/` to `gh-pages`).
3. `vite.config.ts` already uses `base: './'`, so all scripts, CSS, favicon, and manifest resolve correctly on GitHub Pages subpaths!

---

## Optional: Online Multiplayer Relay (Free)
Static hosts (Vercel/Netlify/GitHub Pages) serve the game & all single-player/mission/BR modes 100% free.
To enable **online multiplayer with friends anywhere in the world**:
1. Deploy `server/mp-server.mjs` to a free Node WebSocket host (e.g., Render, Railway, or Fly.io) running:
   ```bash
   node server/mp-server.mjs
   ```
2. Set the environment variable on Vercel/Netlify before building:
   ```env
   VITE_MP_WS_URL=wss://YOUR-RELAY-HOST.onrender.com/ws
   ```
3. Rebuild & redeploy — rooms & invite links (`?room=ABCD`) now work worldwide!

---

## Step 2: Get It Listed Free on Google Search
1. Replace `https://YOUR-SITE-DOMAIN-HERE/` inside `public/sitemap.xml` with your real live URL and redeploy.
2. Open [Google Search Console](https://search.google.com/search-console).
3. Click **Add Property → URL Prefix**, paste your live HTTPS URL, and verify ownership (HTML tag or file).
4. Open **Sitemaps**, submit `sitemap.xml`, then use **URL Inspection → Request Indexing** on your home URL.

Google typically indexes your game within a few days!
