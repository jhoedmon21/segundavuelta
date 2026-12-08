/* Tablero Arequipa 2026: una sola hoja con filtrado cruzado.
   Datos en src/data.js (DATA, DIST_RAW, MAP_PATHS).
   El mapa 3D se carga aparte desde ./three.module.min.js. */
(() => {
  'use strict';

  /* ---------- Utilidades ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const NBSP = '\u00a0';
  const nbsp = (s) => String(s).replace(/ /g, NBSP);
  const num = (n) => nbsp(Math.round(n).toLocaleString('en-US').replace(/,/g, ' '));
  const dec = (n, d = 2) => Number(n).toFixed(d).replace('.', ',');
  const pct = (n) => dec(n, 2) + NBSP + '%';
  const sign = (n) => (n >= 0 ? '+' : '−');
  const signed = (n, d = 2) => sign(n) + dec(Math.abs(n), d);
  const signedVotes = (n) => sign(n) + num(Math.abs(n));
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const normText = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compact = (n) =>
    n >= 1e6 ? dec(n / 1e6, 1) + ' M'
    : n >= 1e4 ? dec(n / 1e3, 0) + ' mil'
    : n >= 1e3 ? dec(n / 1e3, 1) + ' mil'
    : String(Math.round(n));

  /* ---------- Datos derivados ---------- */
  const rows = DATA.provinces.map((p) => {
    const total = p.zegVotes + p.huiVotes;
    const zegPct = (p.zegVotes / total) * 100;
    return {
      ...p, total, zegPct, huiPct: 100 - zegPct,
      margin: p.zegVotes - p.huiVotes, marginPts: zegPct * 2 - 100,
      winner: p.zegVotes > p.huiVotes ? 'Zegarra' : 'Huisa'
    };
  });
  const byName = new Map(rows.map((r) => [r.name, r]));

  const region = rows.reduce((a, r) => { a.zeg += r.zegVotes; a.hui += r.huiVotes; return a; }, { zeg: 0, hui: 0 });
  region.total = region.zeg + region.hui;
  region.zegPct = (region.zeg / region.total) * 100;
  region.huiPct = 100 - region.zegPct;
  region.marginPts = region.zegPct - region.huiPct;
  region.margin = region.zeg - region.hui;

  const districts = DIST_RAW.map(([name, prov, cnt, tot, zeg, hui]) => {
    const total = zeg + hui;
    const zegPct = (zeg / total) * 100;
    return {
      name, prov, zegVotes: zeg, huiVotes: hui, total, zegPct, huiPct: 100 - zegPct,
      margin: zeg - hui, marginPts: zegPct - (100 - zegPct),
      actas: (cnt / tot) * 100, winner: zeg > hui ? 'Zegarra' : 'Huisa'
    };
  });

  const agg = new Map();
  rows.forEach((r) => agg.set(r.name, { list: [], won: 0 }));
  districts.forEach((d) => {
    const a = agg.get(d.prov);
    if (!a) return;
    a.list.push(d);
    if (d.winner === 'Zegarra') a.won++;
  });

  const wonDistricts = districts.filter((d) => d.winner === 'Zegarra').length;
  const wonProvinces = rows.filter((r) => r.winner === 'Zegarra').length;
  const provincesByPct = [...rows].sort((a, b) => b.zegPct - a.zegPct);
  const bestProv = provincesByPct[0];
  const tightProv = provincesByPct[provincesByPct.length - 1];
  const huisaDistricts = districts.filter((d) => d.winner === 'Huisa').sort((a, b) => b.total - a.total);
  const biggestHuisa = huisaDistricts[0] || null;

  // Concentración: tamaño relativo de los distritos sobre el total de votos válidos.
  const bySize = [...districts].sort((a, b) => b.total - a.total);
  const allVotes = bySize.reduce((s, d) => s + d.total, 0);
  const top5Share = (bySize.slice(0, 5).reduce((s, d) => s + d.total, 0) / allVotes) * 100;
  const restDistricts = bySize.slice(5);
  const restPct = (restDistricts.reduce((s, d) => s + d.zegVotes, 0) /
    restDistricts.reduce((s, d) => s + d.total, 0)) * 100;
  const hhi = bySize.reduce((s, d) => s + (d.total / allVotes) ** 2, 0);
  const effectiveDistricts = 1 / hhi;

  const extent = (list, f) => list.reduce((a, r) => {
    const v = f(r);
    return [Math.min(a[0], v), Math.max(a[1], v)];
  }, [Infinity, -Infinity]);
  const dom = {
    pct: extent(rows, (r) => r.zegPct),
    margin: extent(rows, (r) => r.marginPts),
    votes: extent(rows, (r) => r.total)
  };

  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  function ramp(value, domain, from, to) {
    const t = clamp((value - domain[0]) / ((domain[1] - domain[0]) || 1));
    const A = hex(from), B = hex(to);
    return `rgb(${A.map((x, i) => Math.round(x + (B[i] - x) * t)).join(',')})`;
  }

  /* ---------- Métricas del mapa ---------- */
  const METRICS = {
    pct: {
      key: 'pct', name: '% Zegarra',
      label: 'Zegarra sobre votos válidos',
      note: 'Altura y color según el % de Zegarra',
      domain: dom.pct,
      value: (r) => r.zegPct,
      color: (v) => ramp(v, dom.pct, '#F8DCD7', '#8B0F0F'),
      full: (v) => dec(v, 2) + NBSP + '%',
      short: (v) => dec(v, 1) + NBSP + '%',
      rank: (v) => dec(v, 1) + '<span class="u">%</span>',
      labelValue: (v) => dec(v, 1) + ' %',
      axis: (v) => dec(v, 1) + ' %',
      norm: (v) => clamp((v - dom.pct[0]) / (dom.pct[1] - dom.pct[0]))
    },
    margin: {
      key: 'margin', name: 'Ventaja',
      label: 'Ventaja de Zegarra sobre Huisa',
      note: 'Altura y color según la ventaja en puntos',
      domain: dom.margin,
      value: (r) => r.marginPts,
      color: (v) => ramp(v, dom.margin, '#F3E5CC', '#845614'),
      full: (v) => signed(v, 2) + ' pts',
      short: (v) => signed(v, 1),
      rank: (v) => signed(v, 1) + '<span class="u">pts</span>',
      labelValue: (v) => signed(v, 1),
      axis: (v) => signed(v, 1),
      norm: (v) => clamp((v - dom.margin[0]) / (dom.margin[1] - dom.margin[0]))
    },
    votes: {
      key: 'votes', name: 'Votos',
      label: 'Votos válidos por provincia',
      note: 'Volumen y altura según los votos válidos',
      domain: dom.votes,
      value: (r) => r.total,
      color: (v) => ramp(v, dom.votes, '#DDE4EC', '#3B4A5F'),
      full: (v) => num(v) + ' votos',
      short: (v) => compact(v),
      rank: (v) => num(v) + '<span class="u">votos</span>',
      labelValue: (v) => compact(v),
      axis: (v) => compact(v),
      norm: (v) => {
        const lo = Math.sqrt(dom.votes[0]), hi = Math.sqrt(dom.votes[1]);
        return clamp((Math.sqrt(v) - lo) / (hi - lo));
      }
    }
  };
  const depthFor = (r) => {
    const m = METRICS[state.metric];
    return 12 + m.norm(m.value(r)) * 78;
  };
  const metricColor = (r) => {
    const m = METRICS[state.metric];
    return m.color(m.value(r));
  };

  /* ---------- Estado ---------- */
  const state = {
    metric: 'pct',
    selected: 'all',
    hover: null,
    focus: null,
    d: { search: '', filter: 'all', sort: 'margin' }
  };
  const selectedRow = () => (state.selected === 'all' ? null : byName.get(state.selected));

  /* ---------- Referencias ---------- */
  const el = {
    slicer: $('#slicer-prov'), clear: $('#slicer-clear'), scope: $('#scope-note'),
    plate: $('#map-plate'), svg: $('#aqp-map'), paths: $('#map-paths'), labels: $('#map-labels'),
    mapNote: $('#map-note'), mapChip: $('#map-chip'), mapHint: $('#map-hint'),
    scale: $('#map-scale'), scaleLabel: $('#scale-label'),
    scaleMin: $('#scale-min'), scaleMid: $('#scale-mid'), scaleMax: $('#scale-max'),
    resultTitle: $('#t-result'), resultNote: $('#result-note'), resultBody: $('#result-body'), resultBack: $('#result-back'),
    rank: $('#prov-chart'), rankNote: $('#rank-note'), rankVal: $('#rank-val-label'),

    dcount: $('#dcount'), dsearch: $('#dsearch'), dfilter: $('#dfilter'), dsort: $('#dsort'),
    drows: $('#drows'), dfoot: $('#dfoot'), dempty: $('#dempty'),
    drawer: $('#drawer'), closeMethod: $('#close-method'), openMethod: $('#open-method'),
    metricSeg: $('#metric-seg'), viewSeg: $('#view-seg'),
    map3d: $('#map3d'), tip3d: $('#map3d-tip')
  };

  /* ---------- Indicadores ---------- */
  function setKpi(i, label, value, note) {
    const box = $('#kpi-' + i);
    if (!box) return;
    box.querySelector('.k-label').textContent = label;
    const v = box.querySelector('.k-value');
    if (v.textContent !== value) {
      v.textContent = value;
      if (!reduced) {
        v.classList.remove('pop');
        void v.offsetWidth;
        v.classList.add('pop');
      }
    }
    box.querySelector('.k-note').textContent = note;
  }

  function renderKpis() {
    const sel = selectedRow();
    if (!sel) {
      setKpi(0, 'Votos válidos', num(region.total), 'Zegarra + Huisa');
      setKpi(1, 'Distritos ganados', `${wonDistricts} / ${districts.length}`, `Huisa ganó ${districts.length - wonDistricts}`);
      setKpi(2, 'Provincias ganadas', `${wonProvinces} / ${rows.length}`,
        wonProvinces === rows.length ? 'Zegarra ganó en todas' : `Huisa ganó ${rows.length - wonProvinces}`);
      setKpi(3, 'Actas contabilizadas', '99,17 %', '4 159 de 4 194, 05:12 h');
      return;
    }
    const a = agg.get(sel.name);
    setKpi(0, 'Votos válidos', num(sel.total), `en ${sel.name}`);
    setKpi(1, 'Distritos ganados', `${a.won} / ${a.list.length}`, `Huisa ganó ${a.list.length - a.won}`);
    setKpi(2, 'Ventaja', signed(sel.marginPts, 1) + ' pts', `${num(Math.abs(sel.margin))} votos`);
    setKpi(3, 'Actas (provincia)', dec(sel.actas, 2) + ' %', 'corte ONPE 05:12 h');
  }

  function renderScope() {
    const sel = selectedRow();
    if (!sel) {
      el.scope.innerHTML = `<b>Región Arequipa</b>. ${rows.length} provincias, ${districts.length} distritos`;
    } else {
      const a = agg.get(sel.name);
      el.scope.innerHTML = `<b>${sel.name}</b>. ${a.list.length} distritos, ${num(sel.total)} votos válidos`;
    }
    el.clear.disabled = !sel;
    el.resultBack.hidden = !sel;
  }

  /* ---------- Resultado / ficha ---------- */
  function renderResult() {
    const sel = selectedRow();
    if (!sel) {
      el.resultTitle.innerHTML = '<span class="sec">01</span>Resultado regional';
      el.resultNote.textContent = 'Votos válidos al corte de las 05:12 h';
      const side = (value, initial, name, party, cls, votes) => `
        <div class="duel-side ${cls === 'hui' ? 'duel-side--hui' : ''}">
          <div class="cand">
            <span class="avatar" style="background:var(--${cls})" aria-hidden="true">${initial}</span>
            <div class="cand-id">
              <p class="cand-name">${name}</p>
              <p class="cand-party">${party}</p>
            </div>
          </div>
          <p class="hero ${cls === 'hui' ? 'hero--hui' : ''}">${pct(value)}</p>
          <p class="votes">${num(votes)} votos</p>
        </div>`;
      const origin = [...rows]
        .sort((a, b) => b.zegVotes - a.zegVotes)
        .map((r, i, all) => ({ name: r.name, share: (r.zegVotes / region.zeg) * 100, i, n: all.length }));
      const originBar = origin.map((o) =>
        `<span style="width:${o.share}%;--o:${(o.i / Math.max(1, o.n - 1)).toFixed(2)}" title="${o.name}: ${pct(o.share)}"></span>`
      ).join('');
      el.resultBody.innerHTML = `
        <div class="duel">
          ${side(region.zegPct, 'Z', 'Alfredo Zegarra', 'Fuerza Arequipeña', 'zeg', region.zeg)}
          <div class="duel-gap">
            <span class="gap-label">Ventaja</span>
            <span class="gap-value">${dec(region.marginPts, 2)}<i>pts</i></span>
            <span class="gap-sub">${num(region.margin)} votos</span>
          </div>
          ${side(region.huiPct, 'H', 'Huisa', 'Ahora Nación', 'hui', region.hui)}
        </div>
        <div class="split">
          <span class="z" style="flex-basis:${region.zegPct}%">Zegarra ${dec(region.zegPct, 2)} %</span>
          <span class="h" style="flex-basis:${region.huiPct}%">Huisa ${dec(region.huiPct, 2)} %</span>
        </div>
        <div class="origin">
          <div class="origin-head">
            <span class="mini-label">Origen del voto de Zegarra</span>
            <span class="mini-note">${num(region.zeg)} votos</span>
          </div>
          <div class="origin-bar" role="img" aria-label="Reparto del voto de Zegarra por provincia: ${origin.map((o) => `${o.name} ${pct(o.share)}`).join(', ')}">${originBar}</div>
          <p class="origin-foot"><b>${origin[0].name}</b> aporta el <b>${pct(origin[0].share)}</b> del voto de Zegarra; el resto de provincias, el <b>${pct(100 - origin[0].share)}</b>.</p>
        </div>
        <div class="conc-line">
          <span class="mini-label">Concentración del voto</span>
          <p>Los 5 distritos mayores reúnen <b>${pct(top5Share)}</b> del voto; sin ellos Zegarra cae a
          <b>${pct(restPct)}</b>. Equivale a <b>${dec(effectiveDistricts, 1)}</b> distritos del mismo tamaño.</p>
        </div>
        <div class="result-facts">
          <p><span class="fact-k">Mejor provincia</span><span class="fact-v"><b>${bestProv.name}</b> ${pct(bestProv.zegPct)}</span></p>
          <p><span class="fact-k">Más ajustada</span><span class="fact-v"><b>${tightProv.name}</b> ${pct(tightProv.zegPct)}</span></p>
          ${biggestHuisa ? `<p><span class="fact-k">Huisa en el distrito mayor</span><span class="fact-v"><b>${biggestHuisa.name}</b> ${num(biggestHuisa.total)}</span></p>` : ''}
        </div>`;
      return;
    }

    el.resultTitle.innerHTML = `<span class="sec">01</span>${sel.name}`;
    el.resultNote.textContent = `${sel.name}: corte provincial 05:12 h`;
    const a = agg.get(sel.name);
    const list = a.list;
    const top = list.reduce((x, d) => (d.zegPct > x.zegPct ? d : x), list[0]);
    const low = list.reduce((x, d) => (d.zegPct < x.zegPct ? d : x), list[0]);
    const delta = sel.zegPct - region.zegPct;
    const verdict = sel.winner === 'Zegarra'
      ? `Zegarra se impuso con <strong>${pct(sel.zegPct)}</strong>; Huisa alcanzó ${pct(sel.huiPct)}.`
      : `Huisa ganó con <strong>${pct(sel.huiPct)}</strong>; Zegarra alcanzó ${pct(sel.zegPct)}.`;

    const winnerPct = sel.winner === 'Huisa' ? sel.huiPct : sel.zegPct;
    const winnerVotes = sel.winner === 'Huisa' ? sel.huiVotes : sel.zegVotes;
    el.resultBody.innerHTML = `
      <div class="prov-top">
        <div>
          <p class="prov-winner">Ganó <b>${sel.winner}</b> <span>${sel.winner === 'Huisa' ? 'Ahora Nación' : 'Fuerza Arequipeña'}</span></p>
          <p class="hero ${sel.winner === 'Huisa' ? 'hero--hui' : ''}">${pct(winnerPct)}</p>
          <p class="votes">${num(winnerVotes)} votos de ${num(sel.total)} válidos</p>
        </div>
        <div class="prov-side">
          <span class="prov-delta ${delta < 0 ? 'down' : ''}">${signed(delta, 1)} pts Zegarra vs región</span>
          <span class="votes">Diferencia ${num(Math.abs(sel.margin))} votos</span>
        </div>
      </div>
      <div class="split split-thin">
        <span class="z" style="flex-basis:${sel.zegPct}%">Zegarra ${dec(sel.zegPct, 1)} %</span>
        <span class="h" style="flex-basis:${sel.huiPct}%">${dec(sel.huiPct, 1)} %</span>
      </div>
      <p class="verdict">${verdict}</p>
      <dl class="kv-grid">
        <div class="kv"><dt>Actas</dt><dd>${dec(sel.actas, 2)}<small>%</small></dd></div>
        <div class="kv"><dt>Peso en la región</dt><dd>${pct((sel.total / region.total) * 100)}</dd></div>
        <div class="kv"><dt>Distritos Zegarra</dt><dd>${a.won}<small>/ ${list.length}</small></dd></div>
        <div class="kv"><dt>Voto a Huisa</dt><dd>${pct(sel.huiPct)}</dd></div>
      </dl>
      <div class="prov-dist">
        <p class="sublabel">Distritos, corte 09:22 h</p>
        <p>Más zegarrista <b>${top.name}</b> (${pct(top.zegPct)}); menos <b>${low.name}</b> (${pct(low.zegPct)}).</p>
      </div>`;
  }

  /* ---------- Ranking ---------- */
  function renderRanking() {
    const m = METRICS[state.metric];
    const list = [...rows].sort((a, b) => m.value(b) - m.value(a));
    el.rank.innerHTML = list.map((r, i) => {
      const isSel = r.name === state.selected;
      return `<li>
        <button type="button" class="rank-row${isSel ? ' is-selected' : ''}" data-name="${r.name}"
          aria-pressed="${isSel}" title="${r.name}: ${m.full(m.value(r))}">
          <span class="rank-i">${String(i + 1).padStart(2, '0')}</span>
          <span class="rank-name">${r.name}</span>
          <span class="rank-value">${m.rank(m.value(r))}</span>
          <span class="rank-bar" aria-hidden="true">
            <span class="z" style="width:${r.zegPct}%"></span>
            <span class="h" style="width:${r.huiPct}%"></span>
            <span class="tick" style="left:${region.zegPct}%"></span>
          </span>
        </button>
      </li>`;
    }).join('');
    el.rankNote.textContent = `${m.name} por provincia, de mayor a menor`;
    if (el.rankVal) el.rankVal.textContent = m.name;
  }

  /* ---------- Tabla ---------- */
  function visibleDistricts() {
    const q = state.d.search;
    let list = districts.filter((d) => {
      if (state.selected !== 'all' && d.prov !== state.selected) return false;
      if (q && !normText(d.name).includes(q)) return false;
      if (state.d.filter === 'zeg-60' && d.zegPct <= 60) return false;
      if (state.d.filter === 'close' && Math.abs(d.marginPts) >= 10) return false;
      if (state.d.filter === 'hui' && d.winner !== 'Huisa') return false;

      return true;
    });
    if (state.d.sort === 'name') list = list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    else if (state.d.sort === 'votes') list = list.sort((a, b) => b.total - a.total);
    else list = list.sort((a, b) => b.margin - a.margin);
    return list;
  }

  function renderTable() {
    const list = visibleDistricts();
    el.dcount.textContent = `${list.length} de ${districts.length} distritos, corte 09:22 h`;
    el.dempty.hidden = list.length > 0;
    if (el.dsearch.value !== (state.d.searchRaw || '')) el.dsearch.value = state.d.searchRaw || '';
    el.dfilter.value = state.d.filter;
    el.dsort.value = state.d.sort;

    el.drows.innerHTML = list.map((d) => `
      <tr data-name="${d.name}" data-prov="${d.prov}" class="${state.focus === d.name ? 'is-selected' : ''}">
        <td><button type="button" class="dname" aria-label="Ver ${d.name} en el mapa">${d.name}<span class="cell-prov">${d.prov}</span></button></td>
        <td class="c-zeg ${d.winner === 'Zegarra' ? 'win' : 'lose'}" title="${num(d.zegVotes)} votos">${dec(d.zegPct, 1)} %</td>
        <td class="c-hui ${d.winner === 'Huisa' ? 'win' : 'lose'}" title="${num(d.huiVotes)} votos">${dec(d.huiPct, 1)} %</td>
        <td class="${d.margin >= 0 ? 'c-zeg' : 'c-hui'}" title="${num(d.margin)} votos">${signedVotes(d.margin)}</td>
        <td>${dec(d.actas, 1)} %</td>
      </tr>`).join('');

    const t = list.reduce((a, d) => ({ z: a.z + d.zegVotes, h: a.h + d.huiVotes }), { z: 0, h: 0 });
    const total = t.z + t.h;
    el.dfoot.innerHTML = total ? `<tr>
      <td>Subtotal, ${list.length}</td>
      <td class="c-zeg">${dec((t.z / total) * 100, 1)} %</td>
      <td class="c-hui">${dec((t.h / total) * 100, 1)} %</td>
      <td>${signedVotes(t.z - t.h)}</td>
      <td></td>
    </tr>` : '';


  }

  /* ---------- Mapa 2D, leyenda y etiquetas ---------- */
  function renderMap() {
    const m = METRICS[state.metric];
    const g = el.paths;
    if (!g.childElementCount) {
      const NS = 'http://www.w3.org/2000/svg';
      MAP_PATHS.forEach((p) => {
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', p.d);
        path.setAttribute('class', 'map-prov');
        path.dataset.prov = p.name;
        path.setAttribute('tabindex', '0');
        path.setAttribute('role', 'button');
        g.appendChild(path);
      });
    }
    $$('.map-prov', g).forEach((path) => {
      const r = byName.get(path.dataset.prov);
      if (!r) return;
      path.setAttribute('fill', m.color(m.value(r)));
      path.classList.toggle('is-selected', state.selected === r.name);
      path.classList.toggle('is-hover', state.hover === r.name);
      path.setAttribute('aria-label', `${r.name}: ${m.full(m.value(r))}. Activar para filtrar`);
      path.setAttribute('aria-pressed', String(state.selected === r.name));
    });

    el.labels.innerHTML = rows.map((r) => {
      const c = MAP_PATHS.find((p) => p.name === r.name) || { cx: 0, cy: 0 };
      return `<text class="map-label" data-cx="${c.cx}" data-cy="${c.cy}" x="${c.cx}" y="${c.cy - 2}" text-anchor="middle">${r.name}</text>
        <text class="map-val" data-cx="${c.cx}" data-cy="${c.cy}" x="${c.cx}" y="${c.cy + 14}" text-anchor="middle">${m.short(m.value(r))}</text>`;
    }).join('');

    const sel = selectedRow();
    el.mapChip.hidden = !sel;
    if (sel) el.mapChip.textContent = sel.name;
    el.mapNote.textContent = sel ? `${sel.name}: ${m.label.toLowerCase()}` : m.note;

    const [lo, hi] = m.domain;
    el.scale.style.background = 'linear-gradient(90deg,' +
      [0, 0.25, 0.5, 0.75, 1].map((t) => m.color(lo + t * (hi - lo))).join(',') + ')';
    el.scaleLabel.textContent = m.label;
    el.scaleMin.textContent = m.axis(lo);
    el.scaleMid.textContent = m.axis((lo + hi) / 2);
    el.scaleMax.textContent = m.axis(hi);

    fitMapLabels();
  }

  function fitMapLabels() {
    const rect = el.svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = Math.min(rect.width / 820, rect.height / 539);
    if (!scale) return;
    const narrow = rect.width < 520;
    const tiny = rect.width < 330;
    const namePx = tiny ? 10.5 : narrow ? 10 : 13;
    const valPx = narrow ? 10.5 : 14;
    // Desplazamientos en píxeles de pantalla para que los rótulos no se crucen
    // sobre las provincias pequeñas del norte y del centro.
    const nudge = {
      'La Unión': [0, -20],
      Condesuyos: [-24, 8],
      Castilla: [18, 18],
      Caylloma: [8, -8],
      Arequipa: [10, 2],
      'Camaná': [-8, 14],
      Islay: [16, 0],
      Caravelí: [-1, 1]
    };

    $$('.map-val', el.svg).forEach((t) => { t.style.display = tiny ? 'none' : ''; });
    $$('.map-label', el.svg).forEach((t) => {
      const [dx, dy] = nudge[t.textContent] || [0, 0];
      const x = +t.dataset.cx + dx / scale;
      const y = +t.dataset.cy + dy / scale;
      t.style.fontSize = (namePx / scale).toFixed(2) + 'px';
      t.style.strokeWidth = (2.4 / scale).toFixed(2);
      t.setAttribute('x', x.toFixed(1));
      t.setAttribute('y', (y - (namePx / scale) * 0.2).toFixed(1));
      t.dataset.basex = x.toFixed(1);
      t.dataset.basey = (y - (namePx / scale) * 0.2).toFixed(1);
    });
    $$('.map-val', el.svg).forEach((t) => {
      const name = t.previousElementSibling;
      const x = name && name.dataset.basex ? +name.dataset.basex : +t.dataset.cx;
      const baseY = name && name.dataset.basey ? +name.dataset.basey : +t.dataset.cy;
      t.style.fontSize = (valPx / scale).toFixed(2) + 'px';
      t.style.strokeWidth = (2.8 / scale).toFixed(2);
      t.setAttribute('x', x.toFixed(1));
      t.setAttribute('y', (baseY + (valPx / scale) * 1.32).toFixed(1));
    });
    $$('.map-prov', el.svg).forEach((p) => p.setAttribute('stroke-width', (1.4 / scale).toFixed(2)));
  }

  let resizeTimer;
  let lastWidth = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitMapLabels, 140);
    // Al pasar de escritorio a móvil se vuelve a la vista 2D (el 3D queda a un clic).
    if (lastWidth >= 1000 && innerWidth < 1000 && view === '3d') setView('2d');
    lastWidth = innerWidth;
  });

  /* ---------- Selección y hover ---------- */
  function setHover(name) {
    if (state.hover === name) return;
    state.hover = name;
    $$('.rank-row', el.rank).forEach((b) => b.classList.toggle('is-hover', b.dataset.name === name));
    $$('.map-prov', el.paths).forEach((p) => p.classList.toggle('is-hover', p.dataset.prov === name));
    if (threeApi) threeApi.hover(name);
  }

  function setProvince(value, opts = {}) {
    const next = value === 'all' ? 'all' : value;
    if (next !== 'all' && !byName.has(next)) return;
    if (opts.toggle && next === state.selected) state.selected = 'all';
    else state.selected = next;
    if (state.selected === 'all') state.focus = null;
    state.hover = null;
    renderAll();
  }

  function setMetric(key) {
    if (!METRICS[key]) return;
    state.metric = key;
    $$('button[data-metric]', el.metricSeg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.metric === key)));
    renderMap();
    renderRanking();
    if (threeApi) threeApi.metric();
  }

  function renderAll() {
    renderScope();
    renderKpis();
    renderResult();
    renderRanking();
    renderTable();
    renderMap();
    el.slicer.value = state.selected === 'all' ? 'all' : state.selected;
    if (threeApi) {
      threeApi.select(state.selected);
      threeApi.hover(state.hover);
    }
  }

  /* ---------- Mapa 3D (Three.js) ---------- */
  function pathToPoints(d) {
    const toks = String(d).match(/[MLZ]|-?\d*\.?\d+/g) || [];
    const polys = [];
    let cur = null;
    for (let i = 0; i < toks.length;) {
      const t = toks[i];
      if (t === 'M') { cur = [[+toks[i + 1], +toks[i + 2]]]; polys.push(cur); i += 3; }
      else if (t === 'L') { if (cur) cur.push([+toks[i + 1], +toks[i + 2]]); i += 3; }
      else i += 1;
    }
    return polys.reduce((a, b) => (b.length > a.length ? b : a), []);
  }

  function polygonCentroid(pts) {
    let a = 0, x = 0, y = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      const f = x1 * y2 - x2 * y1;
      a += f; x += (x1 + x2) * f; y += (y1 + y2) * f;
    }
    a *= 0.5;
    if (Math.abs(a) < 1e-6) {
      const avg = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
      return avg;
    }
    return [x / (6 * a), y / (6 * a)];
  }

  let threeApi = null;
  let threePromise = null;
  let view = '2d';

  function noteText() {
    const m = METRICS[state.metric];
    return state.selected === 'all' ? m.note : `${state.selected}: ${m.label.toLowerCase()}`;
  }

  async function build3D() {
    const THREE = await import('./three.module.min.js');
    const box = el.map3d;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.domElement.setAttribute('aria-hidden', 'true');
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1.6, 1, 20000);
    const group = new THREE.Group();
    group.rotation.x = -Math.PI / 2;
    scene.add(group);

    const shapes = MAP_PATHS.map((p) => ({ name: p.name, pts: pathToPoints(p.d) })).filter((s) => s.pts.length > 2);
    const xs = shapes.flatMap((s) => s.pts.map((p) => p[0]));
    const ys = shapes.flatMap((s) => s.pts.map((p) => p[1]));
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;

    const meshes = [];
    const labels = [];
    const metric0 = METRICS[state.metric];

    shapes.forEach((s) => {
      const r = byName.get(s.name);
      if (!r) return;
      const [px, py] = polygonCentroid(s.pts);
      const shape = new THREE.Shape(s.pts.map(([x, y]) => new THREE.Vector2(x - cx, -(y - cy))));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 1 });
      const color = new THREE.Color(metric0.color(metric0.value(r)));
      const mat = new THREE.MeshStandardMaterial({
        color: color.clone(), roughness: .78, metalness: .05, emissive: 0x000000, emissiveIntensity: 0
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = {
        name: s.name,
        targetDepth: depthFor(r),
        color: color.clone(),
        liftTarget: 0,
        glowTarget: 0,
        emissive: new THREE.Color(0xA31616)
      };
      const line = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(s.pts.map(([x, y]) => new THREE.Vector3(x - cx, -(y - cy), 1.002))),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85 })
      );
      line.raycast = () => {};
      mesh.add(line);
      const anchor = new THREE.Object3D();
      anchor.position.set(px - cx, -(py - cy), 1);
      mesh.add(anchor);
      mesh.scale.z = reduced ? mesh.userData.targetDepth : 0.02;
      meshes.push(mesh);
      group.add(mesh);

      const label = document.createElement('span');
      label.className = 'lbl3d';
      label.innerHTML = `<b>${s.name}</b><i>${metric0.labelValue(metric0.value(r))}</i>`;
      box.appendChild(label);
      labels.push({ el: label, anchor, mesh, votes: r.total });
    });

    scene.add(new THREE.HemisphereLight(0xffffff, 0xB9C8D8, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 1.65);
    key.position.set(-260, 640, 320);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, .6);
    fill.position.set(420, 240, -320);
    scene.add(fill);

    const cam = { theta: -0.3, phi: 0.98, radius: 900, base: 900 };
    const lookAt = new THREE.Vector3(0, 22, 0);
    function place() {
      camera.position.set(
        cam.radius * Math.sin(cam.phi) * Math.sin(cam.theta),
        cam.radius * Math.cos(cam.phi),
        cam.radius * Math.sin(cam.phi) * Math.cos(cam.theta)
      );
      camera.lookAt(lookAt);
    }
    function fit() {
      const w = Math.max(80, box.clientWidth);
      const h = Math.max(80, box.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const half = Math.tan((camera.fov * Math.PI / 180) / 2);
      // Extensión aparente del mapa al inclinarlo: ancho 820, fondo 515 y altura máxima 56.
      const projectedH = 515 * Math.cos(cam.phi) + 92 * Math.sin(cam.phi) + 18;
      const dV = projectedH / (2 * half);
      const dH = 810 / (2 * half * camera.aspect);
      cam.base = Math.max(dV, dH);
      labels.forEach((l) => { delete l.el.dataset.w; });
      if (!cam.touched) cam.radius = cam.base;
      place();
    }

    let selectedName = state.selected;
    let hoveredName = state.hover;
    let intro = { t: reduced ? 1 : 0, from: -0.62, to: -0.3 };

    function paint() {
      meshes.forEach((mesh) => {
        const sel = mesh.userData.name === selectedName;
        const hov = mesh.userData.name === hoveredName;
        mesh.userData.liftTarget = sel ? 8 : hov ? 3.5 : 0;
        mesh.userData.glowTarget = sel ? .8 : hov ? .45 : 0;
        mesh.userData.emissive.set(sel ? 0xA31616 : 0xE8918B);
      });
      labels.forEach((l) => {
        l.el.classList.toggle('is-selected', l.mesh.userData.name === selectedName);
        l.el.classList.toggle('is-hover', l.mesh.userData.name === hoveredName);
      });
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const world = new THREE.Vector3();

    function pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(meshes, false)[0];
      return hit ? hit.object : null;
    }

    const canvas = renderer.domElement;
    let dragging = false, moved = 0, lastX = 0, lastY = 0;

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY;
      cam.touched = true; intro.t = 1;
      canvas.classList.add('is-dragging');
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!running) start();
      if (dragging) {
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        cam.theta -= dx * 0.006;
        cam.phi = clamp(cam.phi - dy * 0.004, 0.3, 1.32);
        place();
        return;
      }
      const hit = pick(e.clientX, e.clientY);
      const name = hit ? hit.userData.name : null;
      if (name !== hoveredName) {
        hoveredName = name;
        paint();
        if (threeApi) threeApi.hover(name);
      }
      if (hit) {
        const r = byName.get(name);
        const rect = box.getBoundingClientRect();
        const m = METRICS[state.metric];
        el.tip3d.innerHTML = `<b>${r.name}</b>: ${m.full(m.value(r))}`;
        el.tip3d.style.left = (e.clientX - rect.left) + 'px';
        el.tip3d.style.top = (e.clientY - rect.top) + 'px';
        el.tip3d.hidden = false;
        canvas.style.cursor = 'pointer';
      } else {
        el.tip3d.hidden = true;
        canvas.style.cursor = '';
      }
    });
    canvas.addEventListener('pointerup', (e) => {
      dragging = false;
      canvas.classList.remove('is-dragging');
      if (moved < 7) {
        const hit = pick(e.clientX, e.clientY);
        if (hit) { el.tip3d.hidden = true; setProvince(hit.userData.name, { toggle: true }); }
      }
    });
    canvas.addEventListener('pointerleave', () => {
      hoveredName = null; paint();
      if (threeApi) threeApi.hover(null);
      el.tip3d.hidden = true;
      canvas.style.cursor = '';
      dragging = false;
      canvas.classList.remove('is-dragging');
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      cam.touched = true; intro.t = 1;
      cam.radius = clamp(cam.radius * (1 + e.deltaY * 0.0012), cam.base * 0.55, cam.base * 1.9);
      place();
    }, { passive: false });
    canvas.addEventListener('dblclick', () => {
      intro.t = 1; cam.theta = -0.3; cam.phi = 0.98; cam.touched = false;
      cam.radius = cam.base; place();
    });

    let running = false, raf = 0, lastT = 0;

    // Separación fina de los rótulos 3D; el anticolisión oculta el resto.
    const LABEL_3D = {
      'La Unión': [-54, -10],
      Condesuyos: [-30, 8],
      Castilla: [14, 10],
      Caylloma: [10, -2],
      Arequipa: [8, 0],
      'Camaná': [-8, 4],
      Islay: [8, 0]
    };

    function drawLabels() {
      const w = box.clientWidth, h = box.clientHeight;
      const items = labels.map((l) => {
        l.anchor.getWorldPosition(world);
        const v = world.clone().project(camera);
        const nudge = LABEL_3D[l.mesh.userData.name] || [0, 0];
        return {
          l,
          x: (v.x * .5 + .5) * w + nudge[0],
          y: (-v.y * .5 + .5) * h + nudge[1],
          z: v.z,
          priority: (l.mesh.userData.name === selectedName ? 2 : l.mesh.userData.name === hoveredName ? 1 : 0) * 1e9 + l.votes
        };
      }).sort((a, b) => b.priority - a.priority);

      const placed = [];
      items.forEach((it) => {
        const el2 = it.l.el;
        if (!el2.dataset.w) el2.dataset.w = Math.ceil(el2.getBoundingClientRect().width) || 62;
        const bw = +el2.dataset.w, bh = 22;
        let show = it.z < 1 && it.x > -bw && it.x < w + bw && it.y > -6 && it.y < h + 10;
        if (show) {
          const boxRect = [it.x - bw / 2 - 1, it.y - bh - 1, it.x + bw / 2 + 1, it.y + 1];
          show = !placed.some((p) => boxRect[0] < p[2] && boxRect[2] > p[0] && boxRect[1] < p[3] && boxRect[3] > p[1]);
          if (show) placed.push(boxRect);
        }
        el2.style.opacity = show ? '1' : '0';
        el2.style.visibility = show ? 'visible' : 'hidden';
        if (show) el2.style.transform = `translate(-50%, -100%) translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px)`;
      });
    }

    function frame(t) {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const dt = lastT ? Math.min(64, t - lastT) : 16;
      lastT = t;
      const k = reduced ? 1 : Math.min(1, dt / 150);

      meshes.forEach((mesh) => {
        mesh.scale.z += (mesh.userData.targetDepth - mesh.scale.z) * k;
        mesh.position.z += (mesh.userData.liftTarget - mesh.position.z) * k;
        mesh.material.color.lerp(mesh.userData.color, k);
        mesh.material.emissiveIntensity += (mesh.userData.glowTarget - mesh.material.emissiveIntensity) * k;
        if (mesh.material.emissiveIntensity > .005) mesh.material.emissive.copy(mesh.userData.emissive);
      });

      if (intro.t < 1) {
        intro.t = Math.min(1, intro.t + dt / 1100);
        const e = 1 - Math.pow(1 - intro.t, 3);
        cam.theta = intro.from + (intro.to - intro.from) * e;
        cam.radius = cam.base * (1.12 - 0.12 * e);
        place();
      }

      renderer.render(scene, camera);
      drawLabels();
    }

    function start() {
      if (running || view !== '3d') return;
      running = true; lastT = 0;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    fit();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => labels.forEach((l) => { delete l.el.dataset.w; }));
    }
    // Hook de depuración: permite inspeccionar la escena desde la consola.
    window.__map3d = { THREE, scene, camera, meshes, labels, renderer, cam, place };
    if (!reduced) { cam.theta = intro.from; cam.radius = cam.base * 1.12; place(); }
    paint();
    if ('ResizeObserver' in window) new ResizeObserver(() => fit()).observe(box);
    else addEventListener('resize', fit);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((entry) => { if (entry.isIntersecting && view === '3d') start(); else stop(); });
      }, { threshold: .04 }).observe(el.plate);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop(); else if (view === '3d') start();
    });

    start();

    return {
      start, stop,
      select(name) { selectedName = name; paint(); },
      hover(name) { hoveredName = name; paint(); },
      metric() {
        const m = METRICS[state.metric];
        meshes.forEach((mesh) => {
          const r = byName.get(mesh.userData.name);
          mesh.userData.targetDepth = depthFor(r);
          mesh.userData.color.set(metricColor(r));
        });
        labels.forEach((l) => {
          const r = byName.get(l.mesh.userData.name);
          l.el.querySelector('i').textContent = m.labelValue(m.value(r));
          delete l.el.dataset.w;
        });
        start();
      },
      fit
    };
  }

  function ensure3D() {
    if (!threePromise) {
      threePromise = build3D().then((api) => {
        threeApi = api;
        api.select(state.selected);
        api.hover(state.hover);
        return api;
      }).catch((err) => {
        console.warn('Mapa 3D no disponible, se usa la vista 2D.', err);
        threePromise = null;
        threeApi = null;
        setView('2d');
        return null;
      });
    }
    return threePromise;
  }

  function setView(next) {
    view = next;
    $$('button[data-view]', el.viewSeg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === next)));
    el.plate.classList.toggle('is-3d', next === '3d');
    el.mapHint.textContent = next === '3d' ? 'Arrastra para girar; rueda para acercar; doble clic reinicia' : '';
    el.mapNote.textContent = noteText();
    if (next === '3d') {
      ensure3D().then((api) => { if (api) api.start(); });
    } else {
      if (threeApi) threeApi.stop();
      requestAnimationFrame(fitMapLabels);
    }
  }

  /* ---------- Eventos ---------- */
  function bind() {
    rows
      .map((r) => r.name)
      .sort((a, b) => a.localeCompare(b, 'es'))
      .forEach((name) => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        el.slicer.appendChild(opt);
      });

    el.slicer.addEventListener('change', (e) => setProvince(e.target.value));
    el.clear.addEventListener('click', () => setProvince('all'));
    el.resultBack.addEventListener('click', () => setProvince('all'));
    el.mapChip.addEventListener('click', () => setProvince('all'));

    el.metricSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-metric]');
      if (b) setMetric(b.dataset.metric);
    });
    el.viewSeg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-view]');
      if (b) setView(b.dataset.view);
    });

    el.paths.addEventListener('pointerover', (e) => {
      const p = e.target.closest('.map-prov');
      if (p) setHover(p.dataset.prov);
    });
    el.paths.addEventListener('pointerout', (e) => {
      const p = e.target.closest('.map-prov');
      if (p && !p.contains(e.relatedTarget)) setHover(null);
    });
    el.paths.addEventListener('click', (e) => {
      const p = e.target.closest('.map-prov');
      if (p) setProvince(p.dataset.prov, { toggle: true });
    });
    el.paths.addEventListener('keydown', (e) => {
      const p = e.target.closest('.map-prov');
      if (p && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        setProvince(p.dataset.prov, { toggle: true });
      }
    });

    el.rank.addEventListener('click', (e) => {
      const b = e.target.closest('.rank-row');
      if (b) setProvince(b.dataset.name, { toggle: true });
    });
    el.rank.addEventListener('pointerover', (e) => {
      const b = e.target.closest('.rank-row');
      if (b) setHover(b.dataset.name);
    });
    el.rank.addEventListener('pointerout', (e) => {
      const b = e.target.closest('.rank-row');
      if (b && !b.contains(e.relatedTarget)) setHover(null);
    });
    el.rank.addEventListener('focusin', (e) => {
      const b = e.target.closest('.rank-row');
      if (b) setHover(b.dataset.name);
    });
    el.rank.addEventListener('focusout', () => setHover(null));

    el.dsearch.addEventListener('input', (e) => {
      state.d.search = normText(e.target.value.trim());
      state.d.searchRaw = e.target.value;
      renderTable();
    });
    el.dfilter.addEventListener('change', (e) => {
      state.d.filter = e.target.value;
      renderTable();
    });
    el.dsort.addEventListener('change', (e) => {
      state.d.sort = e.target.value;
      renderTable();
    });
    el.drows.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-prov]');
      if (!tr) return;
      state.focus = tr.dataset.name;
      setProvince(tr.dataset.prov);
    });
    el.drows.addEventListener('pointerover', (e) => {
      const tr = e.target.closest('tr[data-prov]');
      if (tr) setHover(tr.dataset.prov);
    });
    el.drows.addEventListener('pointerleave', () => setHover(null));

    $('#csv-prov').addEventListener('click', () => {
      downloadCSV('arequipa-2026-provincias.csv',
        'provincia;zegarra_votos;zegarra_pct;huisa_votos;huisa_pct;ventaja;actas_pct',
        [...rows].sort((a, b) => b.zegPct - a.zegPct).map((r) => [
          r.name, r.zegVotes, dec(r.zegPct, 1), r.huiVotes, dec(r.huiPct, 1), r.margin, dec(r.actas, 2)
        ].join(';')));
    });
    $('#csv-dist').addEventListener('click', () => {
      downloadCSV('arequipa-2026-distritos.csv',
        'distrito;provincia;zegarra_votos;zegarra_pct;huisa_votos;huisa_pct;ventaja;actas_pct;ganador',
        visibleDistricts().map((d) => [
          d.name, d.prov, d.zegVotes, dec(d.zegPct, 1), d.huiVotes, dec(d.huiPct, 1), d.margin, dec(d.actas, 2), d.winner
        ].join(';')));
    });

    el.openMethod.addEventListener('click', openDrawer);
    el.closeMethod.addEventListener('click', closeDrawer);
    el.drawer.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeDrawer();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !el.drawer.hidden) closeDrawer();
    });
  }

  let lastFocus = null;
  function openDrawer() {
    lastFocus = document.activeElement;
    el.drawer.hidden = false;
    document.body.classList.add('is-locked');
    el.closeMethod.focus();
  }
  function closeDrawer() {
    el.drawer.hidden = true;
    document.body.classList.remove('is-locked');
    if (lastFocus) lastFocus.focus();
  }

  function downloadCSV(filename, header, lines) {
    const csv = '\ufeff' + [header, ...lines].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- Arranque ---------- */
  renderAll();
  bind();
  setView(matchMedia('(min-width: 1000px)').matches ? '3d' : '2d');
})();
