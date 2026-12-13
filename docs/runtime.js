// Small runtime for the standalone dashboard: loads the data files, keeps the filter
// settings, recomputes the derived tables and redraws every [data-draw] element.
(function () {
  // Segment from the link: ?seg=ic | ev | all. Without one, the landing page shows.
  const SEG = (new URLSearchParams(location.search).get('seg') || '').toLowerCase();
  window.SEG = ['ic', 'ev', 'all'].includes(SEG) ? SEG : '';
  const inSeg = r => { const g = (r.seg || 'EV').toUpperCase(); return window.SEG === 'all' ? true : g === window.SEG.toUpperCase(); };
  const ds = { regs: { status: 'loading', data: [] }, pulls: { status: 'loading', data: [] }, status: { status: 'loading', data: [] } };
  const calcs = {}, draws = {}, onDataFns = [];
  let cache = {};
  let params = {};
  try { params = JSON.parse(localStorage.getItem('ev2w-params') || '{}') || {}; } catch (e) { params = {}; }

  function data(id) {
    if (ds[id]) return ds[id];
    const c = calcs[id];
    if (!c) return { status: 'missing', data: null };
    if (cache[id]) return cache[id];
    const ins = c.inputs.map(data);
    const bad = ins.find(x => x.status !== 'ok');
    if (bad) return { status: bad.status, data: null };
    let r;
    try { r = { status: 'ok', data: c.fn(...ins.map(x => x.data)) }; }
    catch (e) { console.error(id, e); r = { status: 'error', data: null, message: String(e) }; }
    cache[id] = r;
    return r;
  }
  function runDraw(name) {
    const fn = draws[name];
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach(el => {
      if (el.closest('[hidden]')) return;
      try { fn(el); } catch (e) { console.error(name, e); }
    });
  }
  let scheduled = false;
  function render() {
    scheduled = false;
    cache = {};
    onDataFns.forEach(f => { try { f(); } catch (e) { console.error(e); } });
    Object.keys(draws).forEach(runDraw);
  }
  function schedule() { if (!scheduled) { scheduled = true; requestAnimationFrame(render); } }

  window.dash = {
    data,
    calc: (id, c) => { calcs[id] = c; },
    draw: (name, fn) => { if (fn) { draws[name] = fn; schedule(); } else runDraw(name); },
    onData: f => { onDataFns.push(f); schedule(); },
    params: () => ({ ...params }),
    setParams: v => {
      for (const k in v) { if (v[k] == null || v[k] === '') delete params[k]; else params[k] = v[k]; }
      try { localStorage.setItem('ev2w-params', JSON.stringify(params)); } catch (e) {}
      schedule();
    },
    resetParams: () => { params = {}; try { localStorage.removeItem('ev2w-params'); } catch (e) {} schedule(); },
    setLink: id => { try { history.replaceState(null, '', '#' + id); } catch (e) {} schedule(); },
    colors: ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'],
  };

  const bust = '?t=' + Date.now();
  d3.csv('data/regs.csv' + bust).then(rows => { ds.regs = { status: 'ok', data: window.SEG ? rows.filter(inSeg) : [] }; schedule(); })
    .catch(e => { ds.regs = { status: 'error', data: [], message: String(e) }; schedule(); });
  d3.csv('data/pulls.csv' + bust).then(rows => { ds.pulls = { status: 'ok', data: rows }; schedule(); })
    .catch(e => { ds.pulls = { status: 'error', data: [], message: String(e) }; schedule(); });
  fetch('data/status.json' + bust).then(r => (r.ok ? r.json() : null))
    .then(j => { ds.status = { status: j ? 'ok' : 'missing', data: j ? [j] : [] }; schedule(); })
    .catch(() => { ds.status = { status: 'missing', data: [] }; schedule(); });

  let lastW = 0;
  new ResizeObserver(() => {
    const w = document.documentElement.clientWidth;
    if (w !== lastW) { lastW = w; schedule(); }
  }).observe(document.documentElement);
})();
