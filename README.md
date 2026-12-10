# EV two-wheeler registrations by OEM (Vahan)

Public dashboard: https://psjivraj.github.io/ev2w-vahan-data/

Daily electric two-wheeler registrations by maker from the Vahan dashboard (MoRTH) for
All India, West Bengal, Odisha, Bihar, Jharkhand, Kolkata, Durgapur and Asansol, April 2023 onward.

- `docs/` – the dashboard (GitHub Pages) and its data in `docs/data/regs.csv`
- `scraper/` – the daily job. It runs on a small server in India (Vahan blocks servers outside India):
  `daily.sh` opens Vahan in headless Chromium (`run.mjs` + `pull.js`), merges the pull with
  `build.py`, writes `docs/data/status.json` and pushes here. `setup.sh` installs it on a fresh Ubuntu server.
