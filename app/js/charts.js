// ImmunePlate — dependency-free accessible SVG charts.
// Every chart: role="img" + aria-label summary + optional data table fallback.
// Palette: Okabe–Ito (colour-blind safe).
import { esc, fmtDate, round, mean } from './util.js';
import { rolling } from './analytics.js';

export const C = { teal: '#0f766e', blue: '#0072B2', orange: '#E69F00', vermillion: '#D55E00', sky: '#56B4E9', green: '#009E73', purple: '#CC79A7', yellow: '#F0E442', grey: '#6b7280', ink: '#1f2937' };
const PHASE_FILL = ['#f3f4f6', '#ecfdf5', '#eff6ff', '#fef3c7', '#fce7f3', '#ede9fe'];

function table(headers, rows, caption) {
  return `<details class="chart-table"><summary>View data as table</summary><div class="table-wrap"><table><caption>${esc(caption)}</caption><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}

// Main N-of-1 timeline: adherence bars (0–100, bottom band), outcome line + 7-day mean,
// exposure markers, flare markers, phase shading.
export function timeline({ S, outcome, outcomeLabel, outcomeMax = 10, exposure, exposureLabel, title, height = 300, days }) {
  const W = 860, H = height, padL = 44, padR = 16, padT = 26, padB = 64;
  const n = S.n; const start = days ? Math.max(0, n - days) : 0; const N = n - start;
  const x = i => padL + ((i - start + 0.5) / N) * (W - padL - padR);
  const plotH = H - padT - padB; const bandTop = H - padB + 8; const bandH = 30;
  const Y = S.outcomes[outcome] || S[outcome];
  const disp = outcome === 'disease' && S.diseaseDisplay ? S.diseaseDisplay : Y;
  const maxV = Math.max(outcomeMax, ...disp.filter(v => v != null));
  const y = v => padT + plotH - (v / maxV) * plotH;
  const sm = rolling(disp, 7);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t-${outcome}" class="chart" preserveAspectRatio="xMidYMid meet">`;
  // phases
  let lastPh = null, phStart = start, phIdx = 0; const phases = [];
  for (let i = start; i <= n; i++) {
    const ph = i < n ? S.phase[i] : null;
    if (i === n || (lastPh && ph.label !== lastPh.label)) { phases.push({ label: lastPh.label, a: phStart, b: i - 1 }); phStart = i; }
    lastPh = ph || lastPh;
  }
  phases.forEach((p, k) => {
    phIdx = k;
    const x0 = x(p.a) - (W - padL - padR) / N / 2, x1 = x(p.b) + (W - padL - padR) / N / 2;
    s += `<rect x="${x0}" y="${padT}" width="${x1 - x0}" height="${plotH}" fill="${PHASE_FILL[k % PHASE_FILL.length]}"/>`;
    if (x1 - x0 > 60) s += `<text x="${x0 + 6}" y="${padT + 14}" class="ph-label">${esc(p.label)}</text>`;
  });
  // grid + axis
  for (let g = 0; g <= 4; g++) { const v = (maxV / 4) * g; s += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${padL - 6}" y="${y(v) + 4}" class="axis" text-anchor="end">${round(v, 0)}</text>`; }
  // flares
  for (let i = start; i < n; i++) if (S.flare[i]) s += `<rect x="${x(i) - 3}" y="${padT}" width="6" height="${plotH}" fill="${C.vermillion}" opacity="0.13"/>`;
  // raw outcome line (thin) & points
  const path = (arr, cls) => { let d = '', pen = false; for (let i = start; i < n; i++) { const v = arr[i]; if (v == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; } return `<path d="${d}" class="${cls}"/>`; };
  s += path(disp, 'line-raw');
  s += path(sm, 'line-smooth');
  // exposure markers
  if (exposure && S.exposures[exposure]) for (let i = start; i < n; i++) if (S.exposures[exposure][i]) s += `<circle cx="${x(i)}" cy="${padT + plotH - 6}" r="4.5" fill="${C.orange}" stroke="#fff" stroke-width="1.2"><title>${esc(exposureLabel)} · ${fmtDate(S.dates[i])}</title></circle>`;
  // adherence band
  s += `<text x="${padL - 6}" y="${bandTop + bandH / 2 + 4}" class="axis" text-anchor="end">Diet</text>`;
  const bw = Math.max(1.5, (W - padL - padR) / N - 1.5);
  for (let i = start; i < n; i++) {
    const a = S.adherence[i]; if (a == null) continue;
    const h = (a / 100) * bandH; const col = a >= 80 ? C.green : a >= 50 ? C.yellow : C.vermillion;
    s += `<rect x="${x(i) - bw / 2}" y="${bandTop + bandH - h}" width="${bw}" height="${h}" fill="${col}" opacity="0.85"><title>${fmtDate(S.dates[i])}: adherence ${a}%</title></rect>`;
  }
  // x labels
  const step = Math.ceil(N / 6);
  for (let i = start; i < n; i += step) s += `<text x="${x(i)}" y="${H - 8}" class="axis" text-anchor="middle">${fmtDate(S.dates[i])}</text>`;
  s += `</svg>`;
  const valid = disp.slice(start).filter(v => v != null);
  const summary = `${title || outcomeLabel} over ${N} days. Mean ${round(mean(valid), 1)}, first-week mean ${round(mean(disp.slice(start, start + 7)), 1)}, last-week mean ${round(mean(disp.slice(-7)), 1)}. Mean diet adherence ${round(mean(S.adherence.slice(start)), 0)}%.${exposure ? ` Orange dots mark days with ${exposureLabel}.` : ''}`;
  const legend = `<ul class="legend" aria-hidden="true"><li><span class="sw" style="background:${C.blue}"></span>${esc(outcomeLabel)} (daily)</li><li><span class="sw" style="background:${C.teal}"></span>7-day mean</li>${exposure ? `<li><span class="sw dot" style="background:${C.orange}"></span>${esc(exposureLabel)}</li>` : ''}<li><span class="sw" style="background:${C.green}"></span>Diet adherence</li><li><span class="sw" style="background:${C.vermillion};opacity:.35"></span>Flare day</li></ul>`;
  const rows = []; for (let i = start; i < n; i++) rows.push([S.dates[i], round(disp[i], 1), S.adherence[i], exposure ? (S.exposures[exposure][i] ? 'yes' : S.exposures[exposure][i] === 0 ? 'no' : '') : '', S.flare[i] ? 'flare' : '']);
  return `<figure class="figure"><figcaption id="t-${outcome}" class="sr-only">${esc(summary)}</figcaption>${s.replace('aria-labelledby', 'aria-label="' + esc(summary) + '" data-x')}${legend}${table(['Date', outcomeLabel, 'Adherence %', exposureLabel || 'Exposure', 'Flare'], rows, summary)}</figure>`;
}

export function lagProfileChart(profile, exposureLabel, outcomeLabel) {
  const W = 420, H = 200, padL = 40, padR = 10, padT = 18, padB = 34;
  const vals = profile.map(p => p.effect ?? 0);
  const m = Math.max(0.5, ...vals.map(Math.abs));
  const bw = (W - padL - padR) / profile.length;
  const y0 = padT + (H - padT - padB) / 2;
  const sc = v => (v / m) * ((H - padT - padB) / 2);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(`Lag profile: adjusted change in ${outcomeLabel} on each day after ${exposureLabel}. ` + profile.map(p => `day ${p.lag}: ${p.effect == null ? 'n/a' : round(p.effect, 2)}`).join(', '))}">`;
  s += `<line x1="${padL}" x2="${W - padR}" y1="${y0}" y2="${y0}" stroke="#9ca3af"/>`;
  [m, -m].forEach(v => { s += `<text x="${padL - 6}" y="${y0 - sc(v) + 4}" class="axis" text-anchor="end">${v > 0 ? '+' : ''}${round(v, 1)}</text>`; });
  profile.forEach((p, i) => {
    const v = p.effect ?? 0; const h = sc(v);
    const sig = p.p != null && p.p < 0.05;
    s += `<rect x="${padL + i * bw + 6}" y="${v >= 0 ? y0 - h : y0}" width="${bw - 12}" height="${Math.abs(h)}" fill="${v >= 0 ? C.vermillion : C.blue}" opacity="${sig ? 0.95 : 0.4}"><title>Day +${p.lag}: ${round(v, 2)} (p=${p.p == null ? 'n/a' : round(p.p, 3)})</title></rect>`;
    s += `<text x="${padL + i * bw + bw / 2}" y="${H - 14}" class="axis" text-anchor="middle">${p.lag === 0 ? 'same day' : '+' + p.lag + 'd'}</text>`;
  });
  s += `<text x="${padL}" y="12" class="axis">Solid bars: p &lt; 0.05</text></svg>`;
  return `<figure class="figure">${s}${table(['Days after exposure', 'Adjusted effect', 'p'], profile.map(p => [p.lag, round(p.effect, 2), round(p.p, 3)]), 'Lag profile')}</figure>`;
}

export function heatmap(matrix, outcomes, exposures, labels) {
  const cell = 46, padL = 150, padT = 70;
  const W = padL + cell * outcomes.length + 10, H = padT + cell * exposures.length + 10;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart heat" role="img" aria-label="Heatmap of adjusted standardized effects for each food or behaviour (rows) on each symptom (columns). Red = worse, blue = better; ★ marks strong signals after false-discovery correction.">`;
  outcomes.forEach((o, j) => { s += `<text transform="translate(${padL + j * cell + cell / 2},${padT - 8}) rotate(-35)" class="axis">${esc(labels.outcome(o))}</text>`; });
  exposures.forEach((e, i) => {
    s += `<text x="${padL - 8}" y="${padT + i * cell + cell / 2 + 4}" class="axis" text-anchor="end">${esc(labels.exposure(e))}</text>`;
    outcomes.forEach((o, j) => {
      const r = matrix[o]?.[e]; const d = r?.d;
      let fill = '#f3f4f6';
      if (d != null) { const a = Math.min(1, Math.abs(d) / 1.5); fill = d > 0 ? `rgba(213,94,0,${0.12 + 0.8 * a})` : `rgba(0,114,178,${0.12 + 0.8 * a})`; }
      s += `<rect x="${padL + j * cell + 2}" y="${padT + i * cell + 2}" width="${cell - 4}" height="${cell - 4}" rx="6" fill="${fill}"><title>${esc(labels.exposure(e))} → ${esc(labels.outcome(o))}: d=${d == null ? 'n/a' : round(d, 2)}, q=${r?.q == null ? 'n/a' : round(r.q, 3)}</title></rect>`;
      if (r?.tier?.id === 'strong') s += `<text x="${padL + j * cell + cell / 2}" y="${padT + i * cell + cell / 2 + 6}" text-anchor="middle" class="star">★</text>`;
      else if (r?.tier?.id === 'emerging') s += `<text x="${padL + j * cell + cell / 2}" y="${padT + i * cell + cell / 2 + 5}" text-anchor="middle" class="axis">•</text>`;
    });
  });
  s += '</svg>';
  return `<figure class="figure">${s}</figure>`;
}

export function labChart(series, b, startDate, nDays) {
  const W = 380, H = 180, padL = 40, padR = 12, padT = 28, padB = 28;
  if (!series.length) return '';
  const numeric = series.filter(p => typeof p.value === 'number');
  if (!numeric.length) return `<div class="lab-titer">${series.map(p => `<span>${fmtDate(p.date)}: <strong>${esc(p.value)}</strong></span>`).join(' · ')}</div>`;
  const vals = numeric.map(p => p.value);
  const lo = Math.min(...vals, b.ref ? b.ref[0] : Infinity) * 0.9, hi = Math.max(...vals, b.ref ? b.ref[1] : -Infinity) * 1.08;
  const t0 = new Date(startDate).getTime();
  const dx = p => { const di = (new Date(p.date).getTime() - t0) / 86400000; return padL + (di / Math.max(1, nDays - 1)) * (W - padL - padR); };
  const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo || 1));
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(`${b.label} (${b.unit}): ` + numeric.map(p => `${fmtDate(p.date)} ${p.value}`).join(', ') + (b.ref ? `. Typical range ${b.ref[0]}–${b.ref[1]}.` : ''))}">`;
  if (b.ref) { const y1 = y(Math.min(hi, b.ref[1])), y0 = y(Math.max(lo, b.ref[0])); s += `<rect x="${padL}" y="${y1}" width="${W - padL - padR}" height="${Math.max(0, y0 - y1)}" fill="#ecfdf5"/><text x="${W - padR - 4}" y="${y1 + 12}" class="axis" text-anchor="end">typical range</text>`; }
  [lo, (lo + hi) / 2, hi].forEach(v => { s += `<text x="${padL - 6}" y="${y(v) + 4}" class="axis" text-anchor="end">${round(v, v < 10 ? 1 : 0)}</text>`; });
  s += `<path d="${numeric.map((p, i) => `${i ? 'L' : 'M'}${dx(p)},${y(p.value)}`).join('')}" class="line-smooth" style="stroke:${C.purple}"/>`;
  numeric.forEach(p => { s += `<circle cx="${dx(p)}" cy="${y(p.value)}" r="5" fill="${C.purple}" stroke="#fff" stroke-width="1.5"/><text x="${dx(p)}" y="${y(p.value) - 9}" text-anchor="middle" class="val">${p.value}</text><text x="${dx(p)}" y="${H - 8}" class="axis" text-anchor="middle">${fmtDate(p.date)}</text>`; });
  s += '</svg>';
  return s;
}

export function phaseChart(rows, label, max = 10) {
  const W = 420, H = 40 + rows.length * 40, padL = 170, padR = 50;
  const m = Math.max(max, ...rows.map(r => r.mean + (r.sd || 0)));
  const x = v => padL + (v / m) * (W - padL - padR);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(`${label} by diet phase: ` + rows.map(r => `${r.phase.label} mean ${round(r.mean, 1)}${r.diff != null ? ` (change ${round(r.diff, 1)}, 95% CI ${round(r.ci[0], 1)} to ${round(r.ci[1], 1)})` : ''}`).join('; '))}">`;
  rows.forEach((r, i) => {
    const yy = 20 + i * 40;
    s += `<text x="${padL - 8}" y="${yy + 16}" class="axis" text-anchor="end">${esc(r.phase.label)}</text>`;
    s += `<rect x="${padL}" y="${yy + 4}" width="${Math.max(1, x(r.mean) - padL)}" height="18" rx="4" fill="${i === 0 ? C.grey : C.teal}" opacity="0.85"/>`;
    if (r.sd) s += `<line x1="${x(Math.max(0, r.mean - r.sd))}" x2="${x(r.mean + r.sd)}" y1="${yy + 13}" y2="${yy + 13}" stroke="${C.ink}" stroke-width="1.5"/>`;
    s += `<text x="${x(r.mean + (r.sd || 0)) + 6}" y="${yy + 17}" class="val">${round(r.mean, 1)}</text>`;
  });
  s += '</svg>';
  return `<figure class="figure">${s}${table(['Phase', 'Days', 'Mean', 'SD', 'Change vs baseline', '95% CI', "Hedges' g"], rows.map(r => [r.phase.label, r.n, round(r.mean, 1), round(r.sd, 1), round(r.diff, 1), r.ci ? `${round(r.ci[0], 1)} to ${round(r.ci[1], 1)}` : '', round(r.g, 2)]), `${label} by phase`)}</figure>`;
}

export function sparkline(values, color = C.teal, w = 120, h = 32) {
  const v = values.map((x, i) => [i, x]).filter(p => p[1] != null);
  if (v.length < 2) return '';
  const lo = Math.min(...v.map(p => p[1])), hi = Math.max(...v.map(p => p[1]));
  const X = i => (i / (values.length - 1)) * (w - 4) + 2, Y = val => h - 3 - ((val - lo) / (hi - lo || 1)) * (h - 6);
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" aria-hidden="true"><path d="${v.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')}" fill="none" stroke="${color}" stroke-width="2"/></svg>`;
}
