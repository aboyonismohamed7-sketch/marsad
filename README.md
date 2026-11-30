# Marsad: market analysis on five fixed strategies

**Install on your phone:** https://aboyonismohamed7-sketch.github.io/marsad/ → tap *Install app* (Android) or Share → *Add to Home Screen* (iPhone).
**Android APK:** https://github.com/aboyonismohamed7-sketch/marsad/releases/latest/download/Marsad.apk


Next.js 16 app (App Router, TypeScript, Tailwind 4) in English, Arabic and Hebrew (RTL),
with GSAP + ScrollTrigger + SplitText animations, Lenis smooth scrolling and a card from React Bits.

## Run it

```bash
npm install
cp .env.example .env.local   # optional: add TWELVEDATA_API_KEY for real data
npm run dev                  # http://localhost:3000 -> redirects to /ar, /en or /he
npm test                     # strategy engine tests
npm run build && npm start   # production
```

Without an API key the app runs on **synthetic demo prices** and shows a banner saying so.

## Where things are

| Path | What |
|---|---|
| `src/lib/engine/indicators.ts` | EMA, SMA, RSI, MACD, Bollinger (pure functions) |
| `src/lib/engine/strategies.ts` | The 5 strategies, their rules, and the 3-of-5 consensus |
| `src/lib/engine/engine.test.ts` | Unit tests |
| `src/lib/market/instruments.ts` | The instrument list: add or remove symbols here |
| `src/lib/market/providers.ts` | Data providers: `DemoProvider`, `TwelveDataProvider` |
| `src/app/api/signals/route.ts` | `GET /api/signals?tf=1h|4h|1day`, cached in memory per timeframe |
| `src/i18n/{en,ar,he}.ts` | All text. `ar` and `he` are type-checked against `en` |
| `src/app/[lang]/page.tsx` | Landing page |
| `src/components/Dashboard.tsx` | Dashboard (filters, timeframe, per-strategy reasons) |
| `src/components/SmoothScroll.tsx`, `LandingMotion.tsx` | Lenis + GSAP |

## The strategies

1. **Trend following**: EMA 50 above EMA 200 and close above EMA 50 → buy; mirror → sell.
2. **Momentum**: MACD 12/26/9 histogram positive and growing → buy; negative and falling → sell.
3. **Mean reversion**: RSI 14 < 30 → buy; > 70 → sell.
4. **Volatility breakout**: after a Bollinger 20/2 squeeze, close above the upper band → buy, below the lower → sell.
5. **Support & resistance**: 20-bar range; breakout or bounce off support → buy; breakdown or rejection at resistance → sell.

**Consensus**: at least 3 of 5 agree and outnumber the other side.

## Data provider notes

Twelve Data charges 1 credit per symbol per request. The free tier (8 requests/min) is too small for 9 instruments × 3 timeframes,
so use a paid plan in production, or cut the instrument list. Results are cached for 5 min (1h), 15 min (4h) and 60 min (1D).
To use a different provider, implement `MarketDataProvider` in `providers.ts`.

## Not built yet

- Accounts and login
- Subscriptions and payments (pick a provider that supports your business's country)
- Real alerts (email / Telegram), signal history, backtests
- Prices are `[PRICE]` placeholders in `src/app/[lang]/page.tsx`

Signals are rule-based analysis, not investment advice. Check the licensing rules for selling trading signals where you operate.

## Installable app (PWA)

- `src/app/manifest.ts` – app name, colours, icons; the installed app opens on `/dashboard`.
- `public/sw.js` – service worker: pages and the last analysis stay available offline.
- `src/components/Pwa.tsx` – registers the worker and shows an **Install app** button
  (native prompt on Android/Chrome, step-by-step sheet on iPhone/iPad; hidden once installed).
- `src/components/TabBar.tsx` – bottom tab bar on phones.
- Icons: `public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`.

Installing needs HTTPS, so test it on a deployed copy (e.g. Vercel), not on `localhost` from your phone.
When you change `sw.js`, bump `VERSION` inside it so phones pick up the new version.

## Single-file version (no server)

`npm run build:single` writes `dist/marsad.html`: the whole app in one file (demo data, computed in the browser).
Open it in any browser or HTML viewer, even offline (fonts need internet). Pages: `#/ar`, `#/ar/dashboard`, `#/en`, `#/he/dashboard`.
Source: `standalone/` (entry, shims for `next/*`, build script). Edit the app in `src/`, then rebuild.

## Publishing (GitHub)

- `npm run build:pwa` rebuilds `www/` (single-file app + manifest + service worker + icons). Commit it.
- `.github/workflows/pages.yml` publishes `www/` to GitHub Pages on every push that changes it.
- `.github/workflows/android.yml` wraps `www/` in the Capacitor project under `mobile/`, builds a debug APK and attaches it
  to the `latest` release as `Marsad.apk`. For the Play Store you will need a signed release build instead.
