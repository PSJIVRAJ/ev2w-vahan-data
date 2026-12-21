#!/bin/bash
# Every 10 minutes. Runs the job every half hour (India time), or straight away when scraper/RUN_REQUEST
# changes on GitHub. Runs every 30 minutes keep the free Oracle server safely above its idle threshold
# and the data fresh.
set -uo pipefail
cd /opt/ev2w/repo || exit 1
# Skip this tick if the job is still running.
exec 8>/opt/ev2w/lock; flock -n 8 || exit 0; flock -u 8
git fetch -q origin main || exit 0
slot=$(TZ=Asia/Kolkata date +%F-%H-%M | awk -F- '{m=$5; half=(m>=30)?"30":"00"; print $1"-"$2"-"$3"-"$4"-"half}')
want=$(git show origin/main:scraper/RUN_REQUEST 2>/dev/null || true)
done_req=$(cat /opt/ev2w/last_request 2>/dev/null || true)
done_slot=$(cat /opt/ev2w/last_hourly 2>/dev/null || true)
reason=""
if [ -n "$want" ] && [ "$want" != "$done_req" ]; then echo "$want" > /opt/ev2w/last_request; reason="request $want"; fi
if [ -z "$reason" ] && [ "$done_slot" != "$slot" ]; then reason="half-hour $slot"; fi
[ -n "$reason" ] || exit 0
echo "$slot" > /opt/ev2w/last_hourly
echo "$(date) running: $reason"
bash /opt/ev2w/repo/scraper/daily.sh >> /opt/ev2w/cron.log 2>&1
