#!/usr/bin/env bash
# Debian/Ubuntu headless host (t3-home): install Brave from Brave's official apt repo,
# Xvfb and x11vnc, and run a persistent Xvfb display for Brave. Idempotent.
# Usage: sudo scripts/brave-linux-setup.sh [--display :99]
set -euo pipefail

display=":99"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --display) display="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ $EUID -ne 0 ]]; then
  echo "Run as root (sudo)." >&2
  exit 1
fi
if ! command -v apt-get >/dev/null; then
  echo "This setup supports apt-based systems only." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y curl ca-certificates xvfb x11vnc

install -d -m 0755 /usr/share/keyrings
curl -fsSL https://brave-browser-apt-release.s3.brave.com/brave-browser-archive-keyring.gpg \
  | install -D -m 0644 /dev/stdin /usr/share/keyrings/brave-browser-archive-keyring.gpg
curl -fsSL https://brave-browser-apt-release.s3.brave.com/brave-browser.sources \
  | install -D -m 0644 /dev/stdin /etc/apt/sources.list.d/brave-browser-release.sources
apt-get update
apt-get install -y brave-browser

owner="${SUDO_USER:-root}"
cat > /etc/systemd/system/brave-xvfb.service <<EOF
[Unit]
Description=Xvfb virtual display ${display} for local Brave browser automation
After=network.target

[Service]
User=${owner}
ExecStart=/usr/bin/Xvfb ${display} -screen 0 1440x900x24 -nolisten tcp
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now brave-xvfb.service

echo "Brave: $(brave-browser --version 2>/dev/null || echo 'not on PATH')"
echo "Xvfb display ${display}: $(systemctl is-active brave-xvfb.service)"
