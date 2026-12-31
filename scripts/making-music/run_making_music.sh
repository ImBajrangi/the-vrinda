#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

MODE="${1:-help}"
case "$MODE" in
  registry)
    python3 scripts/making-music/build_master_registry.py --emit-sheets
    python3 docs/flow-music-sheets/pronunciation_linter.py docs/flow-music-sheets/making-music/*.md
    ;;
  assets)
    python3 scripts/making-music/ingest_cloud_assets.py
    ;;
  posters)
    LIMIT="${2:-8}"
    node scripts/making-music/render_hero_poster.mjs --limit "$LIMIT"
    ;;
  *)
    echo "Usage: $0 {registry|assets|posters [limit]}"
    echo "Note: ALL audio tracks (including symphonies, mashups, lofi & 108-beat loops) are produced in Google Flow Music."
    exit 1
    ;;
esac
