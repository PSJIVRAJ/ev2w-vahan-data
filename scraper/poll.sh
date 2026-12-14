#!/bin/bash
# Every 10 minutes. Runs the job once per hour (India time), or straight away when scraper/RUN_REQUEST
# changes on GitHub. Hourly runs keep the free Oracle server above its idle threshold and the data fresh.
set -uo pipefail
cd /opt/ev2w/repo || exit 1
# Skip this tick if the job is still running.
exec 8>/opt/ev2w/lock; flock -n 8 || exit 0; flock -u 8
git fetch -q origin main || exit 0
hour=$(TZ=Asia/Kolkata date +%F-%H)
want=$(git show origin/main:scraper/RUN_REQUEST 2>/dev/null || true)
done_req=$(cat /opt/ev2w/last_request 2>/dev/null || true)
done_hour=$(cat /opt/ev2w/last_hourly 2>/dev/null || true)
reason=""
if [ -n "$want" ] && [ "$want" != "$done_req" ]; then echo "$want" > /opt/ev2w/last_request; reason="request $want"; fi
if [ -z "$reason" ] && [ "$done_hour" != "$hour" ]; then reason="hourly $hour"; fi
[ -n "$reason" ] || exit 0
echo "$hour" > /opt/ev2w/last_hourly
echo "$(date) running: $reason"
bash /opt/ev2w/repo/scraper/daily.sh >> /opt/ev2w/cron.log 2>&1
