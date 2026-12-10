#!/bin/bash
# One-time setup of the Vahan server (Ubuntu on Oracle Cloud, India region). Run as root.
# Expects the GitHub deploy key at /root/.ssh/ev2w_deploy.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive
timedatectl set-timezone Asia/Kolkata || true

# Small free VMs have 1 GB RAM: add swap so Chromium has room.
if [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 3000000 ] && [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update -y
apt-get install -y git python3 curl ca-certificates cron
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

mkdir -p /opt/ev2w/work /root/.ssh
chmod 600 /root/.ssh/ev2w_deploy
cat > /root/.ssh/config <<'CFG'
Host github.com
  IdentityFile /root/.ssh/ev2w_deploy
  IdentitiesOnly yes
  StrictHostKeyChecking accept-new
CFG
[ -d /opt/ev2w/repo/.git ] || git clone git@github.com:PSJIVRAJ/ev2w-vahan-data.git /opt/ev2w/repo
cd /opt/ev2w/repo
git config user.name "Vahan server"
git config user.email "vahan-server@users.noreply.github.com"
cd scraper
npm install --no-audit --no-fund
npx playwright install --with-deps chromium
chmod +x daily.sh

# Every day at 6:15 AM India time.
echo '15 6 * * * root /opt/ev2w/repo/scraper/daily.sh >> /opt/ev2w/cron.log 2>&1' > /etc/cron.d/ev2w
systemctl enable --now cron || true

# First run now, so the result shows up on GitHub within ~15 minutes.
/opt/ev2w/repo/scraper/daily.sh >> /opt/ev2w/cron.log 2>&1 || true
