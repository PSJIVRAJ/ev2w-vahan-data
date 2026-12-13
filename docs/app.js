// EV two-wheeler dashboard: calculations and drawings. Data: data/regs.csv (region, oem, maker, month, units).
window.EV = (function () {
  const regionName = { ALL: 'All India', WB: 'West Bengal', OR: 'Odisha', BR: 'Bihar', JH: 'Jharkhand', KOLKATA: 'Kolkata', DURGAPUR: 'Durgapur', ASANSOL: 'Asansol' };
  const regionLabel = { ALL: 'All India', WB: 'West Bengal', OR: 'Odisha', BR: 'Bihar', JH: 'Jharkhand', KOLKATA: 'Kolkata (5 RTOs)', DURGAPUR: 'Durgapur (WB39)', ASANSOL: 'Asansol (WB37)' };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mLabel = m => { const [y, mm] = m.split('-'); return MON[+mm - 1] + ' ' + y; };
  const addM = (m, k) => { const [y, mm] = m.split('-').map(Number); const t = y * 12 + (mm - 1) + k; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
  const fyOf = m => { const [y, mm] = m.split('-').map(Number); const s = mm >= 4 ? y : y - 1; return 'FY' + String(s).slice(2) + '-' + String(s + 1).slice(2); };
  const qOf = m => { const mm = +m.split('-')[1]; const q = mm >= 4 && mm <= 6 ? 1 : mm >= 7 && mm <= 9 ? 2 : mm >= 10 ? 3 : 4; return fyOf(m) + ' Q' + q; };
  let monthsCache = null, monthsSrc = null;
  const months = rows => { if (rows !== monthsSrc) { monthsSrc = rows; monthsCache = [...new Set(rows.map(r => r.month))].sort(); } return monthsCache; };
  function defaults(rows) {
    const ms = months(rows); const last = ms[ms.length - 1];
    const [y, mm] = last.split('-').map(Number); const fyStart = (mm >= 4 ? y : y - 1) + '-04';
    return { aFrom: fyStart, aTo: last, bFrom: addM(fyStart, -12), bTo: addM(last, -12) };
  }
  function params(rows) { const p = dash.params(); const d = rows && rows.length ? defaults(rows) : {}; return { region: regionName[p.region] ? p.region : 'ALL', aFrom: p.aFrom || d.aFrom, aTo: p.aTo || d.aTo, bFrom: p.bFrom || d.bFrom, bTo: p.bTo || d.bTo, grain: p.grain || 'M', oem: p.oem || '' }; }
  const fmt = d3.format(',');
  const pct = v => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + d3.format('.1f')(v) + '%';
  const keyFn = g => g === 'Q' ? qOf : g === 'FY' ? fyOf : g === 'CY' ? (m => m.slice(0, 4)) : (m => m);
  function tparams(rows) { const p = dash.params(); const ms = rows && rows.length ? months(rows) : []; return { region: regionName[p.region] ? p.region : 'ALL', tGrain: p.tGrain || 'M', rFrom: ms.includes(p.rFrom) ? p.rFrom : ms[0], rTo: ms.includes(p.rTo) ? p.rTo : ms[ms.length - 1], tPer: p.tPer || '' }; }
  function periodList(p) { const k = keyFn(p.tGrain); const out = []; if (!p.rFrom || !p.rTo) return out; for (let m = p.rFrom; m <= p.rTo; m = addM(m, 1)) { const v = k(m); if (out[out.length - 1] !== v) out.push(v); } return out; }
  const pLabel = (g, k) => g === 'M' ? mLabel(k) : k;
  const narrow = () => { const w = document.querySelector('.ev-wrap'); return !!w && w.clientWidth <= 640; };
  function pickOem(tot) { const p = dash.params(); if (p.dOem && tot.has(p.dOem)) return p.dOem; let best = '', bv = -1; for (const [k, v] of tot) if (v > bv) { bv = v; best = k; } return best; }
  return { regionName, regionLabel, mLabel, addM, fyOf, qOf, months, defaults, params, fmt, pct, keyFn, tparams, periodList, pLabel, narrow, pickOem };
})();

/* ---------- segment ---------- */
EV.SEGINFO = {
  ic: { short: 'IC', title: 'IC two-wheeler registrations by OEM', noun: 'IC (petrol and other non-electric) two-wheelers', src: 'Source: Vahan dashboard (MoRTH). IC = all two-wheelers minus electric (petrol, petrol E20 and a few CNG/flex-fuel).' },
  ev: { short: 'EV', title: 'EV two-wheeler registrations by OEM', noun: 'electric two-wheelers', src: 'Source: Vahan dashboard (MoRTH), electric two-wheelers (fuel Electric BOV / Pure EV).' },
  all: { short: 'IC + EV', title: 'All two-wheeler registrations by OEM (IC + EV)', noun: 'two-wheelers (IC + EV)', src: 'Source: Vahan dashboard (MoRTH), all two-wheelers, petrol and electric together.' },
};
EV.seg = EV.SEGINFO[window.SEG] || null;
(function () {
  const land = document.getElementById('landing'), main = document.getElementById('main');
  if (!EV.seg) { if (land) land.hidden = false; if (main) main.hidden = true; document.title = 'Two-wheeler registrations by OEM (Vahan)'; return; }
  if (land) land.hidden = true; if (main) main.hidden = false;
  document.title = EV.seg.title;
  const t = document.getElementById('pageTitle'); if (t) t.textContent = EV.seg.title;
  const src = document.getElementById('srcText'); if (src) src.textContent = EV.seg.src;
  document.querySelectorAll('.ev-segnav a[data-seg]').forEach(a => { a.classList.toggle('on', a.dataset.seg === window.SEG); a.href = '?seg=' + a.dataset.seg + (location.hash || ''); });
})();

/* ---------- calculations ---------- */
dash.calc('oem_compare', { inputs: ['regs'], fn: (regs) => {
  const p = EV.params(regs); const inA = m => m >= p.aFrom && m <= p.aTo, inB = m => m >= p.bFrom && m <= p.bTo;
  const agg = new Map(); let ta = 0, tb = 0;
  for (const x of regs) { if (x.region !== p.region) continue; const u = +x.units || 0; let o = agg.get(x.oem); if (!o) { o = { oem: x.oem, a_units: 0, b_units: 0 }; agg.set(x.oem, o); }
    if (inA(x.month)) { o.a_units += u; ta += u; } if (inB(x.month)) { o.b_units += u; tb += u; } }
  return [...agg.values()].filter(o => o.a_units || o.b_units).map(o => ({ oem: o.oem, a_units: o.a_units, a_share: ta ? Math.round(o.a_units / ta * 1000) / 10 : 0, b_units: o.b_units, b_share: tb ? Math.round(o.b_units / tb * 1000) / 10 : 0, change_pct: o.b_units ? Math.round((o.a_units - o.b_units) / o.b_units * 1000) / 10 : null }))
    .sort((a, b) => b.a_units - a.a_units || b.b_units - a.b_units);
} });

dash.calc('kpis', { inputs: ['oem_compare'], fn: (oc) => {
  const a = d3.sum(oc, o => o.a_units), b = d3.sum(oc, o => o.b_units); const top = oc[0];
  return [{ a_units: a, b_units: b, change_pct: b ? Math.round((a - b) / b * 1000) / 10 : null, top_oem: top && top.a_units ? top.oem : '—', top_share_pct: top && top.a_units ? top.a_share : null, oems: oc.filter(o => o.a_units > 0).length }];
} });

dash.calc('trend', { inputs: ['regs'], fn: (regs) => {
  const p = EV.params(regs); const key = EV.keyFn(p.grain); const map = new Map();
  for (const x of regs) { if (x.region !== p.region) continue; const k = key(x.month); let o = map.get(k); if (!o) { o = { period: k, first: x.month, total: 0, oem_units: 0 }; map.set(k, o); }
    if (x.month < o.first) o.first = x.month; const u = +x.units || 0; o.total += u; if (p.oem && x.oem === p.oem) o.oem_units += u; }
  return [...map.values()].sort((a, b) => a.first < b.first ? -1 : 1).map(o => ({ period: p.grain === 'M' ? EV.mLabel(o.period) : o.period, total: o.total, oem_units: o.oem_units }));
} });

dash.calc('oem_matrix', { inputs: ['regs'], fn: (regs) => {
  const p = EV.tparams(regs); const key = EV.keyFn(p.tGrain); const by = new Map(); const all = { oem: 'All OEMs', total: 0 };
  for (const x of regs) { if (x.region !== p.region || x.month < p.rFrom || x.month > p.rTo) continue; const u = +x.units || 0; if (!u) continue; const k = key(x.month);
    let o = by.get(x.oem); if (!o) { o = { oem: x.oem, total: 0 }; by.set(x.oem, o); } o[k] = (o[k] || 0) + u; o.total += u; all[k] = (all[k] || 0) + u; all.total += u; }
  const list = [...by.values()].sort((a, b) => b.total - a.total);
  list.forEach((o, i) => { o.rank = i + 1; o.share = all.total ? Math.round(o.total / all.total * 1000) / 10 : 0; });
  all.share = all.total ? 100 : 0;
  const ps = EV.periodList(p); const per = ps.includes(p.tPer) ? p.tPer : ''; const pv = o => per ? (o[per] || 0) : o.total; const pt = pv(all);
  [...list].sort((a, b) => pv(b) - pv(a)).forEach((o, i) => { o.per_units = pv(o); o.per_rank = o.per_units ? i + 1 : null; o.per_share = pt ? Math.round(o.per_units / pt * 1000) / 10 : 0; });
  all.per_units = pt; all.per_share = pt ? 100 : 0;
  return [all, ...list];
} });

dash.calc('oem_detail', { inputs: ['regs'], fn: (regs) => {
  const p = EV.tparams(regs); const key = EV.keyFn(p.tGrain); const ps = EV.periodList(p);
  const per = new Map(ps.map(k => [k, new Map()])); const tot = new Map();
  for (const x of regs) { if (x.region !== p.region || x.month < p.rFrom || x.month > p.rTo) continue; const u = +x.units || 0; if (!u) continue; const m = per.get(key(x.month)); if (!m) continue;
    m.set(x.oem, (m.get(x.oem) || 0) + u); tot.set(x.oem, (tot.get(x.oem) || 0) + u); }
  const oem = EV.pickOem(tot);
  return ps.map(k => { const m = per.get(k); const vals = [...m.values()]; const all = d3.sum(vals); const u = m.get(oem) || 0;
    return { period: EV.pLabel(p.tGrain, k), oem, units: u, all_oems: all, share: all ? Math.round(u / all * 1000) / 10 : 0, rank: u ? 1 + vals.filter(v => v > u).length : null }; });
} });

dash.calc('oem_detail_sum', { inputs: ['regs', 'oem_detail'], fn: (regs, det) => {
  const p = EV.tparams(regs); const tot = new Map(); let all = 0;
  for (const x of regs) { if (x.region !== p.region || x.month < p.rFrom || x.month > p.rTo) continue; const u = +x.units || 0; if (!u) continue; tot.set(x.oem, (tot.get(x.oem) || 0) + u); all += u; }
  const oem = EV.pickOem(tot); const u = tot.get(oem) || 0; const best = (det || []).reduce((b, r) => r.units > (b ? b.units : 0) ? r : b, null);
  return [{ oem, units: u, all_oems: all, share: all ? Math.round(u / all * 1000) / 10 : 0, rank: u ? 1 + [...tot.values()].filter(v => v > u).length : null, oems: tot.size, best_period: best ? best.period : '—', best_units: best ? best.units : 0 }];
} });

/* ---------- controls ---------- */
(function () {
  document.querySelectorAll('.ev-region').forEach(s => {
    s.replaceChildren(...Object.entries(EV.regionLabel).map(([v, t]) => new Option(t, v)));
    s.onchange = () => dash.setParams({ region: s.value });
  });
  document.querySelectorAll('#grain').forEach(s => { s.onchange = () => dash.setParams({ grain: s.value }); });
  document.querySelectorAll('.ev-tgrain').forEach(s => { s.onchange = () => dash.setParams({ tGrain: s.value }); });
  document.querySelectorAll('#oemSearch').forEach(s => { s.oninput = () => dash.draw('oemRows'); });
  document.querySelectorAll('#tSearch').forEach(s => { s.oninput = () => dash.draw('tRows'); });
  document.querySelectorAll('#preset').forEach(s => { s.onchange = () => {
    const d = dash.data('regs'); if (d.status !== 'ok' || !s.value) return; const ms = EV.months(d.data); const last = ms[ms.length - 1]; const A = EV.addM; const lastFull = A(last, -1); let v;
    if (s.value === 'mtd') v = { aFrom: last, aTo: last, bFrom: A(last, -12), bTo: A(last, -12) };
    if (s.value === 'mom') v = { aFrom: lastFull, aTo: lastFull, bFrom: A(lastFull, -1), bTo: A(lastFull, -1) };
    if (s.value === 'qtr') { const mm = +lastFull.split('-')[1]; const endM = [3, 6, 9, 12].filter(x => x <= mm).pop(); const to = endM ? lastFull.slice(0, 4) + '-' + String(endM).padStart(2, '0') : A(lastFull.slice(0, 4) + '-01', -1); const from = A(to, -2); v = { aFrom: from, aTo: to, bFrom: A(from, -12), bTo: A(to, -12) }; }
    if (s.value === 'fytd') v = EV.defaults(d.data);
    if (s.value === 'fy') { const fyS = EV.defaults(d.data).aFrom; v = { aFrom: A(fyS, -12), aTo: A(fyS, -1), bFrom: A(fyS, -24), bTo: A(fyS, -13) }; }
    if (v) dash.setParams(v);
  }; });
  const presetRange = (v, ms) => { if (!ms.length) return null; const last = ms[ms.length - 1], A = EV.addM; const [y, mm] = last.split('-').map(Number); const fyS = (mm >= 4 ? y : y - 1) + '-04';
    if (v === 'all') return { rFrom: ms[0], rTo: last }; if (v === 'fy') return { rFrom: fyS, rTo: last }; if (v === '12') return { rFrom: A(last, -11), rTo: last };
    if (v === 'lfy') return { rFrom: A(fyS, -12), rTo: A(fyS, -1) }; if (v === 'cy') return { rFrom: y + '-01', rTo: last }; return null; };
  document.querySelectorAll('.ev-rpreset').forEach(s => { s.onchange = () => { const d = dash.data('regs'); if (d.status !== 'ok') return; const r = presetRange(s.value, EV.months(d.data)); if (r) dash.setParams(r); }; });
  dash.onData(() => {
    const p = dash.params(); const idle = s => document.activeElement !== s;
    document.querySelectorAll('.ev-region').forEach(s => { if (idle(s)) s.value = EV.regionName[p.region] ? p.region : 'ALL'; });
    document.querySelectorAll('#grain').forEach(s => { if (idle(s)) s.value = p.grain || 'M'; });
    document.querySelectorAll('.ev-tgrain').forEach(s => { if (idle(s)) s.value = p.tGrain || 'M'; });
    const d = dash.data('regs'); if (d.status !== 'ok') return; const ms = EV.months(d.data); const t = EV.tparams(d.data);
    const m = ['all', 'fy', '12', 'lfy', 'cy'].find(v => { const r = presetRange(v, ms); return r && r.rFrom === t.rFrom && r.rTo === t.rTo; }) || 'custom';
    document.querySelectorAll('.ev-rpreset').forEach(s => { if (idle(s)) s.value = m; });
  });
  const show = id => {
    document.querySelectorAll('.ev-sec').forEach(s => { s.hidden = s.id !== id; });
    document.querySelectorAll('.ev-tab').forEach(b => { const on = b.dataset.tab === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    dash.setLink(id);
  };
  document.querySelectorAll('.ev-tab').forEach(b => { b.onclick = () => show(b.dataset.tab); });
  window.addEventListener('beforeprint', () => { document.querySelectorAll('.ev-sec').forEach(s => { s.hidden = false; }); });
  const h = (location.hash || '').slice(1); show(['table', 'detail'].includes(h) ? h : 'compare');
})();

/* ---------- shared drawing helpers ---------- */
function monthSelect(name, getter) {
  dash.draw(name, sel => {
    const d = dash.data('regs'); const ms = d.status === 'ok' ? EV.months(d.data) : [];
    if (sel.options.length !== ms.length) sel.replaceChildren(...ms.slice().reverse().map(m => new Option(EV.mLabel(m), m)));
    if (ms.length) sel.value = getter(d.data)[name];
    sel.onchange = () => { const v = {}; v[name] = sel.value; dash.setParams(v); };
  });
}
['aFrom', 'aTo', 'bFrom', 'bTo'].forEach(n => monthSelect(n, EV.params));
['rFrom', 'rTo'].forEach(n => monthSelect(n, EV.tparams));

function barChart(el, rows, opts) {
  const W = el.clientWidth || 600, H = opts.height || 280, m = { t: 12, r: 10, b: 56, l: 52 };
  const x = d3.scaleBand().domain(rows.map(r => r.period)).range([m.l, W - m.r]).padding(0.2);
  const y = d3.scaleLinear().domain([0, d3.max(rows, opts.max) || 1]).nice().range([H - m.b, m.t]);
  const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', opts.label);
  svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', v => y(v)).attr('y2', v => y(v)).style('stroke', 'var(--cds-chart-grid)');
  const step = Math.ceil(rows.length / Math.max(1, Math.floor((W - m.l) / 44)));
  const gx = svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(rows.map(r => r.period).filter((_, i) => i % step === 0)).tickSizeOuter(0));
  gx.selectAll('text').attr('text-anchor', 'end').attr('transform', 'rotate(-40)').attr('dx', '-4').attr('dy', '6');
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(d3.format('~s')));
  svg.selectAll('.axis path,.axis line').style('stroke', 'var(--cds-chart-axis)');
  opts.series.forEach(s => {
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', r => x(r.period) + x.bandwidth() * (s.inset || 0)).attr('width', x.bandwidth() * (1 - 2 * (s.inset || 0)))
      .attr('y', r => y(s.value(r))).attr('height', r => y(0) - y(s.value(r))).style('fill', s.color);
  });
  const tip = document.createElement('div'); tip.className = 'ev-tip'; tip.hidden = true;
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', r => x(r.period) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
    .on('pointermove', (ev, r) => { tip.hidden = false; tip.replaceChildren(...opts.tip(r).map(t => { const a = document.createElement('div'); a.textContent = t; return a; }));
      const [px, py] = d3.pointer(ev, el); tip.style.left = Math.max(0, Math.min(px + 12, el.clientWidth - 190)) + 'px'; tip.style.top = Math.max(0, py - 70) + 'px'; })
    .on('pointerleave', () => { tip.hidden = true; });
  el.replaceChildren(svg.node(), tip);
}
const failMsg = (el, what) => { const p = document.createElement('p'); p.className = 'ev-err'; p.textContent = what + ' could not load.'; el.replaceChildren(p); };

/* ---------- header ---------- */
dash.draw('asof', el => { const d = dash.data('pulls'); el.textContent = d.status === 'ok' && d.data.length ? d.data[0].pulled_at : (d.status === 'loading' ? '…' : '—'); });
dash.draw('runStatus', el => { const d = dash.data('status'); el.className = ''; el.textContent = '';
  if (d.status !== 'ok' || !d.data.length) return; const s = d.data[0];
  if (s.status !== 'ok') { el.className = 'ev-warn'; el.textContent = 'The last automatic update (' + s.run_at + ') did not complete, so these figures are from the last successful one.'; } });

/* ---------- Compare periods ---------- */
const kp = (name, f) => dash.draw(name, el => { const d = dash.data('kpis'); el.classList.remove('ev-good', 'ev-bad'); if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = '—'; return; } f(el, d.data[0]); });
kp('kA', (el, r) => { el.textContent = EV.fmt(r.a_units); });
kp('kB', (el, r) => { el.textContent = EV.fmt(r.b_units); });
kp('kChg', (el, r) => { el.textContent = EV.pct(r.change_pct); if (r.change_pct != null) el.classList.add(r.change_pct >= 0 ? 'ev-good' : 'ev-bad'); });
kp('kTop', (el, r) => { el.textContent = r.top_oem; el.title = r.top_oem; });
kp('kTopShare', (el, r) => { el.textContent = r.top_share_pct == null ? '—' : d3.format('.1f')(r.top_share_pct); });
kp('kOems', (el, r) => { el.textContent = EV.fmt(r.oems); });
const rangeLbl = (el, f, t) => { const d = dash.data('regs'); if (d.status !== 'ok') { el.textContent = '—'; return; } const p = EV.params(d.data); el.textContent = EV.regionName[p.region] + ', ' + EV.mLabel(p[f]) + (p[f] === p[t] ? '' : ' – ' + EV.mLabel(p[t])); };
dash.draw('kAlbl', el => rangeLbl(el, 'aFrom', 'aTo'));
dash.draw('kBlbl', el => rangeLbl(el, 'bFrom', 'bTo'));
dash.draw('takeaway', el => { const k = dash.data('kpis'), g = dash.data('regs');
  if (g.status === 'error') { el.textContent = 'The data file could not be loaded. Try reloading the page.'; return; }
  if (k.status !== 'ok' || g.status !== 'ok' || !k.data || !k.data.length) { el.textContent = 'Loading…'; return; }
  const r = k.data[0], p = EV.params(g.data); const ms = EV.months(g.data); const last = ms[ms.length - 1];
  let s = EV.regionName[p.region] + ' registered ' + EV.fmt(r.a_units) + ' ' + EV.seg.noun + ' in ' + EV.mLabel(p.aFrom) + (p.aFrom === p.aTo ? '' : '–' + EV.mLabel(p.aTo));
  if (r.change_pct != null) s += ', ' + (r.change_pct >= 0 ? 'up ' : 'down ') + d3.format('.1f')(Math.abs(r.change_pct)) + '% on ' + EV.mLabel(p.bFrom) + (p.bFrom === p.bTo ? '' : '–' + EV.mLabel(p.bTo));
  s += '.' + (r.top_oem !== '—' ? ' ' + r.top_oem + ' leads with ' + d3.format('.1f')(r.top_share_pct) + '% share.' : '');
  if (p.aTo === last) s += ' ' + EV.mLabel(last) + ' is month-to-date, so period A is short of a full month at its end.';
  el.textContent = s; });
dash.draw('oemPick', sel => { const d = dash.data('oem_compare'); const list = d.status === 'ok' && d.data ? d.data.map(o => o.oem) : []; const p = dash.params();
  sel.replaceChildren(new Option('None (total only)', ''), ...list.map(o => new Option(o, o))); if (p.oem && !list.includes(p.oem)) sel.append(new Option(p.oem, p.oem));
  sel.value = p.oem || ''; sel.onchange = () => dash.setParams({ oem: sel.value || null }); });
dash.draw('legend', el => { const p = dash.params(); const items = [['Region total', p.oem ? 'var(--cds-chart-muted)' : dash.colors[0]]]; if (p.oem) items.push([p.oem, dash.colors[1]]);
  el.replaceChildren(...items.map(([t, c]) => { const s = document.createElement('span'); const sw = document.createElement('span'); sw.className = 'ev-sw'; sw.style.background = c; s.append(sw, document.createTextNode(t)); return s; })); });
dash.draw('trendChart', el => { const d = dash.data('trend'); if (d.status === 'loading') return; if (d.status === 'error') return failMsg(el, 'The chart');
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.replaceChildren(); return; } const oem = dash.params().oem;
  const series = [{ value: r => r.total, color: oem ? 'var(--cds-chart-muted)' : dash.colors[0] }]; if (oem) series.push({ value: r => r.oem_units, color: dash.colors[1], inset: 0.2 });
  barChart(el, d.data, { max: r => r.total, series, label: EV.seg.short + ' two-wheeler registrations by period', tip: r => [r.period, 'Total: ' + EV.fmt(r.total)].concat(oem ? [oem + ': ' + EV.fmt(r.oem_units) + (r.total ? ' (' + d3.format('.1f')(r.oem_units / r.total * 100) + '%)' : '')] : []) }); });
dash.draw('oemRows', tb => { const d = dash.data('oem_compare'); tb.replaceChildren();
  if (d.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 7; td.className = 'ev-err'; td.textContent = 'The OEM table could not load.'; return; }
  if (d.status !== 'ok' || !d.data) return; const inp = document.querySelector('#oemSearch'); const ql = (inp ? inp.value : '').toLowerCase();
  d.data.forEach((o, i) => { if (ql && !o.oem.toLowerCase().includes(ql)) return; const tr = tb.insertRow();
    [String(i + 1), o.oem, EV.fmt(o.a_units), d3.format('.1f')(o.a_share), EV.fmt(o.b_units), d3.format('.1f')(o.b_share), EV.pct(o.change_pct)].forEach((t, j) => { const td = tr.insertCell(); td.textContent = t; if (j === 6 && o.change_pct != null) td.className = o.change_pct >= 0 ? 'ev-good' : 'ev-bad'; }); }); });

/* ---------- OEM table ---------- */
dash.draw('tPer', sel => { const d = dash.data('regs'); if (d.status !== 'ok') { sel.replaceChildren(); return; } const p = EV.tparams(d.data); const ps = EV.periodList(p);
  sel.replaceChildren(new Option('Whole range', ''), ...ps.slice().reverse().map(k => new Option(EV.pLabel(p.tGrain, k), k))); sel.value = ps.includes(p.tPer) ? p.tPer : '';
  sel.onchange = () => dash.setParams({ tPer: sel.value || null }); });
dash.draw('tCaption', el => { const d = dash.data('regs'); if (d.status !== 'ok') { el.textContent = '—'; return; } const p = EV.tparams(d.data); const ms = EV.months(d.data);
  const g = { M: 'month', Q: 'FY quarter', FY: 'financial year', CY: 'calendar year' }[p.tGrain];
  if (p.rFrom > p.rTo) { el.textContent = 'The start month is after the end month: pick a later end month.'; return; }
  el.textContent = EV.regionName[p.region] + ', ' + EV.mLabel(p.rFrom) + ' – ' + EV.mLabel(p.rTo) + ', by ' + g + '. OEMs are ranked by total units over the range; market share is each OEM\'s part of all ' + EV.seg.noun + ' registered in the region over the range.'
    + (p.rTo === ms[ms.length - 1] ? ' ' + EV.mLabel(p.rTo) + ' is month-to-date.' : '') + (p.tGrain !== 'M' ? ' Where the range cuts a period, only its months inside the range are counted.' : '')
    + (EV.narrow() ? ' On this screen the table shows one period at a time: pick it under Show period.' : ''); });
dash.draw('tHead', th => { const d = dash.data('regs'); th.replaceChildren(); if (d.status !== 'ok') return; const p = EV.tparams(d.data);
  const tr = document.createElement('tr'); const add = t => { const c = document.createElement('th'); c.textContent = t; tr.append(c); };
  if (EV.narrow()) { ['#', 'OEM', 'Units', 'Share %'].forEach(add); }
  else { ['Rank', 'OEM', 'Total units', 'Market share %'].forEach(add); EV.periodList(p).forEach(k => add(EV.pLabel(p.tGrain, k))); }
  th.append(tr); });
dash.draw('tRows', tb => { const d = dash.data('oem_matrix'), g = dash.data('regs'); tb.replaceChildren();
  if (d.status === 'error') { const td = tb.insertRow().insertCell(); td.className = 'ev-err'; td.textContent = 'The table could not load.'; return; }
  if (d.status !== 'ok' || !d.data || g.status !== 'ok') return; const p = EV.tparams(g.data); const ps = EV.periodList(p);
  const inp = document.querySelector('#tSearch'); const ql = (inp ? inp.value : '').toLowerCase();
  const addRow = (cells, tot) => { const tr = tb.insertRow(); if (tot) tr.className = 'ev-tot'; cells.forEach(t => { tr.insertCell().textContent = t; }); };
  if (EV.narrow()) { const rows = [d.data[0], ...d.data.slice(1).filter(o => o.per_units > 0).sort((a, b) => a.per_rank - b.per_rank)];
    rows.forEach((o, i) => { if (i > 0 && ql && !o.oem.toLowerCase().includes(ql)) return; addRow([i === 0 ? '' : String(o.per_rank), o.oem, EV.fmt(o.per_units), d3.format('.1f')(o.per_share)], i === 0); }); return; }
  d.data.forEach((o, i) => { if (i > 0 && ql && !o.oem.toLowerCase().includes(ql)) return;
    addRow([i === 0 ? '' : String(o.rank), o.oem, EV.fmt(o.total), d3.format('.1f')(o.share), ...ps.map(k => o[k] ? EV.fmt(o[k]) : '–')], i === 0); }); });

/* ---------- OEM detail ---------- */
dash.draw('dOem', sel => { const d = dash.data('oem_matrix'), s = dash.data('oem_detail_sum'); const list = d.status === 'ok' && d.data ? d.data.slice(1).map(o => o.oem) : [];
  const cur = s.status === 'ok' && s.data && s.data.length ? s.data[0].oem : '';
  sel.replaceChildren(...list.map(o => new Option(o, o))); if (cur && !list.includes(cur)) sel.append(new Option(cur, cur)); if (cur) sel.value = cur;
  sel.onchange = () => dash.setParams({ dOem: sel.value }); });
const dk = (name, f) => dash.draw(name, el => { const d = dash.data('oem_detail_sum'); if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = '—'; return; } f(el, d.data[0]); });
dk('dUnits', (el, r) => { el.textContent = EV.fmt(r.units); });
dk('dAll', (el, r) => { el.textContent = EV.fmt(r.all_oems); });
dk('dShare', (el, r) => { el.textContent = d3.format('.1f')(r.share); });
dk('dRank', (el, r) => { el.textContent = r.rank == null ? '—' : String(r.rank); });
dk('dOems', (el, r) => { el.textContent = EV.fmt(r.oems); });
dk('dBest', (el, r) => { el.textContent = r.best_period; });
dk('dBestU', (el, r) => { el.textContent = EV.fmt(r.best_units); });
dash.draw('dTake', el => { const s = dash.data('oem_detail_sum'), g = dash.data('regs'); if (s.status !== 'ok' || g.status !== 'ok' || !s.data || !s.data.length) { el.textContent = 'Loading…'; return; }
  const r = s.data[0], p = EV.tparams(g.data), want = dash.params().dOem; const ms = EV.months(g.data);
  if (!r.oem) { el.textContent = 'No ' + EV.seg.noun + ' were registered in ' + EV.regionName[p.region] + ' in this range.'; return; }
  let t = r.oem + ' registered ' + EV.fmt(r.units) + ' ' + EV.seg.noun + ' in ' + EV.regionName[p.region] + ' from ' + EV.mLabel(p.rFrom) + ' to ' + EV.mLabel(p.rTo) + ', ' + d3.format('.1f')(r.share) + '% of the market, ranked ' + r.rank + ' of ' + r.oems + ' OEMs.';
  if (want && want !== r.oem) t = want + ' has no registrations in this region and range, so the top OEM is shown. ' + t;
  if (p.rTo === ms[ms.length - 1]) t += ' ' + EV.mLabel(p.rTo) + ' is month-to-date.';
  el.textContent = t; });
dash.draw('dChart', el => { const d = dash.data('oem_detail'); if (d.status === 'loading') return; if (d.status === 'error') return failMsg(el, 'The chart');
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.replaceChildren(); return; }
  barChart(el, d.data, { height: 260, max: r => r.units, series: [{ value: r => r.units, color: dash.colors[0] }], label: (d.data[0].oem || 'OEM') + ' registrations by period',
    tip: r => [r.period, 'Units: ' + EV.fmt(r.units), 'Share: ' + d3.format('.1f')(r.share) + '%', 'Rank: ' + (r.rank == null ? '—' : r.rank)] }); });
dash.draw('dRows', tb => { const d = dash.data('oem_detail'); tb.replaceChildren();
  if (d.status === 'error') { const td = tb.insertRow().insertCell(); td.colSpan = 4; td.className = 'ev-err'; td.textContent = 'The table could not load.'; return; }
  if (d.status !== 'ok' || !d.data) return;
  d.data.slice().reverse().forEach(r => { const tr = tb.insertRow(); [r.period, r.units ? EV.fmt(r.units) : '–', d3.format('.1f')(r.share), r.rank == null ? '–' : String(r.rank)].forEach(t => { tr.insertCell().textContent = t; }); }); });
