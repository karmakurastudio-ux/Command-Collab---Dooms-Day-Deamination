# SkySnake: Global Command — Zero-Fixed-Cost Cloudflare & Hybrid Launch Blueprint

This project keeps **60fps Three.js flight, sculpted mountain relief, Natural Earth landmass textures, and combat** inside the player's browser so you never pay per-tile 3D map fees.

## 1. Split Architecture Overview

- **Static Client Bundle (`dist/`) → Cloudflare Pages / Workers Static Assets**
  - Host the compiled React + Vite + Three.js frontend globally on Cloudflare Pages (Build command: `npm run build`, Output directory: `dist`).
  - Long-cache immutable hashed assets (`/assets/*`) with `Cache-Control: public, max-age=31536000, immutable` and `index.html` with `Cache-Control: no-cache` so updates ship immediately.
  - Because continent textures and Natural Earth relief are bundled/generated locally, flying laps around the globe generates zero external tile API bills.
- **Realtime War Room + Optional AI Radio Backend (`server.ts`)**
  - Run `npm run start` (`node server.ts`) behind your custom API subdomain (e.g., `api.yourdomain.com`) for `/ws` WebSocket War Rooms, WebRTC peer signaling, `/api/rooms`, and `/api/commander-radio` (`GEMINI_API_KEY` server-only).
  - Or run everything together on a single container host as configured in `package.json`.
- **Cloud Profiles & Auth (Firebase Authentication + Cloud Firestore)**
  - Google Sign-In is optional (guests play immediately via `localStorage` and merge milestones upward upon signing in).
  - Add your Cloudflare Pages domain and custom domain under **Firebase Console → Authentication → Settings → Authorized domains** so `signInWithPopup` works smoothly in production.
  - Keep `firestore.rules` deployed via Firebase CLI or the workspace tools; owner-only reads/writes keep daily free-tier Spark reads minimal.
- **Peer-to-Peer Voice & Camera (WebRTC)**
  - Headset mic and optional camera default to **Off** and connect peer-to-peer between players in the same War Room using `getUserMedia` + WebSocket signaling (`rtc:signal`), avoiding dedicated paid media servers for small squadrooms.
- **Cost & Quota Guardrails**
  - **AI Commander Radio** defaults to **Off** (`aiRadioEnabled = false`) and is debounced on `/api/commander-radio`, falling back gracefully to built-in static coalition callouts.
  - Cosmetics (jet liveries, contrails, badges) are strictly non-pay-to-win and unlock via campaign milestones.
