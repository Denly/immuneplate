// ImmunePlate — N-of-1 analytics: daily series, lag-window trigger engine,
// phase (ABA) comparison, reintroduction challenge read-out, and insight text.
//
// Method (transparent by design):
//   For a binary exposure E (e.g. "ate dairy today") and outcome Y (e.g. GI 0–10),
//   the response for day t under lag window W is r_t = mean(Y[t+1 … t+W]).
//   Effect = mean(r | E=1) − mean(r | E=0). Significance by label-permutation
//   (500 shuffles, seeded), Benjamini–Hochberg FDR within each outcome.
//   Output is a *hypothesis* for the user to confirm with a structured
//   elimination/reintroduction challenge — never a diagnosis.
import { FOOD_BY_ID, PROTOCOLS, EXPOSURE_TAGS, TAGS, MODULES, dailyAdherence, dailyNutrients, scoreRAPID3, scorePRO2UC, scoreSLE, scorePsoriasis, scoreCeliac, scorePRO2CDDaily } from './instruments.js';
import { addDays, isoDate, parseISO, mean, sd, rng, round } from './util.js';

export const LAGS = [{ id: 1, label: '24 h' }, { id: 3, label: '72 h' }, { id: 7, label: '7 days' }];

export const OUTCOMES = [
  { id: 'disease', label: 'Disease activity (module)' },
  { id: 'fatigue', label: 'Fatigue' },
  { id: 'pain', label: 'Pain interference' },
  { id: 'gi', label: 'GI discomfort' },
  { id: 'brainfog', label: 'Brain fog' },
  { id: 'sleep', label: 'Sleep disturbance' },
  { id: 'stress', label: 'Stress / anxiety' },
];

export const DERIVED_EXPOSURES = {
  short_sleep: 'Short sleep (<6.5 h)',
  high_stress: 'High stress (≥7)',
  missed_med: 'Missed medication dose',
};

export function exposureLabel(id) { return TAGS[id] || DERIVED_EXPOSURES[id] || id; }

export function moduleScore(pro) {
  if (!pro) return null;
  const a = pro.answers || {};
  switch (pro.module) {
    case 'ra': return scoreRAPID3(a).score;
    case 'cd': return scorePRO2CDDaily(a);
    case 'uc': return scorePRO2UC(a).score;
    case 'sle': return scoreSLE(a).score;
    case 'pso': return scorePsoriasis(a).score;
    case 'celiac': return scoreCeliac(a).score;
    default: return pro.score ?? null;
  }
}

export function phaseForDay(persona, t) {
  return persona.phases.find(p => t >= p.startDay && t <= p.endDay) || persona.phases[persona.phases.length - 1];
}

// Build aligned daily arrays from persona.startDate to max(last entry, today).
export function buildSeries(persona, today = new Date()) {
  const start = parseISO(persona.startDate);
  const dates = Object.keys(persona.days).sort();
  const last = dates.length ? parseISO(dates[dates.length - 1]) : start;
  const end = last > today ? last : (persona.synthetic ? last : today);
  const n = Math.max(1, Math.round((end - start) / 86400000) + 1);
  const protocol = PROTOCOLS[persona.protocolId] || PROTOCOLS.antiinflam;
  const S = { n, dates: [], adherence: [], fiber: [], sugar: [], o3: [], plants: [], upfCount: [], flare: [], phase: [], disease: [], medAdh: [], exposures: {}, outcomes: {} };
  EXPOSURE_TAGS.forEach(t => (S.exposures[t] = []));
  Object.keys(DERIVED_EXPOSURES).forEach(t => (S.exposures[t] = []));
  OUTCOMES.forEach(o => (S.outcomes[o.id] = []));
  S.sleepHours = [];
  for (let t = 0; t < n; t++) {
    const date = isoDate(addDays(start, t));
    const d = persona.days[date];
    const ph = phaseForDay(persona, t);
    S.dates.push(date); S.phase.push(ph);
    const meals = d?.meals || [];
    const hasMeals = meals.length > 0;
    S.adherence.push(hasMeals ? dailyAdherence(meals, protocol, ph.type === 'baseline' ? null : ph) : null);
    const nut = dailyNutrients(meals);
    S.fiber.push(hasMeals ? nut.fiber : null); S.sugar.push(hasMeals ? nut.sugar : null); S.o3.push(hasMeals ? nut.o3 : null);
    S.plants.push(hasMeals ? nut.plants : null); S.upfCount.push(hasMeals ? nut.upf : null);
    const tags = new Set(meals.flatMap(m => m.foods.flatMap(f => FOOD_BY_ID[f]?.tags || [])));
    (d?.meals || []).forEach(m => (m.tags || []).forEach(tg => tags.add(tg)));
    EXPOSURE_TAGS.forEach(tag => S.exposures[tag].push(hasMeals ? (tags.has(tag) ? 1 : 0) : null));
    const sym = d?.sym;
    S.sleepHours.push(sym?.sleepHours ?? null);
    S.exposures.short_sleep.push(sym?.sleepHours != null ? (sym.sleepHours < 6.5 ? 1 : 0) : null);
    S.exposures.high_stress.push(sym?.stress != null ? (sym.stress >= 7 ? 1 : 0) : null);
    const medVals = d ? Object.values(d.meds || {}).filter(v => v === true || v === false) : [];
    S.exposures.missed_med.push(d ? (medVals.some(v => v === false) ? 1 : 0) : null);
    S.medAdh.push(medVals.length ? medVals.filter(Boolean).length / medVals.length : null);
    OUTCOMES.forEach(o => { if (o.id !== 'disease') S.outcomes[o.id].push(sym?.[o.id] ?? null); });
    S.outcomes.disease.push(moduleScore(d?.pro));
    S.flare.push(d?.flare ? 1 : 0);
  }
  // Crohn's PRO-2 is defined on 7-day means — expose the rolling version as the displayed score.
  if (persona.condition === 'cd') S.diseaseDisplay = rolling(S.outcomes.disease, 7);
  else S.diseaseDisplay = S.outcomes.disease;
  return S;
}

export function rolling(arr, w) {
  return arr.map((_, i) => { const win = arr.slice(Math.max(0, i - w + 1), i + 1); return win.filter(v => v != null).length >= Math.min(3, w) ? mean(win) : null; });
}

function forwardWindow(Y, W, from = 1) {
  return Y.map((_, t) => { const win = Y.slice(t + from, t + W + 1); return win.some(v => v != null) ? mean(win) : null; });
}

// Remove slow personal trends: deviation from centred ±7-day mean ("my usual for this fortnight").
export function detrend(Y, half = 7) {
  return Y.map((v, t) => {
    if (v == null) return null;
    const win = Y.slice(Math.max(0, t - half), t + half + 1).filter(x => x != null);
    return win.length >= 5 ? v - mean(win) : null;
  });
}

function effectFor(E, R) {
  let s1 = 0, n1 = 0, s0 = 0, n0 = 0;
  for (let t = 0; t < E.length; t++) {
    if (E[t] == null || R[t] == null) continue;
    if (E[t]) { s1 += R[t]; n1++; } else { s0 += R[t]; n0++; }
  }
  if (n1 < 3 || n0 < 3) return { effect: null, n1, n0 };
  return { effect: s1 / n1 - s0 / n0, n1, n0, m1: s1 / n1, m0: s0 / n0 };
}

function shuffleInPlace(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Solve (XᵀX + λI)β = Xᵀy by Gaussian elimination; column 0 (intercept) unpenalised.
function ridgeResidual(X, y, lambda = 0.5) {
  const n = X.length, k = X[0].length;
  const A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) { A[a][k] += X[i][a] * y[i]; for (let b = 0; b < k; b++) A[a][b] += X[i][a] * X[i][b]; }
  for (let a = 1; a < k; a++) A[a][a] += lambda;
  for (let c = 0; c < k; c++) {
    let piv = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c] || 1e-9;
    for (let r = 0; r < k; r++) { if (r === c) continue; const f = A[r][c] / d; if (f) for (let cc = c; cc <= k; cc++) A[r][cc] -= f * A[c][cc]; }
  }
  const beta = A.map((row, i) => row[k] / (row[i] || 1e-9));
  return y.map((v, i) => v - X[i].reduce((s, x, j) => s + x * beta[j], 0));
}

export function bh(ps) {
  const items = ps.map((p, i) => ({ p, i })).filter(x => x.p != null).sort((a, b) => a.p - b.p);
  const m = items.length; const q = new Array(ps.length).fill(null);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) { const val = Math.min(prev, (items[k].p * m) / (k + 1)); q[items[k].i] = val; prev = val; }
  return q;
}

export function tier(r) {
  if (r.effect == null) return { id: 'insufficient', label: 'Not enough data' };
  if (r.n1 < 4) return { id: 'insufficient', label: 'Not enough exposures' };
  if (r.q != null && r.q < 0.05 && Math.abs(r.d) >= 0.25) return { id: 'strong', label: 'Strong signal' };
  if (r.p != null && r.p < 0.05) return { id: 'emerging', label: 'Emerging signal' };
  return { id: 'none', label: 'No signal' };
}

function candidateExposures(S) {
  return Object.keys(S.exposures).filter(ex => {
    const E = S.exposures[ex];
    return E.filter(v => v === 1).length >= 3 && E.filter(v => v === 0).length >= 3;
  });
}

// Core adjusted estimator. For each exposure j: residualise exposure and response on
// (intercept + other exposures + diet-phase indicators) — Frisch–Waugh–Lovell — then
// β_j = Σ e·r / Σ e². Permutation p-value by shuffling the residualised exposure.
export function adjustedScan(S, outcomeId, from, to, opts = {}) {
  const Yd = detrend(S.outcomes[outcomeId]);
  const R = forwardWindow(Yd, to, from);
  const exps = opts.exposures || candidateExposures(S);
  const phaseIds = [...new Set(S.phase.map(p => p.label))];
  const rows = [];
  for (let t = 0; t < S.n; t++) {
    if (R[t] == null) continue;
    if (exps.some(ex => S.exposures[ex][t] == null)) continue;
    rows.push(t);
  }
  const out = [];
  if (rows.length < 12) return out;
  const Rv = rows.map(t => R[t]);
  const sdR = sd(Rv);
  const phaseCols = rows.map(t => phaseIds.slice(1).map(pid => (S.phase[t].label === pid ? 1 : 0)));
  const r = rng(opts.seed || 17);
  const nPerm = opts.nPerm || 400;
  for (const ex of exps) {
    const others = exps.filter(o => o !== ex);
    const X = rows.map((t, i) => [1, ...others.map(o => S.exposures[o][t]), ...phaseCols[i]]);
    const e = rows.map(t => S.exposures[ex][t]);
    const n1 = e.filter(v => v === 1).length, n0 = e.length - n1;
    const raw = effectFor(e, Rv);
    if (n1 < 3 || n0 < 3) { out.push({ exposure: ex, label: exposureLabel(ex), outcome: outcomeId, lag: to, from, effect: null, n1, n0 }); continue; }
    const re = ridgeResidual(X, e), rr = ridgeResidual(X, Rv);
    const see = re.reduce((s, v) => s + v * v, 0);
    if (see < 1e-6) { out.push({ exposure: ex, label: exposureLabel(ex), outcome: outcomeId, lag: to, from, effect: null, n1, n0 }); continue; }
    const beta = re.reduce((s, v, i) => s + v * rr[i], 0) / see;
    let extreme = 0; const perm = re.slice();
    for (let k = 0; k < nPerm; k++) {
      shuffleInPlace(perm, r);
      const b = perm.reduce((s, v, i) => s + v * rr[i], 0) / see;
      if (Math.abs(b) >= Math.abs(beta) - 1e-12) extreme++;
    }
    out.push({ exposure: ex, label: exposureLabel(ex), outcome: outcomeId, lag: to, from, effect: beta, rawEffect: raw.effect, m1: raw.m1, m0: raw.m0, n1, n0, p: (extreme + 1) / (nPerm + 1), d: sdR ? beta / sdR : null });
  }
  return out;
}

// Trigger scan: all candidate exposures × one outcome at a given lag window (days 1…W after exposure).
export function scanTriggers(S, outcomeId, W, opts = {}) {
  if (!S.outcomes[outcomeId].some(v => v != null)) return [];
  const res = adjustedScan(S, outcomeId, 1, W, { nPerm: opts.nPerm || 400, seed: 11 + W });
  const q = bh(res.map(r => r.p ?? null));
  res.forEach((r, i) => { r.q = q[i]; r.tier = tier(r); });
  return res.sort((a, b) => (a.p ?? 1) - (b.p ?? 1) || Math.abs(b.effect ?? 0) - Math.abs(a.effect ?? 0));
}

// Adjusted effect at each single-day lag 0..maxLag (for the lag-profile chart)
export function lagProfile(S, exposure, outcomeId, maxLag = 7) {
  const out = [];
  for (let k = 0; k <= maxLag; k++) {
    const r = adjustedScan(S, outcomeId, k, k, { nPerm: 200, seed: 31 + k }).find(x => x.exposure === exposure);
    out.push({ lag: k, effect: r?.effect ?? null, p: r?.p ?? null, n1: r?.n1 ?? 0 });
  }
  return out;
}

// Full matrix for heatmap
export function triggerMatrix(S, W, outcomes = OUTCOMES.map(o => o.id)) {
  const m = {};
  for (const o of outcomes) {
    if (!S.outcomes[o].some(v => v != null)) continue;
    m[o] = Object.fromEntries(scanTriggers(S, o, W, { nPerm: 300 }).map(r => [r.exposure, r]));
  }
  return m;
}

// Continuous exposure correlation (Spearman) with forward window outcome
export function spearman(x, y) {
  const pairs = x.map((v, i) => [v, y[i]]).filter(([a, b]) => a != null && b != null);
  if (pairs.length < 8) return null;
  const rank = arr => { const s = arr.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); const r = new Array(arr.length); let i = 0; while (i < s.length) { let j = i; while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j++; for (let k = i; k <= j; k++) r[s[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
  const rx = rank(pairs.map(p => p[0])), ry = rank(pairs.map(p => p[1]));
  const mx = mean(rx), my = mean(ry);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < rx.length; i++) { num += (rx[i] - mx) * (ry[i] - my); dx += (rx[i] - mx) ** 2; dy += (ry[i] - my) ** 2; }
  return { rho: num / Math.sqrt(dx * dy), n: pairs.length };
}
export function adherenceCorrelation(S, outcomeId, W) {
  const adh7 = rolling(S.adherence, 7);
  return spearman(adh7, forwardWindow(S.outcomes[outcomeId], W));
}

// Phase comparison (ABA / baseline vs intervention)
export function phaseComparison(S, persona, outcomeId) {
  const Y = outcomeId === 'adherence' ? S.adherence : S.outcomes[outcomeId];
  const rows = persona.phases.map(ph => {
    const vals = []; for (let t = ph.startDay; t <= Math.min(ph.endDay, S.n - 1); t++) if (Y[t] != null) vals.push(Y[t]);
    return { phase: ph, n: vals.length, mean: mean(vals), sd: sd(vals) };
  }).filter(r => r.n > 0);
  const base = rows[0];
  rows.forEach(r => {
    if (r === base || !base || base.n < 2 || r.n < 2) return;
    r.diff = r.mean - base.mean;
    const se = Math.sqrt((base.sd ** 2) / base.n + (r.sd ** 2) / r.n);
    r.ci = [r.diff - 1.96 * se, r.diff + 1.96 * se];
    const pooled = Math.sqrt(((base.n - 1) * base.sd ** 2 + (r.n - 1) * r.sd ** 2) / (base.n + r.n - 2));
    r.g = pooled ? r.diff / pooled : null;
  });
  return rows;
}

// Reintroduction read-out: days 0–4 after challenge start vs last 5 days of previous phase
export function reintroductionReadout(S, persona) {
  const out = [];
  persona.phases.forEach((ph, i) => {
    if (ph.type !== 'reintroduction' || !ph.challenge) return;
    if (ph.startDay >= S.n) return;
    const pre = [Math.max(0, ph.startDay - 5), ph.startDay - 1];
    const post = [ph.startDay, Math.min(S.n - 1, ph.startDay + 4)];
    const rows = ['disease', 'fatigue', 'pain', 'gi', 'brainfog'].map(o => {
      const Y = S.outcomes[o];
      const a = mean(Y.slice(pre[0], pre[1] + 1)), b = mean(Y.slice(post[0], post[1] + 1));
      return { outcome: o, pre: a, post: b, diff: a != null && b != null ? b - a : null };
    });
    const maxRise = Math.max(...rows.filter(r => r.outcome !== 'disease' && r.diff != null).map(r => r.diff));
    const verdict = maxRise >= 1.5 ? 'Possible reaction' : maxRise >= 0.8 ? 'Unclear — repeat challenge' : 'Tolerated';
    out.push({ phase: ph, food: ph.challenge, label: exposureLabel(ph.challenge), rows, maxRise, verdict });
  });
  return out;
}

export function labSeries(persona, code) {
  return persona.labs.filter(l => l.code === code).sort((a, b) => a.date.localeCompare(b.date));
}

// Human-readable hypothesis sentence for a trigger result
export function hypothesisText(r, outcomeLabel) {
  const win = r.lag === 1 ? 'the next 24 h' : r.lag === 3 ? 'the following 72 h' : 'the following 7 days';
  const dir = r.effect > 0 ? 'higher' : 'lower';
  return `On days after ${r.label.toLowerCase()}, ${outcomeLabel.toLowerCase()} averaged ${Math.abs(round(r.effect, 1))} points ${dir} over ${win} (${r.n1} exposure days vs ${r.n0} without).`;
}

// Top-level insight bundle used by dashboard + clinician report
export function insights(persona, S, W = 3) {
  const outcomes = OUTCOMES.filter(o => S.outcomes[o.id].some(v => v != null)).map(o => o.id);
  const all = outcomes.flatMap(o => scanTriggers(S, o, W, { nPerm: 999 }));
  const signals = all.filter(r => r.tier.id === 'strong' && r.effect > 0).sort((a, b) => b.d - a.d);
  const seen = new Set(); const top = [];
  for (const s of signals) { if (seen.has(s.exposure)) continue; seen.add(s.exposure); top.push(s); }
  const protective = all.filter(r => r.tier.id === 'strong' && r.effect < 0).sort((a, b) => a.d - b.d).slice(0, 2);
  const watchNull = (persona.watchTags || []).filter(tag => !all.some(r => r.exposure === tag && r.tier.id === 'strong') && all.some(r => r.exposure === tag && r.effect != null));
  const adhVals = S.adherence.filter(v => v != null);
  const last14 = mean(S.adherence.slice(-14)), first14 = mean(S.adherence.slice(0, 14));
  const loggedDays = S.dates.filter((_, i) => S.outcomes.fatigue[i] != null || S.adherence[i] != null).length;
  return { top, protective, watchNull, adherenceMean: mean(adhVals), adherenceFirst: first14, adherenceLast: last14, loggedDays, n: S.n, all, W };
}

export const outcomeLabel = (id, persona) => id === 'disease' ? `${MODULES[persona.condition]?.short || 'Disease'} score` : (OUTCOMES.find(o => o.id === id)?.label || id);
