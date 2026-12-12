#!/bin/bash
# Every 10 minutes. Runs the daily job once a day after 6:15 AM India time (whatever the server clock's
# time zone), or straight away when scraper/RUN_REQUEST changes on GitHub.
set -uo pipefail
cd /opt/ev2w/repo || exit 1
# Skip this tick if the daily job is still running.
exec 8>/opt/ev2w/lock; flock -n 8 || exit 0; flock -u 8
git fetch -q origin main || exit 0
today=$(TZ=Asia/Kolkata date +%F); hm=$(TZ=Asia/Kolkata date +%H%M)
want=$(git show origin/main:scraper/RUN_REQUEST 2>/dev/null || true)
done_req=$(cat /opt/ev2w/last_request 2>/dev/null || true)
done_day=$(cat /opt/ev2w/last_daily 2>/dev/null || true)
reason=""
if [ -n "$want" ] && [ "$want" != "$done_req" ]; then echo "$want" > /opt/ev2w/last_request; reason="request $want"; fi
if [ -z "$reason" ] && [ "$hm" -ge 0615 ] && [ "$done_day" != "$today" ]; then echo "$today" > /opt/ev2w/last_daily; reason="daily $today"; fi
[ -n "$reason" ] || exit 0
echo "$(date) running: $reason"
bash /opt/ev2w/repo/scraper/daily.sh >> /opt/ev2w/cron.log 2>&1
