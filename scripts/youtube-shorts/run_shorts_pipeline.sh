#!/usr/bin/env bash
# Single-command Vaani Shorts Automation Runner (10/10 Locked Stack)
# Usage:
#   ./scripts/youtube-shorts/run_shorts_pipeline.sh              # next 5 Shorts (Mac VideoToolbox, phrase mode)
#   ./scripts/youtube-shorts/run_shorts_pipeline.sh 10 lyric     # next 10 Shorts (frozen pill mode)
#   ./scripts/youtube-shorts/run_shorts_pipeline.sh 2 phrase 1   # next 2 Shorts + direct upload to Vaani
#   ./scripts/youtube-shorts/run_shorts_pipeline.sh refresh      # re-scan public/audio/ -> shorts-catalog.json

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

ARG1="${1:-5}"
CAP_MODE="${2:-phrase}"
DO_UPLOAD="${3:-0}"

if [[ "$ARG1" == "refresh" ]]; then
  echo "=== Refreshing 114-track acoustic catalog ==="
  python3 scripts/youtube-shorts/auto_director.py
  exit 0
fi

HW_FLAG=""
if [[ "$(uname -s)" == "Darwin" ]]; then
  HW_FLAG="--hw"
fi

UPLOAD_FLAG=""
if [[ "$DO_UPLOAD" == "1" ]]; then
  UPLOAD_FLAG="--upload --privacy private"
fi

echo "=== Running Locked Shorts Pipeline: limit=${ARG1} mode=${CAP_MODE} upload=${DO_UPLOAD} ==="
python3 scripts/youtube-shorts/batch_produce_shorts.py \
  --limit "$ARG1" \
  --caption-mode "$CAP_MODE" \
  $HW_FLAG $UPLOAD_FLAG
