// Opens the Vahan dashboard in headless Chromium, runs pull.js inside the page and
// writes the raw result to the path given as the first argument.
// Usage: node run.mjs /path/raw_pull.json [years, e.g. 2025,2026]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

// Keep the server's schedule in step with the repository (runs as root on the server).
const HERE = new URL('.', import.meta.url).pathname;
try { if (fs.existsSync('/etc/cron.d')) fs.copyFileSync(HERE + 'ev2w.cron', '/etc/cron.d/ev2w'); } catch (e) { console.log('cron update skipped:', String(e)); }
try { execSync('chmod +x ' + HERE + '*.sh'); } catch (e) {}
const DATA_DIR = HERE + '../docs/data/';
for (const f of ['debug.png', 'debug.txt']) { try { fs.unlinkSync(DATA_DIR + f); } catch (e) {} }

const OUT = process.argv[2] || 'raw_pull.json';
const VAHAN_URL = process.env.VAHAN_URL || 'https://vahan.parivahan.gov.in/vahan4dashboard/vahan/view/reportview.xhtml';
const WAIT_MS = +(process.env.WAIT_MS || 240000);

function defaultYears() {
  const ist = new Date(Date.now() + 5.5 * 3600e3);
  const y = ist.getUTCFullYear();
  return ist.getUTCMonth() < 2 ? [y - 1, y] : [y]; // Jan-Feb: also refresh last year
}
// A RUN_REQUEST starting with "backfill" (committed to the repo) re-pulls every year since 2023 once.
let years = process.argv[3] ? process.argv[3].split(',').map(Number) : defaultYears();
try {
  const req = fs.readFileSync(HERE + 'RUN_REQUEST', 'utf8').trim();
  const doneFile = '/opt/ev2w/last_backfill';
  const done = fs.existsSync(doneFile) ? fs.readFileSync(doneFile, 'utf8').trim() : '';
  if (req.startsWith('backfill') && req !== done) {
    const y = new Date(Date.now() + 5.5 * 3600e3).getUTCFullYear();
    years = []; for (let k = 2023; k <= y; k++) years.push(k);
    try { fs.writeFileSync(doneFile, req); } catch (e) {}
  }
} catch (e) {}
const SEGS = (process.env.PULL_SEGS || 'EV,ALL').split(',');
const log = (...a) => console.log(new Date().toISOString(), ...a);

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
try {
  const page = await browser.newPage({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    viewport: { width: 1366, height: 900 },
  });
  const DEBUG = DATA_DIR + 'debug.png';
  const describe = async (why) => {
    let info = {};
    try { info = await page.evaluate(() => ({ url: location.href, title: document.title, text: (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 1500) })); } catch (e) { info = { error: String(e) }; }
    log('PAGE STATE (' + why + '):', JSON.stringify(info));
    try { fs.appendFileSync(DATA_DIR + 'debug.txt', new Date().toISOString() + ' ' + why + '\n' + JSON.stringify(info, null, 1) + '\n\n'); } catch (e) {}
    try { await page.screenshot({ path: DEBUG, fullPage: false }); log('screenshot saved', DEBUG); } catch (e) { log('no screenshot', String(e)); }
  };
  let ready = false;
  for (let attempt = 1; attempt <= 3 && !ready; attempt++) {
    log('opening', VAHAN_URL, 'years', years.join(','), 'segments', SEGS.join(','), 'attempt', attempt);
    try {
      const resp = await page.goto(VAHAN_URL, { waitUntil: 'load', timeout: WAIT_MS });
      log('HTTP status', resp ? resp.status() : 'none');
      await page.waitForFunction(() => [...document.querySelectorAll('select')].some(s => [...s.options].some(o => o.value === 'WB')) && window.jQuery && window.PrimeFaces, null, { timeout: WAIT_MS, polling: 1000 });
      ready = true;
    } catch (e) {
      log('not ready:', String(e).split('\n')[0]);
      await describe('attempt ' + attempt);
      await page.waitForTimeout(Math.min(30000, WAIT_MS / 8));
    }
  }
  if (!ready) throw new Error('Vahan dashboard did not load (see PAGE STATE lines and debug.png)');
  await page.waitForTimeout(5000);
  await page.evaluate(fs.readFileSync(new URL('./pull.js', import.meta.url), 'utf8').replace(/window\.res=\{\};[\s\S]*$/, "'helpers loaded'"));
  const ids = await page.evaluate(() => window.findIds());
  log('controls:', JSON.stringify(ids));
  if (ids.missing.length) { await describe('controls missing'); throw new Error('Vahan page layout changed, could not find: ' + ids.missing.join(', ')); }
  await page.evaluate(([y, g]) => { window.PULL_YEARS = y; window.PULL_SEGS = g; }, [years, SEGS]);
  await page.evaluate(fs.readFileSync(new URL('./pull.js', import.meta.url), 'utf8'));
  const deadline = Date.now() + 47 * 60e3;
  let prog;
  for (;;) {
    await page.waitForTimeout(20000);
    prog = await page.evaluate(() => window.prog);
    log(`progress ${prog.done}/${prog.total}`, prog.err.length ? 'errors: ' + prog.err.join(' | ') : '');
    if (!prog.running) break;
    if (Date.now() > deadline) throw new Error('pull took longer than 47 minutes');
  }
  if (prog.err.length) throw new Error('some slices failed: ' + prog.err.join(' | '));
  const raw = await page.evaluate(() => ({
    pulled_at: new Date().toISOString(),
    data: Object.fromEntries(Object.entries(window.res).map(([k, v]) => [k, { title: v.title, hdr: v.hdr, rows: v.rows }])),
  }));
  fs.writeFileSync(OUT, JSON.stringify(raw));
  log('wrote', OUT, Object.keys(raw.data).length, 'slices');
} finally {
  await browser.close();
}
