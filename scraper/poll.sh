#!/bin/bash
# Runs every 10 minutes: if scraper/RUN_REQUEST changed on GitHub since the last run, run the daily job now.
set -uo pipefail
cd /opt/ev2w/repo || exit 1
git fetch -q origin main || exit 0
want=$(git show origin/main:scraper/RUN_REQUEST 2>/dev/null || true)
done_=$(cat /opt/ev2w/last_request 2>/dev/null || true)
[ -n "$want" ] && [ "$want" != "$done_" ] || exit 0
echo "$want" > /opt/ev2w/last_request
echo "$(date) run requested: $want"
/opt/ev2w/repo/scraper/daily.sh >> /opt/ev2w/cron.log 2>&1
