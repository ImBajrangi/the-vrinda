# the-vrinda (वृन्दोपनिषद् २.०)

> A modern, responsive, contemplative spiritual sanctuary and rasik padavali reader built for all mobile and desktop devices.

## Features
- **Nitya Smaran & Sacred Japa**: Real-time counter, Ashtayama cycle sync, daily darshan timings.
- **Padavali Reader**: Complete Braj Bhasha canonical library with customizable typography, ambiance themes (*Ivory, Sage Mint, Chandan Gold, Twilight Night*), and inline Braj glossary.
- **Dhyana Focus Sanctuary**: 4-4-4 Pranayama breathing pacer and neural/spiritual impact metrics.
- **Rasik Feed**: Daily darshan updates, bilingual Hindi/IAST translation, bookmarking, and IDB persistence.
- **Devotional Milestones**: Achievement badges and continuous niyama streak tracking.
- **High Performance Architecture**: Sub-0.1ms synchronous L1 cache, IndexedDB persistence, and GPU-bypassed `.low-spec` mode for smooth 60fps across budget smartphones.

## Quick Start

```bash
# Install dependencies
npm install

# Run local development server
npm run dev

# Run production build
npm run build

# Run automated E2E & adversarial stress test gates
npm run test
```

## Google Analytics 4

Create one GA4 web data stream for `https://bhav.vrindopnishad.in` and use its `G-...` Measurement ID for both `bhav.vrindopnishad.in` and `path.vrindopnishad.in`. The app uses the same GA4 stream on both subdomains.

Set `VITE_GA_MEASUREMENT_ID` in `.env.local` for local builds and in each production build environment (Vercel and/or Cloudflare Pages, depending on the deployment). Rebuild and redeploy after setting it. Without this value, no Google tag loads and no consent banner is shown.

The app asks for analytics consent before loading Google’s tag. After consent, it sends manual page views only, with route details reduced to broad sections; it omits query strings, search text, account identifiers, and devotional action events. Advertising consent and Google Signals remain disabled. The user can change their choice from the footer’s **Privacy settings** control.

Because page views are sent manually for this single-page app, turn off **Page views on browser history change** and the other optional **Enhanced Measurement** events in the web stream before adding the ID. This prevents duplicate, unfiltered page views and keeps collection to the sanitized page views sent by the app. The app disables the automatic `config` page view and sends its own sanitized page view after consent.
