#!/bin/bash
# Daily job on the India server: pull this year's Vahan EV 2W figures, merge them into
# docs/data/regs.csv, write docs/data/status.json and push to GitHub (which republishes the page).
set -uo pipefail
BASE=/opt/ev2w
REPO=$BASE/repo
WORK=$BASE/work
LOG=$BASE/last.log
mkdir -p "$WORK"
exec 9>"$BASE/lock"; flock -n 9 || { echo "already running"; exit 0; }

cd "$REPO" || exit 1
git pull -q --rebase origin main >"$LOG" 2>&1
chmod +x scraper/*.sh
cp scraper/ev2w.cron /etc/cron.d/ev2w 2>/dev/null || true
rm -f "$REPO/docs/data/debug.png" "$WORK/debug.png"

STATUS=ok
if ! timeout 50m node scraper/run.mjs "$WORK/raw_pull.json" >>"$LOG" 2>&1; then
  STATUS=pull_failed
fi

if [ "$STATUS" = ok ]; then
  if (cd "$WORK" && python3 "$REPO/scraper/build.py" "$WORK/raw_pull.json" "$REPO/docs/data/regs.csv") >>"$LOG" 2>&1 \
     && python3 - "$REPO/docs/data/regs.csv" "$WORK/regs.csv" >>"$LOG" 2>&1 <<'EOF'
import csv, sys
old = list(csv.DictReader(open(sys.argv[1]))); new = list(csv.DictReader(open(sys.argv[2])))
assert len(new) >= 0.98 * len(old), f'new file has {len(new)} rows vs {len(old)} before'
print('sanity ok:', len(old), '->', len(new), 'rows')
EOF
  then
    cp "$WORK/regs.csv" "$WORK/pulls.csv" "$REPO/docs/data/"
  else
    STATUS=build_failed
  fi
fi

[ "$STATUS" != ok ] && [ -f "$WORK/debug.png" ] && cp "$WORK/debug.png" "$REPO/docs/data/debug.png"
python3 - "$STATUS" "$LOG" "$REPO/docs/data/status.json" <<'EOF'
import json, sys, datetime
status, log, out = sys.argv[1:4]
tail = open(log, errors='replace').read().splitlines()[-60:]
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5, minutes=30)))
json.dump({'run_at': now.strftime('%d %b %Y, %I:%M %p IST'), 'status': status, 'log_tail': tail}, open(out, 'w'), indent=1)
EOF

git add docs/data
git commit -q -m "Vahan data update ($STATUS) $(date '+%Y-%m-%d %H:%M')" || true
git push -q origin main >>"$LOG" 2>&1 || { sleep 30; git pull -q --rebase origin main && git push -q origin main >>"$LOG" 2>&1; }
echo "done: $STATUS"
