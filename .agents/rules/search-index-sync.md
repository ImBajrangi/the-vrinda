---
description: Keep whole-corpus 256-shard search index and Cloudflare Vectorize semantic index synchronized whenever scripture JSON datasets change.
---

# Re-Index & Vector Sync Hygiene Rule

Whenever scripture JSON datasets (`src/data/padaSnippets.json`, `public/data/granthas/*`, or `rituals`/`places`/`stories`/`biographies`) change materially before a release:

1. Run `npm run build:search` to regenerate the `256` inverted shards and `docs-*.json` chunks in `public/data/search/`.
2. Run `CLOUDFLARE_API_TOKEN=... npm run seo:vectorize` (uses incremental `.vectorize-cache/` so already-embedded docs are skipped automatically) to keep Cloudflare Vectorize (`vrindopnisad-semantic`) 100% synchronized with full-text shards.
