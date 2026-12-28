#!/usr/bin/env bash
# Vaani 24/7 YouTube Live RTMP Streamer — Zero-Reencode Setup for Oracle Cloud Always Free (Ubuntu 24.04)
# Usage on YOUR MAC:
#   ./scripts/oracle-live/deploy-vaani-live.sh <PUBLIC_IP> [PATH_TO_SSH_KEY]
# Never hardcode or commit your YouTube Stream Key — the script prompts for it securely on the VM.

set -euo pipefail

PUBLIC_IP="${1:-}"
SSH_KEY="${2:-$HOME/.ssh/oci-vaani.key}"
REMOTE_USER="${REMOTE_USER:-ubuntu}"
LOCAL_MP4_DIR="$(cd "$(dirname "$0")/../.." && pwd)/scratch/production-videos"
REMOTE_DIR="/opt/vaani-live"

if [[ -z "$PUBLIC_IP" ]]; then
  echo "Usage: $0 <PUBLIC_IP> [PATH_TO_SSH_KEY]"
  exit 1
fi
if [[ ! -f "$SSH_KEY" ]]; then
  echo "ERROR: SSH key not found at: $SSH_KEY"
  exit 1
fi
chmod 600 "$SSH_KEY"

echo "=== 1/4 Preparing $REMOTE_DIR and installing ffmpeg on $REMOTE_USER@$PUBLIC_IP ==="
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$REMOTE_USER@$PUBLIC_IP" bash -s <<'EOF'
set -euo pipefail
sudo mkdir -p /opt/vaani-live/videos
sudo chown -R "$USER:$USER" /opt/vaani-live
if ! command -v ffmpeg >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg rsync
fi
ffmpeg -version | head -n 1
EOF

echo "=== 2/4 Uploading MP4s via resumable rsync (56-114, 1080p h264+aac) ==="
rsync -avz --progress --partial \
  -e "ssh -i $SSH_KEY" \
  --include='*.mp4' --exclude='*' \
  "$LOCAL_MP4_DIR/" "$REMOTE_USER@$PUBLIC_IP:$REMOTE_DIR/videos/"

echo "=== 3/4 Building concat playlist & installing systemd 24/7 service ==="
ssh -i "$SSH_KEY" "$REMOTE_USER@$PUBLIC_IP" bash -s <<'EOF'
set -euo pipefail
cd /opt/vaani-live

# Build concat demuxer playlist (all MP4s share identical 1920x1080 24fps h264 + 48kHz stereo aac!)
ls -1 /opt/vaani-live/videos/*.mp4 | sort -V | awk '{printf "file '\''%s'\''\n", $0}' > /opt/vaani-live/playlist.txt
echo "Playlist tracks: $(wc -l < /opt/vaani-live/playlist.txt)"

# Create runner script (reads YOUTUBE_STREAM_KEY strictly from chmod-600 .env)
cat <<'RUNNER' > /opt/vaani-live/stream.sh
#!/usr/bin/env bash
set -euo pipefail
source /opt/vaani-live/.env
if [[ -z "${YOUTUBE_STREAM_KEY:-}" ]]; then
  echo "YOUTUBE_STREAM_KEY is empty in /opt/vaani-live/.env" >&2
  exit 1
fi
exec ffmpeg -nostdin -hide_banner -loglevel warning \
  -re -stream_loop -1 -f concat -safe 0 -i /opt/vaani-live/playlist.txt \
  -c copy \
  -flvflags no_duration_filesize \
  -f flv "rtmp://a.rtmp.youtube.com/live2/${YOUTUBE_STREAM_KEY}"
RUNNER
chmod +x /opt/vaani-live/stream.sh

# Create placeholder .env if absent (user populates interactively)
if [[ ! -f /opt/vaani-live/.env ]]; then
  printf 'YOUTUBE_STREAM_KEY=\n' > /opt/vaani-live/.env
  chmod 600 /opt/vaani-live/.env
fi

# Systemd auto-restart daemon (starts on boot, restarts 5s after any network blip)
sudo tee /etc/systemd/system/vaani-live.service >/dev/null <<UNIT
[Unit]
Description=Vaani 24/7 Devotional YouTube Live Stream (ffmpeg -c copy)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${USER}
WorkingDirectory=/opt/vaani-live
ExecStart=/opt/vaani-live/stream.sh
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable vaani-live.service
EOF

echo ""
echo "=== 4/4 FINAL STEP (Private Stream Key — never pasted in chat/git!) ==="
echo "Run this on your Mac to save your Vaani YouTube Stream Key securely and start 24/7 streaming:"
echo ""
echo "  ssh -t -i \"$SSH_KEY\" $REMOTE_USER@$PUBLIC_IP 'read -rsp \"Paste Vaani YouTube Stream Key: \" K && echo && printf \"YOUTUBE_STREAM_KEY=%s\\n\" \"\$K\" > /opt/vaani-live/.env && chmod 600 /opt/vaani-live/.env && sudo systemctl restart vaani-live.service && sleep 3 && sudo systemctl status vaani-live.service --no-pager'"
echo ""
echo "Logs: ssh -i \"$SSH_KEY\" $REMOTE_USER@$PUBLIC_IP 'journalctl -u vaani-live -f'"
echo "Stop: ssh -i \"$SSH_KEY\" $REMOTE_USER@$PUBLIC_IP 'sudo systemctl stop vaani-live'"
