// ImmunePlate — application shell, router and views (vanilla ES modules, no build step).
import { GENERAL_SYMPTOMS, MODULES, BIOMARKERS, FOODS, FOOD_BY_ID, TAGS, PROTOCOLS, RAPID3_FN, FN_CHOICES, SLE_ITEMS, CELIAC_ITEMS, BRISTOL, scoreRAPID3, scorePRO2CDDaily, categorizePRO2CD, scorePRO2UC, scoreSLE, scorePsoriasis, scoreCeliac, mealCompliance, EXPOSURE_TAGS } from './instruments.js';
import { buildSeries, scanTriggers, lagProfile, triggerMatrix, phaseComparison, reintroductionReadout, labSeries, insights, hypothesisText, outcomeLabel, exposureLabel, OUTCOMES, LAGS, phaseForDay, rolling, moduleScore, DERIVED_EXPOSURES } from './analytics.js';
import { timeline, lagProfileChart, heatmap, labChart, phaseChart, sparkline, C } from './charts.js';
import { loadState, saveState, resetDemo, wipeAll, loadPrefs, savePrefs } from './store.js';
import { toFHIR, toCSV } from './fhir.js';
import { esc, isoDate, parseISO, addDays, daysBetween, fmtDate, round, mean, download, uid } from './util.js';

const ICONS = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  log: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  insights: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 20h18M6 16l4-5 3 3 5-7"/></svg>',
  labs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/></svg>',
  report: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
};
const NAV = [['today', 'Today'], ['log', 'Log'], ['insights', 'Insights'], ['labs', 'Labs'], ['report', 'Report'], ['settings', 'Settings']];

let state = loadState();
let prefs = loadPrefs();
const ui = { logTab: 'meal', logDate: null, outcome: 'disease', lag: 3, exposure: null, mealFoods: [], mealType: 'breakfast', foodQuery: '' };
const cache = new Map();

const $ = (sel, root = document) => root.querySelector(sel);
const persona = () => state.personas.find(p => p.id === state.activeId) || state.personas[0];
const todayISO = () => isoDate(new Date());
function series(p = persona()) {
  const key = p.id + ':' + JSON.stringify([Object.keys(p.days).length, p.labs.length, p._v || 0]);
  if (!cache.has(key)) cache.set(key, buildSeries(p));
  return cache.get(key);
}
function insightBundle(p = persona(), W = 3) {
  const key = 'ins:' + p.id + ':' + W + ':' + (p._v || 0) + ':' + Object.keys(p.days).length;
  if (!cache.has(key)) cache.set(key, insights(p, series(p), W));
  return cache.get(key);
}
function touch(p) { p._v = (p._v || 0) + 1; saveState(state); }
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t); $('#live').textContent = msg; setTimeout(() => t.remove(), 2200);
}
function applyPrefs() {
  const h = document.documentElement;
  h.classList.toggle('large-text', !!prefs.largeText); h.classList.toggle('high-contrast', !!prefs.highContrast); h.classList.toggle('reduce-motion', !!prefs.reduceMotion);
}
function ensureDay(p, date) {
  if (!p.days[date]) p.days[date] = { date, meals: [], sym: null, pro: null, meds: {}, flare: false, note: '' };
  // extend personal journal range if logging before start
  if (date < p.startDate) p.startDate = date;
  return p.days[date];
}
function protocolOf(p) { return PROTOCOLS[p.protocolId] || PROTOCOLS.antiinflam; }
function dayIndex(p, date) { return daysBetween(p.startDate, date); }
function currentPhase(p) { return phaseForDay(p, dayIndex(p, todayISO())); }
function modLabel(p) { return MODULES[p.condition] || MODULES.general; }

/* ------------------------------ chrome ------------------------------ */
function renderChrome(route) {
  const nav = NAV.map(([id, label]) => `<a href="#/${id}" ${route === id ? 'aria-current="page"' : ''}>${ICONS[id]}<span>${label}</span></a>`).join('');
  $('#sidenav').innerHTML = nav + `<div class="nav-foot">Local-first: your data stays on this device.<br>Prototype v0.1 · miniUN io, LLC</div>`;
  $('#tabbar').innerHTML = NAV.filter(([id]) => id !== 'labs').map(([id, label]) => `<a href="#/${id}" ${route === id ? 'aria-current="page"' : ''}>${ICONS[id]}<span>${label}</span></a>`).join('');
  const sel = $('#personaSel');
  sel.innerHTML = state.personas.map(p => `<option value="${p.id}" ${p.id === state.activeId ? 'selected' : ''}>${esc(p.name)}${p.synthetic ? ' — synthetic · ' + esc(modLabel(p).label) : ''}</option>`).join('');
  $('#synthBanner').hidden = !persona().synthetic;
}

/* ------------------------------ TODAY ------------------------------ */
function viewToday() {
  const p = persona(); const S = series(p); const ins = insightBundle(p, 3);
  const mod = modLabel(p); const ph = currentPhase(p); const prot = protocolOf(p);
  const disp = S.diseaseDisplay; const lastScore = [...disp].reverse().find(v => v != null);
  const firstScore = disp.find(v => v != null);
  const today = p.days[todayISO()];
  const adhLast = ins.adherenceLast, adhFirst = ins.adherenceFirst;
  const keyLab = p.labs.length ? p.labs[p.labs.length - 1].code : null;
  const ls = keyLab ? labSeries(p, ['fcal', 'crp', 'dsdna'].find(c => labSeries(p, c).length) || keyLab) : [];
  const lb = ls.length ? BIOMARKERS[ls[0].code] : null;
  const catText = p.condition === 'ra' && lastScore != null ? scoreRAPID3Category(lastScore) : p.condition === 'cd' && lastScore != null ? categorizePRO2CD(lastScore) : '';
  const dayN = dayIndex(p, todayISO()) - ph.startDay + 1;
  const checklist = [
    ['Meals logged', today?.meals?.length ? `${today.meals.length} today` : 'Not yet', !!today?.meals?.length, 'meal'],
    ['Symptom check-in', today?.sym ? 'Done' : 'Not yet', !!today?.sym, 'symptoms'],
    [`${mod.short} (disease-specific)`, today?.pro ? 'Done' : 'Not yet', !!today?.pro, 'disease'],
    ['Medications', p.meds.length ? (Object.values(today?.meds || {}).some(v => v === true || v === false) ? 'Recorded' : 'Not yet') : 'None listed', Object.values(today?.meds || {}).some(v => v === true || v === false), 'meds'],
  ];
  return `
  <section class="card hero" aria-labelledby="hero-h">
    <div class="row">${p.synthetic ? '<span class="badge">Synthetic Demo Data</span>' : '<span class="badge ok">Private journal · on-device</span>'}<span class="spacer"></span><span class="small muted">${esc(fmtDate(todayISO(), { weekday: 'long', month: 'long', day: 'numeric' }))}</span></div>
    <h1 id="hero-h" style="margin-top:10px">${esc(p.name)}${p.age ? `, ${p.age}` : ''}</h1>
    <p style="margin:2px 0 8px">${esc(p.conditionLabel)} · Plan: <strong>${esc(prot.label)}</strong> · Phase: <strong>${esc(ph.label)}</strong>${p.synthetic ? ` (day ${dayN})` : ''}</p>
    <p class="muted small" style="margin:0">${esc(p.story)}</p>
  </section>

  <section class="grid g4 section" aria-label="Key measures">
    <div class="card kpi"><div class="label">Diet adherence</div><div class="value">${adhLast != null ? Math.round(adhLast) + '%' : '—'}</div><div class="sub">last 14 days${adhFirst != null && adhLast != null ? ` · <span class="${adhLast >= adhFirst ? 'trend-good' : 'trend-bad'}">${adhLast >= adhFirst ? '▲' : '▼'} ${Math.abs(Math.round(adhLast - adhFirst))} pts</span> vs first 2 wks` : ''}</div>${sparkline(rolling(S.adherence, 7), C.green)}</div>
    <div class="card kpi"><div class="label">${esc(mod.short)}</div><div class="value">${lastScore != null ? round(lastScore, 1) : '—'}</div><div class="sub">${esc(catText || mod.instrument)}${firstScore != null && lastScore != null ? ` · <span class="${lastScore <= firstScore ? 'trend-good' : 'trend-bad'}">${lastScore <= firstScore ? '▼' : '▲'} ${Math.abs(round(lastScore - firstScore, 1))}</span> since start` : ''}</div>${sparkline(rolling(disp, 7), C.blue)}</div>
    <div class="card kpi"><div class="label">${lb ? esc(lb.short) : 'Biomarkers'}</div><div class="value">${ls.length ? esc(ls[ls.length - 1].value) : '—'}<span class="small muted"> ${lb ? esc(lb.unit) : ''}</span></div><div class="sub">${ls.length > 1 ? `from ${esc(ls[0].value)} on ${fmtDate(ls[0].date)}` : 'Add a lab result to track trends'}</div>${ls.length > 1 ? sparkline(ls.map(l => l.value), C.purple) : ''}</div>
    <div class="card kpi"><div class="label">Days logged</div><div class="value">${ins.loggedDays}</div><div class="sub">of ${ins.n} days tracked</div></div>
  </section>

  <section class="grid g2 section">
    <div class="card">
      <h2>Today's check-in</h2>
      <ul class="list">${checklist.map(([l, s, done, tab]) => `<li><span aria-hidden="true">${done ? '✅' : '⬜'}</span><span style="flex:1"><strong>${esc(l)}</strong><br><span class="small muted">${esc(s)}</span></span><a class="btn" href="#/log" data-logtab="${tab}">${done ? 'Edit' : 'Log'}</a></li>`).join('')}</ul>
    </div>
    <div class="card">
      <h2>What your data suggests <span class="badge grey">72 h window</span></h2>
      ${insightCards(p, ins, 3)}
      <p class="tiny muted" style="margin-top:10px">Hypotheses from your own data, adjusted for other foods eaten and for diet phase; confirm with a structured challenge and discuss with your clinician. Not a diagnosis.</p>
      <a class="btn primary" href="#/insights">Explore insights →</a>
    </div>
  </section>

  <section class="card section" aria-labelledby="tl-h">
    <div class="row"><h2 id="tl-h" style="margin:0">Last 30 days — ${esc(mod.short)} vs diet adherence</h2></div>
    ${timeline({ S, outcome: 'disease', outcomeLabel: mod.short, outcomeMax: Math.min(mod.max, Math.max(10, ...S.diseaseDisplay.filter(v => v != null))), exposure: ins.top[0]?.exposure, exposureLabel: ins.top[0]?.label, days: 30, height: 260 })}
  </section>`;
}
function scoreRAPID3Category(v) { return v <= 3 ? 'Near remission' : v <= 6 ? 'Low severity' : v <= 12 ? 'Moderate severity' : 'High severity'; }

function insightCards(p, ins, W) {
  const cards = [];
  ins.top.slice(0, 3).forEach(r => cards.push(`<div class="card insight" style="box-shadow:none;margin-bottom:10px"><div class="row"><strong>${esc(r.label)} → ${esc(outcomeLabel(r.outcome, p))}</strong><span class="badge strong">${esc(r.tier.label)}</span></div><p class="small">${esc(hypothesisText(r, outcomeLabel(r.outcome, p)))} Adjusted effect ${r.effect > 0 ? '+' : ''}${round(r.effect, 2)} · q = ${round(r.q, 3)}.</p><a href="#/insights" data-explore="${r.exposure}|${r.outcome}" class="small">See lag profile →</a></div>`));
  ins.watchNull.slice(0, 2).forEach(tag => cards.push(`<div class="card insight null" style="box-shadow:none;margin-bottom:10px"><strong>No reliable signal: ${esc(exposureLabel(tag))}</strong><p class="small muted">You flagged ${esc(exposureLabel(tag).toLowerCase())} as a suspected trigger. So far your data show no consistent symptom change after eating it${W ? ` (${W === 1 ? '24 h' : W === 3 ? '72 h' : '7-day'} window)` : ''}. Unnecessary restriction can harm nutrition — review with your dietitian.</p></div>`));
  if (!cards.length) cards.push(`<p class="muted">Keep logging — ImmunePlate needs roughly 2–3 weeks of meals and check-ins (with at least 4 exposures to a food) before it can suggest personal patterns.</p>`);
  return cards.join('');
}

/* ------------------------------ LOG ------------------------------ */
function viewLog() {
  const p = persona();
  const date = ui.logDate || todayISO();
  const tabs = [['meal', 'Meal'], ['symptoms', 'Symptoms'], ['disease', modLabel(p).short], ['labs', 'Labs'], ['meds', 'Meds']];
  let body = '';
  if (ui.logTab === 'meal') body = logMeal(p, date);
  if (ui.logTab === 'symptoms') body = logSymptoms(p, date);
  if (ui.logTab === 'disease') body = logDisease(p, date);
  if (ui.logTab === 'labs') body = logLabs(p, date);
  if (ui.logTab === 'meds') body = logMeds(p, date);
  return `
  <h1>Log</h1>
  <p class="lede">Quick structured entries — about 60 seconds a day. Everything is saved on this device only.</p>
  <div class="row" style="margin-bottom:14px">
    <div class="seg" role="group" aria-label="Entry type">${tabs.map(([id, l]) => `<button type="button" data-tab="${id}" aria-pressed="${ui.logTab === id}">${esc(l)}</button>`).join('')}</div>
    <span class="spacer"></span>
    <div style="min-width:180px"><label for="logDate" class="sr-only">Date</label><input type="date" id="logDate" value="${date}" max="${todayISO()}"></div>
  </div>
  ${body}`;
}

function logMeal(p, date) {
  const d = p.days[date]; const prot = protocolOf(p);
  const ph = phaseForDay(p, dayIndex(p, date));
  const comp = mealCompliance(ui.mealFoods, prot, ph.type === 'baseline' ? null : ph);
  const q = ui.foodQuery.toLowerCase();
  const watchHits = (p.watchTags || []).filter(t => ui.mealFoods.some(id => FOOD_BY_ID[id].tags.includes(t)));
  const foods = FOODS.filter(f => !q || f.label.toLowerCase().includes(q) || f.tags.some(t => (TAGS[t] || '').toLowerCase().includes(q)));
  return `
  <div class="grid g2">
    <form class="card" id="mealForm" aria-labelledby="meal-h">
      <h2 id="meal-h">Add a meal</h2>
      <div class="field"><label for="mealType">Meal</label><select id="mealType">${['breakfast', 'lunch', 'dinner', 'snack'].map(t => `<option ${ui.mealType === t ? 'selected' : ''} value="${t}">${t[0].toUpperCase() + t.slice(1)}</option>`).join('')}</select></div>
      ${ui.mealFoods.length ? `<p class="small" style="margin:0 0 8px"><strong>Selected:</strong> ${esc(ui.mealFoods.map(id => FOOD_BY_ID[id].label).join(', '))}</p>` : ''}
      <div class="field"><label for="foodQ">Find foods <span class="hint">— or filter by tag, e.g. “dairy”, “gluten”</span></label><input type="search" id="foodQ" value="${esc(ui.foodQuery)}" placeholder="Search foods" autocomplete="off"></div>
      <div aria-live="polite">${ui.mealFoods.length ? (comp.compliant ? `<div class="callout ok">✓ Fits your plan (${esc(prot.label)}${ph.type !== 'baseline' && ph.label !== prot.label ? ' · ' + esc(ph.label) : ''}).</div>` : `<div class="callout warn">⚠ Contains ${esc(comp.violations.map(t => TAGS[t]).join(', '))} — outside your current plan. That's okay: logging it honestly is what makes your insights accurate.</div>`) : '<p class="small muted">Select foods below to see plan compliance, diet tags and nutrients.</p>'}${watchHits.length ? `<div class="callout info" style="margin-top:8px">⚑ Contains ${esc(watchHits.map(t => TAGS[t].toLowerCase()).join(', '))} — on your suspected-trigger watch list. ImmunePlate will test it against your symptoms.</div>` : ''}</div>
      ${ui.mealFoods.length ? `<p class="small"><strong>Tags:</strong> ${esc([...new Set(ui.mealFoods.flatMap(id => FOOD_BY_ID[id].tags))].map(t => TAGS[t]).join(', '))}<br><strong>Fibre</strong> ≈ ${ui.mealFoods.reduce((s, id) => s + FOOD_BY_ID[id].fiber, 0)} g · <strong>Added sugar</strong> ≈ ${ui.mealFoods.reduce((s, id) => s + FOOD_BY_ID[id].sugar, 0)} g · <strong>ω-3 servings</strong> ${ui.mealFoods.reduce((s, id) => s + FOOD_BY_ID[id].o3, 0)}</p>` : ''}
      <button class="primary" type="submit" ${ui.mealFoods.length ? '' : 'disabled'}>Save meal</button>
      <hr>
      <div class="chips" role="group" aria-label="Foods">${foods.map(f => `<button type="button" class="chip" data-food="${f.id}" aria-pressed="${ui.mealFoods.includes(f.id)}" title="${esc(f.tags.map(t => TAGS[t]).join(', '))}">${esc(f.label)}</button>`).join('')}</div>
    </form>
    <div class="card"><h2>Meals on ${fmtDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}</h2>
      ${d?.meals?.length ? `<ul class="list">${d.meals.map((m, i) => { const c = mealCompliance(m.foods, prot, ph.type === 'baseline' ? null : ph); return `<li><span aria-hidden="true">${c.compliant ? '🟢' : '🟠'}</span><span style="flex:1"><strong>${esc(m.type)}</strong><br><span class="small">${esc(m.foods.map(f => FOOD_BY_ID[f]?.label || f).join(', '))}</span>${c.compliant ? '' : `<br><span class="tiny muted">Outside plan: ${esc(c.violations.map(t => TAGS[t]).join(', '))}</span>`}</span><button class="ghost" data-delmeal="${i}" aria-label="Delete ${esc(m.type)}">✕</button></li>`; }).join('')}</ul>` : '<p class="muted">No meals logged for this day yet.</p>'}
      <hr><p class="small muted"><strong>${esc(protocolOf(p).label)}:</strong> ${esc(protocolOf(p).desc)}<br><span class="tiny">Evidence: ${esc(protocolOf(p).evidence)}</span></p>
    </div>
  </div>`;
}

function logSymptoms(p, date) {
  const d = p.days[date]; const s = d?.sym || {};
  return `
  <form class="card" id="symForm" aria-labelledby="sym-h" style="max-width:760px">
    <h2 id="sym-h">General symptoms <span class="badge grey">PROMIS-domain aligned</span></h2>
    <p class="small muted">Rate the last 24 hours. 0 = none, 10 = worst imaginable. Domains mirror the PROMIS adult profile (fatigue, pain interference, sleep, cognition, anxiety, GI).</p>
    ${GENERAL_SYMPTOMS.map(g => `<div class="field"><label for="s-${g.id}">${esc(g.label)} <span class="hint">— ${esc(g.hint)}</span></label><div class="range-row"><input type="range" id="s-${g.id}" name="${g.id}" min="0" max="10" step="1" value="${Math.round(s[g.id] ?? 0)}" aria-describedby="o-${g.id}"><output id="o-${g.id}" for="s-${g.id}">${Math.round(s[g.id] ?? 0)}</output></div></div>`).join('')}
    <div class="grid g2"><div class="field"><label for="s-sleepHours">Sleep last night (hours)</label><input type="number" id="s-sleepHours" name="sleepHours" min="0" max="14" step="0.5" value="${s.sleepHours ?? ''}" inputmode="decimal"></div>
    <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" id="s-flare" ${d?.flare ? 'checked' : ''}> I'm having a flare today</label></div></div>
    <div class="field"><label for="s-note">Notes <span class="hint">(stress, travel, illness, menstrual cycle, sun exposure…)</span></label><textarea id="s-note">${esc(d?.note || '')}</textarea></div>
    <button class="primary" type="submit">Save check-in</button>
  </form>`;
}

function logDisease(p, date) {
  const d = p.days[date]; const a = (d?.pro && d.pro.module === p.condition) ? d.pro.answers : {};
  const mod = modLabel(p);
  let fields = '', score = '';
  const sel = (name, opts, val) => `<select id="d-${name}" name="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(val ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const range = (name, label, val, hint = '') => `<div class="field"><label for="d-${name}">${esc(label)} ${hint ? `<span class="hint">— ${esc(hint)}</span>` : ''}</label><div class="range-row"><input type="range" id="d-${name}" name="${name}" min="0" max="10" value="${val ?? 0}"><output for="d-${name}">${val ?? 0}</output></div></div>`;
  if (p.condition === 'ra') {
    fields = `<fieldset class="field"><legend><strong>Over the last week, were you able to…</strong></legend>${RAPID3_FN.map((q, i) => `<div class="field"><label for="d-fn${i}">${esc(q)}</label>${sel('fn' + i, FN_CHOICES.map((c, k) => [k, c]), a['fn' + i] ?? 0)}</div>`).join('')}</fieldset>
      ${range('pain', 'Pain over the past week', a.pain, '0 none – 10 as bad as it could be')}${range('global', 'Overall, how are you doing?', a.global, '0 very well – 10 very poorly')}`;
    const r = scoreRAPID3(a); score = `<div class="score-box"><span class="big">${r.score}</span><span>/ 30 · <strong>${r.category}</strong><br><span class="tiny">FN ${r.parts.fn} + pain ${r.parts.pain} + global ${r.parts.global}</span></span></div>`;
  } else if (p.condition === 'cd') {
    fields = `<div class="field"><label for="d-stools">Liquid or very soft stools today</label><input type="number" id="d-stools" name="stools" min="0" max="30" value="${a.stools ?? 0}" inputmode="numeric"></div>
      <div class="field"><label for="d-abdPain">Abdominal pain today</label>${sel('abdPain', [[0, '0 — None'], [1, '1 — Mild'], [2, '2 — Moderate'], [3, '3 — Severe']], a.abdPain ?? 0)}</div>
      <div class="field"><label for="d-bristol">Typical stool form (Bristol Stool Form Scale)</label>${sel('bristol', BRISTOL.map(([v, l]) => [v, `Type ${v} — ${l}`]), a.bristol ?? 4)}</div>
      <label class="check"><input type="checkbox" name="blood" id="d-blood" ${a.blood ? 'checked' : ''}> Blood in stool</label>`;
    const daily = scorePRO2CDDaily(a);
    const S = series(p); const t = S.dates.indexOf(date); const r7 = t >= 0 ? S.diseaseDisplay[t] : null;
    score = `<div class="score-box"><span class="big">${daily}</span><span>daily PRO-2 contribution (2×stools + 5×pain)<br><span class="tiny">7-day PRO-2: <strong>${r7 != null ? round(r7, 1) + ' · ' + categorizePRO2CD(r7) : 'needs ≥3 days'}</strong></span></span></div>`;
  } else if (p.condition === 'uc') {
    fields = `<div class="field"><label for="d-sf">Stool frequency vs your normal</label>${sel('sf', [[0, '0 — Normal'], [1, '1 — 1–2 more than normal'], [2, '2 — 3–4 more'], [3, '3 — 5 or more']], a.sf ?? 0)}</div>
      <div class="field"><label for="d-rb">Rectal bleeding</label>${sel('rb', [[0, '0 — None'], [1, '1 — Streaks, less than half the time'], [2, '2 — Obvious blood most times'], [3, '3 — Blood alone passed']], a.rb ?? 0)}</div>`;
    const r = scorePRO2UC(a); score = `<div class="score-box"><span class="big">${r.score}</span><span>/ 6 · <strong>${r.category}</strong></span></div>`;
  } else if (p.condition === 'sle') {
    fields = `<fieldset class="field"><legend><strong>Today I noticed…</strong></legend>${SLE_ITEMS.map(([id, l]) => `<label class="check"><input type="checkbox" name="${id}" ${a[id] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</fieldset>${range('global', 'Overall lupus activity today', a.global, '0 none – 10 severe')}`;
    const r = scoreSLE(a); score = `<div class="score-box"><span class="big">${r.score}</span><span>/ 18 · <strong>${r.category}</strong><br><span class="tiny">${r.parts.count} symptoms + global ${r.parts.global}</span></span></div>`;
  } else if (p.condition === 'pso') {
    fields = `${range('itch', 'Itch (worst in last 24 h)', a.itch, '0 none – 10 worst imaginable')}<div class="field"><label for="d-bsa">Affected skin, in palms <span class="hint">— one palm ≈ 1% of body surface</span></label><input type="number" id="d-bsa" name="bsa" min="0" max="100" value="${a.bsa ?? 0}"></div>`;
    const r = scorePsoriasis(a); score = `<div class="score-box"><span class="big">${r.score}</span><span>/ 20 · <strong>${r.category}</strong></span></div>`;
  } else if (p.condition === 'celiac') {
    fields = `<fieldset class="field"><legend><strong>Today I had…</strong></legend>${CELIAC_ITEMS.map(([id, l]) => `<label class="check"><input type="checkbox" name="${id}" ${a[id] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</fieldset>${range('severity', 'Overall GI severity', a.severity)}<label class="check"><input type="checkbox" name="exposure" ${a.exposure ? 'checked' : ''}> I suspect gluten exposure (eating out, cross-contact)</label>`;
    const r = scoreCeliac(a); score = `<div class="score-box"><span class="big">${r.score}</span><span>/ 16 · <strong>${r.category}</strong></span></div>`;
  } else {
    fields = `<p class="muted">General-symptom tracking is active. Choose a condition module in Settings to add a disease-specific instrument (RA, Crohn's, UC, lupus, psoriasis, celiac).</p>`;
  }
  return `
  <form class="card" id="proForm" style="max-width:760px" aria-labelledby="pro-h">
    <h2 id="pro-h">${esc(mod.label)} <span class="badge grey">${esc(mod.instrument)}</span></h2>
    <p class="tiny muted">Source: ${esc(mod.citation)}. Item wording paraphrased for this prototype; validated wording will be licensed/confirmed before research use.</p>
    ${fields}
    <div aria-live="polite" id="proScore" style="margin:12px 0">${score}</div>
    ${p.condition !== 'general' ? '<button class="primary" type="submit">Save</button>' : ''}
  </form>`;
}

function logLabs(p, date) {
  const relevant = { cd: ['fcal', 'crp', 'ferritin', 'hgb', 'vitd'], uc: ['fcal', 'crp', 'hgb', 'ferritin', 'vitd'], ra: ['crp', 'esr', 'hgb', 'vitd'], sle: ['dsdna', 'c3', 'c4', 'ana', 'crp', 'vitd'], celiac: ['ttg', 'ferritin', 'hgb', 'vitd'], pso: ['crp', 'vitd'], general: ['crp', 'vitd', 'ferritin', 'ana'] }[p.condition] || Object.keys(BIOMARKERS);
  const order = [...relevant, ...Object.keys(BIOMARKERS).filter(k => !relevant.includes(k))];
  return `
  <div class="grid g2">
    <form class="card" id="labForm" aria-labelledby="lab-h">
      <h2 id="lab-h">Add a lab result</h2>
      <div class="field"><label for="labCode">Biomarker</label><select id="labCode">${order.map(k => `<option value="${k}">${esc(BIOMARKERS[k].label)} (${esc(BIOMARKERS[k].unit)})${relevant.includes(k) ? ' ★' : ''}</option>`).join('')}</select><span class="hint">★ recommended for ${esc(modLabel(p).label)}. Each result is coded with LOINC for FHIR export.</span></div>
      <div class="field"><label for="labVal">Value</label><input type="text" id="labVal" inputmode="decimal" placeholder="e.g. 4.2 or 1:320 for titers" required></div>
      <div class="field"><label for="labDate">Date collected</label><input type="date" id="labDate" value="${date}" max="${todayISO()}"></div>
      <button class="primary" type="submit">Save result</button>
      <p class="tiny muted" style="margin-top:10px">Phase 2: import directly from patient portals via SMART on FHIR instead of typing.</p>
    </form>
    <div class="card"><h2>Recent results</h2>
      ${p.labs.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Test</th><th>Value</th><th>LOINC</th><th></th></tr></thead><tbody>${p.labs.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14).map(l => `<tr><td>${fmtDate(l.date)}</td><td>${esc(BIOMARKERS[l.code].short)}</td><td><strong>${esc(l.value)}</strong> ${esc(BIOMARKERS[l.code].unit)}</td><td class="tiny">${BIOMARKERS[l.code].loinc}</td><td><button class="ghost" data-dellab="${p.labs.indexOf(l)}" aria-label="Delete ${esc(BIOMARKERS[l.code].short)} result">✕</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No results yet.</p>'}
    </div>
  </div>`;
}

function logMeds(p, date) {
  const d = p.days[date];
  return `
  <div class="grid g2">
    <form class="card" id="medsForm" aria-labelledby="meds-h"><h2 id="meds-h">Medications on ${fmtDate(date)}</h2>
      ${p.meds.length ? p.meds.map((m, i) => `<label class="check"><input type="checkbox" data-med="${i}" ${d?.meds?.[m.name] === true ? 'checked' : ''}> ${esc(m.name)} <span class="hint">(${esc(m.freq)})</span></label>`).join('') : '<p class="muted">No medications listed.</p>'}
      ${p.meds.length ? '<button class="primary" type="submit" style="margin-top:10px">Save adherence</button>' : ''}
    </form>
    <form class="card" id="addMedForm"><h2>Add medication or supplement</h2>
      <div class="field"><label for="medName">Name &amp; dose</label><input type="text" id="medName" placeholder="e.g. Mesalamine 2.4 g" required></div>
      <div class="field"><label for="medFreq">Schedule</label><select id="medFreq"><option>daily</option><option>twice daily</option><option>weekly</option><option>every 14 days</option><option>as needed</option></select></div>
      <button type="submit">Add</button>
      <p class="tiny muted" style="margin-top:10px">Missed doses become a candidate "exposure" in Insights, so diet effects aren't confused with medication gaps.</p>
    </form>
  </div>`;
}

/* ------------------------------ INSIGHTS ------------------------------ */
function viewInsights() {
  const p = persona(); const S = series(p); const mod = modLabel(p);
  const outs = OUTCOMES.filter(o => S.outcomes[o.id].some(v => v != null));
  if (!outs.length) return `<h1>Insights</h1><div class="card"><p>Start logging meals and daily check-ins. After 2–3 weeks ImmunePlate will begin testing your personal diet–symptom patterns.</p></div>`;
  if (!outs.find(o => o.id === ui.outcome)) ui.outcome = outs[0].id;
  const scan = scanTriggers(S, ui.outcome, ui.lag);
  const valid = scan.filter(r => r.effect != null);
  if (!ui.exposure || !valid.find(r => r.exposure === ui.exposure)) ui.exposure = (valid.find(r => r.tier.id === 'strong') || valid[0])?.exposure;
  const sel = valid.find(r => r.exposure === ui.exposure);
  const oLabel = outcomeLabel(ui.outcome, p);
  const prof = ui.exposure ? lagProfile(S, ui.exposure, ui.outcome) : [];
  const matrix = triggerMatrix(S, ui.lag, outs.map(o => o.id));
  const exps = [...new Set(Object.values(matrix).flatMap(m => Object.keys(m)))].filter(e => Object.values(matrix).some(m => m[e]?.effect != null));
  const phases = phaseComparison(S, p, ui.outcome);
  const reintro = reintroductionReadout(S, p);
  const maxO = ui.outcome === 'disease' ? Math.min(mod.max, Math.max(10, ...S.diseaseDisplay.filter(v => v != null))) : 10;
  return `
  <h1>Insights — your N-of-1 analysis</h1>
  <p class="lede">How do foods, diet phases and daily factors line up with <em>your</em> symptoms? Choose a symptom and a lag window (how long after eating to look).</p>
  <div class="card" style="margin-bottom:14px">
    <div class="grid g3">
      <div><label for="outSel">Symptom / outcome</label><select id="outSel">${outs.map(o => `<option value="${o.id}" ${o.id === ui.outcome ? 'selected' : ''}>${esc(outcomeLabel(o.id, p))}</option>`).join('')}</select></div>
      <div><span id="lag-l" style="display:block;font-weight:600;font-size:.92rem;margin-bottom:4px">Lag window</span><div class="seg" role="group" aria-labelledby="lag-l">${LAGS.map(l => `<button type="button" data-lag="${l.id}" aria-pressed="${ui.lag === l.id}">${l.label}</button>`).join('')}</div></div>
      <div><label for="expSel">Food / factor</label><select id="expSel">${valid.map(r => `<option value="${r.exposure}" ${r.exposure === ui.exposure ? 'selected' : ''}>${esc(r.label)}${r.tier.id === 'strong' ? ' ★' : ''}</option>`).join('')}</select></div>
    </div>
  </div>
  <section class="card" aria-labelledby="ti-h">
    <h2 id="ti-h">${esc(oLabel)} over time ${sel ? `· days with ${esc(sel.label.toLowerCase())} marked` : ''}</h2>
    ${timeline({ S, outcome: ui.outcome, outcomeLabel: oLabel, outcomeMax: maxO, exposure: ui.exposure, exposureLabel: sel?.label })}
  </section>
  <section class="grid g2 section">
    <div class="card"><h2>Lag profile: ${esc(sel?.label || '')} → ${esc(oLabel)}</h2>
      <p class="small muted">Adjusted change in ${esc(oLabel.toLowerCase())} on each day after exposure (vs days without), controlling for other foods and diet phase.</p>
      ${sel ? lagProfileChart(prof, sel.label, oLabel) : ''}
      ${sel ? `<div class="callout ${sel.tier.id === 'strong' ? 'warn' : 'info'}" style="margin-top:10px"><strong>${esc(sel.tier.label)}.</strong> ${esc(hypothesisText(sel, oLabel))} Adjusted effect ${sel.effect > 0 ? '+' : ''}${round(sel.effect, 2)} (standardised ${round(sel.d, 2)}), permutation p = ${round(sel.p, 3)}, FDR q = ${round(sel.q, 3)}.${sel.tier.id === 'strong' ? ` <br><strong>Suggested next step:</strong> a 2-week structured elimination of ${esc(sel.label.toLowerCase())} followed by a 3-day reintroduction challenge, tracked here, then review with your clinician or dietitian.` : ''}</div>` : ''}
    </div>
    <div class="card"><h2>Trigger scan · ${LAGS.find(l => l.id === ui.lag).label} window</h2>
      <div class="table-wrap"><table><caption>All candidate foods and factors for ${esc(oLabel)}, sorted by evidence. Click a row to explore.</caption><thead><tr><th>Food / factor</th><th>Adj. effect</th><th>Days</th><th>q</th><th>Signal</th></tr></thead><tbody>
      ${valid.map(r => `<tr class="clickable ${r.exposure === ui.exposure ? 'selected' : ''}" data-exp="${r.exposure}" tabindex="0"><td>${esc(r.label)}</td><td>${r.effect > 0 ? '+' : ''}${round(r.effect, 2)}</td><td>${r.n1}</td><td>${round(r.q, 3)}</td><td><span class="badge ${r.tier.id}">${esc(r.tier.label)}</span></td></tr>`).join('')}
      </tbody></table></div>
    </div>
  </section>
  <section class="card section"><h2>Signal map · every food/factor × every symptom (${LAGS.find(l => l.id === ui.lag).label})</h2>
    <p class="small muted">Red = symptoms worse after exposure, blue = better. ★ strong signal (FDR q &lt; 0.05), • emerging (p &lt; 0.05).</p>
    ${heatmap(matrix, Object.keys(matrix), exps, { outcome: o => outcomeLabel(o, p).replace(' (module)', ''), exposure: exposureLabel })}
  </section>
  <section class="grid g2 section">
    <div class="card"><h2>${esc(oLabel)} by diet phase</h2><p class="small muted">Mean ± SD per phase. Before–after comparisons can be confounded by time, medication changes or supplements — see notes.</p>${phaseChart(phases, oLabel, maxO)}
      ${phases.slice(1).map(r => r.diff != null ? `<p class="small"><strong>${esc(r.phase.label)}:</strong> ${r.diff > 0 ? '+' : ''}${round(r.diff, 1)} vs baseline (95% CI ${round(r.ci[0], 1)} to ${round(r.ci[1], 1)}; Hedges' g ${round(r.g, 2)})</p>` : '').join('')}
    </div>
    <div class="card"><h2>Reintroduction challenges</h2>
      ${reintro.length ? `<div class="table-wrap"><table><thead><tr><th>Food</th><th>Δ symptoms (5 d after vs 5 d before)</th><th>Read-out</th></tr></thead><tbody>${reintro.map(r => `<tr><td><strong>${esc(r.label)}</strong><br><span class="tiny muted">from ${fmtDate(S.dates[r.phase.startDay])}</span></td><td class="small">${r.rows.filter(x => x.outcome !== 'disease').map(x => `${esc(outcomeLabel(x.outcome, p))}: ${x.diff > 0 ? '+' : ''}${round(x.diff, 1)}`).join('<br>')}</td><td><span class="badge ${r.verdict === 'Tolerated' ? 'ok' : r.verdict.startsWith('Possible') ? 'strong' : 'emerging'}">${esc(r.verdict)}</span></td></tr>`).join('')}</tbody></table></div><p class="tiny muted">A food is “tolerated” if no symptom rises ≥0.8 points. Repeat ambiguous challenges (ABAB) for confidence.</p>` : `<p class="muted">No reintroduction phase in this plan. Switch to an elimination protocol (e.g. AIP or custom) in Settings to schedule one-food-at-a-time challenges.</p>`}
    </div>
  </section>
  <details class="card section"><summary><strong>Methods &amp; limitations</strong> (for clinicians and researchers)</summary>
    <div class="small">
    <p><strong>Exposure:</strong> any logged food carrying the tag on day t (or derived factor: sleep &lt; 6.5 h, stress ≥ 7, any missed medication dose). <strong>Response:</strong> mean outcome over days t+1 … t+W (W = 1, 3 or 7), after removing slow personal trends (deviation from a centred ±7-day mean).</p>
    <p><strong>Adjustment:</strong> Frisch–Waugh–Lovell residualisation of exposure and response on all other candidate exposures plus diet-phase indicators (ridge λ = 0.5). <strong>Inference:</strong> permutation test (shuffled residualised exposure), Benjamini–Hochberg FDR across foods within each outcome. Strong signal = q &lt; 0.05 and |standardised effect| ≥ 0.25 with ≥ 4 exposure days.</p>
    <p><strong>Validation:</strong> on the three synthetic journeys (with planted effects) the engine recovers every planted trigger at the 72 h window and flags none of the planted nulls (e.g. nightshades for Sofia).</p>
    <p><strong>Limitations:</strong> observational self-tracking; residual confounding, autocorrelation, reporting bias and multiple testing remain possible. Output is a personal hypothesis for discussion with a clinician — not a diagnosis or treatment recommendation. Confirm with a structured reintroduction (ABAB) challenge.</p>
    </div>
  </details>`;
}

/* ------------------------------ LABS ------------------------------ */
function viewLabs() {
  const p = persona(); const S = series(p);
  const codes = [...new Set(p.labs.map(l => l.code))];
  return `
  <h1>Autoimmune outcomes &amp; biomarkers</h1>
  <p class="lede">Longitudinal lab results alongside your diet phases. Each is LOINC-coded for interoperability.</p>
  <div class="row no-print" style="margin-bottom:12px"><a class="btn primary" href="#/log" data-logtab="labs">+ Add lab result</a></div>
  ${codes.length ? `<div class="grid g2">${codes.map(c => { const b = BIOMARKERS[c]; const s = labSeries(p, c); const first = s[0], last = s[s.length - 1]; const delta = typeof last.value === 'number' && typeof first.value === 'number' ? last.value - first.value : null; const good = delta != null ? (b.higherWorse ? delta < 0 : delta > 0) : null; return `<div class="card"><div class="row"><h2 style="margin:0">${esc(b.label)}</h2><span class="spacer"></span>${delta != null ? `<span class="badge ${good ? 'ok' : 'strong'}">${delta > 0 ? '▲' : '▼'} ${Math.abs(round(delta, 1))} ${esc(b.unit)}</span>` : ''}</div><p class="tiny muted" style="margin:2px 0 6px">LOINC ${b.loinc} · ${esc(b.unit)}${b.ref ? ` · typical ${b.ref[0]}–${b.ref[1]}` : ''}</p>${labChart(s, b, p.startDate, S.n)}</div>`; }).join('')}</div>
  <div class="card section"><h2>Biomarker × diet phase</h2><div class="table-wrap"><table><thead><tr><th>Test</th>${p.phases.filter(ph => ph.startDay < S.n).map(ph => `<th>${esc(ph.label)}</th>`).join('')}</tr></thead><tbody>${codes.filter(c => !BIOMARKERS[c].titer).map(c => `<tr><td>${esc(BIOMARKERS[c].short)}</td>${p.phases.filter(ph => ph.startDay < S.n).map(ph => { const vals = labSeries(p, c).filter(l => { const t = dayIndex(p, l.date); return t >= ph.startDay && t <= ph.endDay; }).map(l => l.value); return `<td>${vals.length ? esc(vals.join(', ')) : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="tiny muted">Interpretation: ${esc(p.condition === 'cd' || p.condition === 'uc' ? 'fecal calprotectin and CRP track intestinal inflammation (Mosli 2015).' : p.condition === 'ra' ? 'CRP and ESR are acute-phase reactants used in RA disease-activity indices.' : p.condition === 'sle' ? 'anti-dsDNA, C3 and C4 are immunologic domains in the 2019 EULAR/ACR SLE criteria (Aringer 2019); rising dsDNA with falling complement can precede flares.' : 'discuss trends with your clinician.')} Synthetic values for demonstration only.</p></div>` : '<div class="card"><p class="muted">No lab results yet.</p></div>'}`;
}

/* ------------------------------ REPORT ------------------------------ */
function viewReport() {
  const p = persona(); const S = series(p); const ins = insightBundle(p, 3); const mod = modLabel(p); const prot = protocolOf(p);
  const phases = phaseComparison(S, p, 'disease'); const reintro = reintroductionReadout(S, p);
  const codes = [...new Set(p.labs.map(l => l.code))];
  const medAdh = p.meds.map(m => { const v = Object.values(p.days).map(d => d.meds?.[m.name]).filter(x => x === true || x === false); return [m.name, v.length ? Math.round(100 * v.filter(Boolean).length / v.length) : null, v.length]; });
  const flares = S.flare.reduce((a, b) => a + b, 0);
  const genMeans = GENERAL_SYMPTOMS.map(g => [g.label, round(mean(S.outcomes[g.id].slice(0, 14)), 1), round(mean(S.outcomes[g.id].slice(-14)), 1)]);
  return `
  <div class="row no-print" style="margin-bottom:12px">
    <h1 style="margin:0">Clinician &amp; researcher summary</h1><span class="spacer"></span>
    <button class="primary" id="btnFhir">⬇ FHIR R4 JSON</button><button id="btnCsv">⬇ CSV</button><button id="btnPrint">🖨 Print / PDF</button>
  </div>
  <article class="card report" aria-labelledby="rep-h">
    ${p.synthetic ? '<p class="badge">Synthetic Demo Data — fictional patient</p>' : ''}
    <h1 id="rep-h">ImmunePlate summary · ${esc(p.name)}</h1>
    <div class="meta"><div><strong>Condition</strong><br>${esc(p.conditionLabel)}</div><div><strong>Diet plan</strong><br>${esc(prot.label)}</div><div><strong>Period</strong><br>${fmtDate(S.dates[0])} – ${fmtDate(S.dates[S.n - 1], { month: 'short', day: 'numeric', year: 'numeric' })} (${S.n} d)</div><div><strong>Data completeness</strong><br>${ins.loggedDays}/${S.n} days logged</div><div><strong>Mean adherence</strong><br>${round(ins.adherenceMean, 0)}% (first 2 wks ${round(ins.adherenceFirst, 0)}% → last 2 wks ${round(ins.adherenceLast, 0)}%)</div><div><strong>Self-reported flares</strong><br>${flares} day(s)</div></div>
    <hr>
    <h2>Disease activity — ${esc(mod.instrument)}</h2>
    <div class="table-wrap"><table><thead><tr><th>Phase</th><th>Days</th><th>Mean</th><th>Δ vs baseline (95% CI)</th></tr></thead><tbody>${phases.map(r => `<tr><td>${esc(r.phase.label)}</td><td>${r.n}</td><td>${round(r.mean, 1)}</td><td>${r.diff != null ? `${r.diff > 0 ? '+' : ''}${round(r.diff, 1)} (${round(r.ci[0], 1)} to ${round(r.ci[1], 1)})` : '—'}</td></tr>`).join('')}</tbody></table></div>
    ${timeline({ S, outcome: 'disease', outcomeLabel: mod.short, outcomeMax: Math.min(mod.max, Math.max(10, ...S.diseaseDisplay.filter(v => v != null))), height: 230 })}
    <h2 class="section">General symptoms (PROMIS-aligned, 0–10)</h2>
    <div class="table-wrap"><table><thead><tr><th>Domain</th><th>First 14 days</th><th>Last 14 days</th></tr></thead><tbody>${genMeans.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1] ?? '—'}</td><td>${r[2] ?? '—'}</td></tr>`).join('')}</tbody></table></div>
    <h2 class="section">Biomarkers</h2>
    ${codes.length ? `<div class="table-wrap"><table><thead><tr><th>Test (LOINC)</th><th>First</th><th>Latest</th><th>Typical range</th></tr></thead><tbody>${codes.map(c => { const s = labSeries(p, c); const b = BIOMARKERS[c]; return `<tr><td>${esc(b.label)} (${b.loinc})</td><td>${esc(s[0].value)} ${esc(b.unit)} · ${fmtDate(s[0].date)}</td><td><strong>${esc(s[s.length - 1].value)}</strong> ${esc(b.unit)} · ${fmtDate(s[s.length - 1].date)}</td><td>${b.ref ? `${b.ref[0]}–${b.ref[1]}` : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">None recorded.</p>'}
    <h2 class="section">Personal diet–symptom hypotheses (72 h window, adjusted)</h2>
    ${ins.top.length ? `<ul>${ins.top.map(r => `<li>${esc(hypothesisText(r, outcomeLabel(r.outcome, p)))} Adjusted effect ${r.effect > 0 ? '+' : ''}${round(r.effect, 2)}; q = ${round(r.q, 3)}.</li>`).join('')}</ul>` : '<p class="muted">No strong signals yet.</p>'}
    ${ins.watchNull.length ? `<p><strong>Suspected triggers without a reliable signal:</strong> ${esc(ins.watchNull.map(exposureLabel).join(', '))}. Consider whether continued restriction is necessary.</p>` : ''}
    ${reintro.length ? `<h3>Reintroduction challenges</h3><ul>${reintro.map(r => `<li><strong>${esc(r.label)}</strong>: ${esc(r.verdict)} (max symptom rise ${round(r.maxRise, 1)})</li>`).join('')}</ul>` : ''}
    <h2 class="section">Medication adherence (self-reported)</h2>
    ${medAdh.length ? `<ul>${medAdh.map(([n, a, k]) => `<li>${esc(n)}: ${a == null ? '—' : a + '%'} of ${k} scheduled doses</li>`).join('')}</ul>` : '<p class="muted">None listed.</p>'}
    <hr><p class="tiny muted">Generated on-device by ImmunePlate (prototype v0.1, miniUN io, LLC). Patient-generated data; hypotheses are exploratory, adjusted for co-occurring foods and diet phase, FDR-controlled, and not diagnostic. Instruments: ${esc(mod.instrument)} (${esc(mod.citation)}); PROMIS-domain-aligned single items (Cella 2010). Labs LOINC-coded; export as HL7 FHIR R4.</p>
  </article>
  <section class="card section no-print"><h2>FHIR R4 export preview</h2><p class="small muted">A FHIR <code>Bundle</code> (type <code>collection</code>) with Patient, Questionnaire, QuestionnaireResponse, Observation (LOINC labs with UCUM units, PRO scores, diet adherence, foods) and MedicationStatement. ${p.synthetic ? 'Synthetic records carry the HL7 <code>HTEST</code> (test health data) security label.' : ''}</p><div id="fhirPreview"><button id="btnPreview">Show bundle preview</button></div></section>`;
}

/* ------------------------------ SETTINGS ------------------------------ */
function viewSettings() {
  const p = persona();
  return `
  <h1>Settings</h1>
  <div class="grid g2">
    <section class="card"><h2>Journals</h2>
      <ul class="list">${state.personas.map(x => `<li><span style="flex:1"><strong>${esc(x.name)}</strong> ${x.synthetic ? '<span class="badge">Synthetic</span>' : '<span class="badge ok">Yours</span>'}<br><span class="small muted">${esc(modLabel(x).label)} · ${esc(protocolOf(x).label)}</span></span><button data-activate="${x.id}" ${x.id === state.activeId ? 'disabled' : ''}>${x.id === state.activeId ? 'Active' : 'Open'}</button></li>`).join('')}</ul>
      <p class="tiny muted">Synthetic journeys (Maya, James, Sofia) are fictional 90-day datasets with planted effects, used to demonstrate and validate analytics.</p>
    </section>
    <section class="card"><h2>${esc(p.name)} — condition &amp; plan</h2>
      <form id="planForm">
        <div class="field"><label for="setCond">Condition module</label><select id="setCond">${Object.values(MODULES).map(m => `<option value="${m.id}" ${p.condition === m.id ? 'selected' : ''}>${esc(m.label)} — ${esc(m.instrument)}</option>`).join('')}</select></div>
        <div class="field"><label for="setProt">Diet plan</label><select id="setProt">${Object.values(PROTOCOLS).map(m => `<option value="${m.id}" ${p.protocolId === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></div>
        <fieldset class="field"><legend><strong>Suspected triggers to watch</strong></legend><div class="chips">${EXPOSURE_TAGS.map(t => `<label class="chip"><input type="checkbox" name="watch" value="${t}" ${p.watchTags?.includes(t) ? 'checked' : ''}> ${esc(TAGS[t])}</label>`).join('')}</div></fieldset>
        <button class="primary" type="submit">Save plan</button>
      </form>
    </section>
    <section class="card"><h2>Accessibility</h2>
      <label class="check"><input type="checkbox" id="prefLarge" ${prefs.largeText ? 'checked' : ''}> Larger text</label>
      <label class="check"><input type="checkbox" id="prefContrast" ${prefs.highContrast ? 'checked' : ''}> Higher contrast</label>
      <label class="check"><input type="checkbox" id="prefMotion" ${prefs.reduceMotion ? 'checked' : ''}> Reduce motion</label>
      <p class="tiny muted">Designed toward WCAG 2.1 AA: semantic landmarks, labelled controls, keyboard operable, 44 px touch targets, colour-blind-safe palette, every chart has a text summary and data table.</p>
    </section>
    <section class="card"><h2>Privacy &amp; data</h2>
      <p class="small">ImmunePlate is <strong>local-first</strong>: entries are stored only in this browser's storage. No account, no analytics, no third-party scripts, no network calls with your data. You control every export.</p>
      <div class="row"><button id="btnReset">Reset synthetic demo data</button><button class="danger" id="btnWipe">Delete all data on this device</button></div>
    </section>
    <section class="card" style="grid-column:1/-1"><h2>About this prototype</h2>
      <p class="small">ImmunePlate is a Phase 1 prototype by <strong>miniUN io, LLC</strong> for the NOURISH: Autoimmunity Digital Health Challenge. It is not a medical device and does not provide medical advice. Not endorsed by any government agency.</p>
      <p class="small"><strong>AI disclosure:</strong> AI tools (Anthropic Claude) assisted with software prototyping, literature synthesis and drafting under the direction and verification of the developer, Daniel Shih. All instrument scoring rules, codes and citations were checked against primary sources.</p>
    </section>
  </div>`;
}

/* ------------------------------ router & events ------------------------------ */
const VIEWS = { today: viewToday, log: viewLog, insights: viewInsights, labs: viewLabs, report: viewReport, settings: viewSettings };
function route() { const r = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0]; return VIEWS[r] ? r : 'today'; }
function render(focus = false) {
  const r = route();
  renderChrome(r);
  const main = $('#main');
  try { main.innerHTML = VIEWS[r](); } catch (e) { console.error(e); main.innerHTML = `<div class="card"><h2>Something went wrong</h2><pre>${esc(e.stack || e)}</pre></div>`; }
  document.title = `${NAV.find(n => n[0] === r)[1]} · ImmunePlate`;
  if (focus) main.focus({ preventScroll: true });
}

window.addEventListener('hashchange', () => { render(true); window.scrollTo(0, 0); });
$('#personaSel').addEventListener('change', e => { state.activeId = e.target.value; ui.exposure = null; ui.outcome = 'disease'; saveState(state); render(); toast(`Opened ${persona().name}`); });

document.addEventListener('click', e => {
  const t = e.target.closest('button, a, tr.clickable'); if (!t) return;
  const p = persona();
  if (t.dataset.logtab) { ui.logTab = t.dataset.logtab; }
  if (t.dataset.explore) { const [ex, out] = t.dataset.explore.split('|'); ui.exposure = ex; ui.outcome = out; ui.lag = 3; }
  if (t.dataset.tab) { ui.logTab = t.dataset.tab; render(); return; }
  if (t.dataset.food) { const id = t.dataset.food; ui.mealFoods = ui.mealFoods.includes(id) ? ui.mealFoods.filter(x => x !== id) : [...ui.mealFoods, id]; render(); const b = $(`[data-food="${id}"]`); b && b.focus(); return; }
  if (t.dataset.delmeal) { const d = p.days[ui.logDate || todayISO()]; d.meals.splice(Number(t.dataset.delmeal), 1); touch(p); render(); toast('Meal removed'); return; }
  if (t.dataset.dellab) { p.labs.splice(Number(t.dataset.dellab), 1); touch(p); render(); toast('Result removed'); return; }
  if (t.dataset.lag) { ui.lag = Number(t.dataset.lag); render(); $(`[data-lag="${ui.lag}"]`)?.focus(); return; }
  if (t.dataset.exp) { ui.exposure = t.dataset.exp; render(); return; }
  if (t.dataset.activate) { state.activeId = t.dataset.activate; ui.exposure = null; saveState(state); render(); toast(`Opened ${persona().name}`); return; }
  if (t.id === 'btnFhir') { const b = toFHIR(p); download(`immuneplate_${p.id}_fhir_r4_bundle.json`, JSON.stringify(b, null, 2)); toast(`Exported FHIR bundle (${b.entry.length} resources)`); return; }
  if (t.id === 'btnCsv') { download(`immuneplate_${p.id}.csv`, toCSV(p), 'text/csv'); toast('Exported CSV'); return; }
  if (t.id === 'btnPrint') { window.print(); return; }
  if (t.id === 'btnPreview') { const b = toFHIR(p); const counts = b.entry.reduce((m, e) => (m[e.resource.resourceType] = (m[e.resource.resourceType] || 0) + 1, m), {}); const sample = { ...b, entry: [b.entry[0], b.entry.find(e => e.resource.resourceType === 'QuestionnaireResponse'), b.entry.find(e => e.resource.category?.[0]?.coding?.[0]?.code === 'laboratory'), b.entry.find(e => e.resource.code?.coding?.[0]?.code === 'diet-adherence')].filter(Boolean) }; $('#fhirPreview').innerHTML = `<p class="small"><strong>${b.entry.length} resources:</strong> ${Object.entries(counts).map(([k, v]) => `${k} ×${v}`).join(' · ')}</p><pre class="code" tabindex="0" aria-label="FHIR bundle sample">${esc(JSON.stringify(sample, null, 2))}</pre>`; return; }
  if (t.id === 'btnReset') { if (confirm('Regenerate the synthetic demo journeys? Your personal journal is kept.')) { state = resetDemo(); cache.clear(); render(); toast('Demo data reset'); } return; }
  if (t.id === 'btnWipe') { if (confirm('Delete ALL ImmunePlate data on this device, including your personal journal? This cannot be undone.')) { wipeAll(); state = loadState(); prefs = loadPrefs(); applyPrefs(); cache.clear(); render(); toast('All data deleted'); } return; }
  if (t.matches('tr.clickable')) { ui.exposure = t.dataset.exp; render(); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr.clickable')) { e.preventDefault(); ui.exposure = e.target.dataset.exp; render(); $(`tr[data-exp="${ui.exposure}"]`)?.focus(); } });

document.addEventListener('input', e => {
  const t = e.target;
  if (t.type === 'range') { const o = t.parentElement.querySelector('output'); if (o) o.textContent = t.value; }
  if (t.id === 'foodQ') { ui.foodQuery = t.value; const pos = t.selectionStart; render(); const f = $('#foodQ'); f.focus(); f.setSelectionRange(pos, pos); }
  if (t.closest('#proForm')) { const p = persona(); const a = collectPro(); $('#proScore').innerHTML = liveScore(p, a); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'logDate') { ui.logDate = t.value; render(); }
  if (t.id === 'mealType') ui.mealType = t.value;
  if (t.id === 'outSel') { ui.outcome = t.value; ui.exposure = null; render(); }
  if (t.id === 'expSel') { ui.exposure = t.value; render(); }
  if (t.id === 'prefLarge' || t.id === 'prefContrast' || t.id === 'prefMotion') { prefs = { largeText: $('#prefLarge').checked, highContrast: $('#prefContrast').checked, reduceMotion: $('#prefMotion').checked }; savePrefs(prefs); applyPrefs(); }
});

function collectPro() {
  const f = $('#proForm'); const a = {};
  f.querySelectorAll('input, select').forEach(el => { if (!el.name) return; a[el.name] = el.type === 'checkbox' ? el.checked : Number(el.value); });
  return a;
}
function liveScore(p, a) {
  if (p.condition === 'ra') { const r = scoreRAPID3(a); return `<div class="score-box"><span class="big">${r.score}</span><span>/ 30 · <strong>${r.category}</strong><br><span class="tiny">FN ${r.parts.fn} + pain ${r.parts.pain} + global ${r.parts.global}</span></span></div>`; }
  if (p.condition === 'cd') return `<div class="score-box"><span class="big">${scorePRO2CDDaily(a)}</span><span>daily PRO-2 contribution (2×stools + 5×pain)</span></div>`;
  if (p.condition === 'uc') { const r = scorePRO2UC(a); return `<div class="score-box"><span class="big">${r.score}</span><span>/ 6 · <strong>${r.category}</strong></span></div>`; }
  if (p.condition === 'sle') { const r = scoreSLE(a); return `<div class="score-box"><span class="big">${r.score}</span><span>/ 18 · <strong>${r.category}</strong></span></div>`; }
  if (p.condition === 'pso') { const r = scorePsoriasis(a); return `<div class="score-box"><span class="big">${r.score}</span><span>/ 20 · <strong>${r.category}</strong></span></div>`; }
  if (p.condition === 'celiac') { const r = scoreCeliac(a); return `<div class="score-box"><span class="big">${r.score}</span><span>/ 16 · <strong>${r.category}</strong></span></div>`; }
  return '';
}

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target; const p = persona(); const date = ui.logDate || todayISO();
  if (f.id === 'mealForm') { const d = ensureDay(p, date); d.meals.push({ type: $('#mealType').value, foods: [...ui.mealFoods], id: uid() }); ui.mealFoods = []; ui.foodQuery = ''; touch(p); render(); toast('Meal saved'); }
  if (f.id === 'symForm') { const d = ensureDay(p, date); d.sym = {}; GENERAL_SYMPTOMS.forEach(g => (d.sym[g.id] = Number($('#s-' + g.id).value))); const sh = $('#s-sleepHours').value; if (sh !== '') d.sym.sleepHours = Number(sh); d.flare = $('#s-flare').checked; d.note = $('#s-note').value; touch(p); render(); toast('Check-in saved'); }
  if (f.id === 'proForm') { const d = ensureDay(p, date); const a = collectPro(); d.pro = { module: p.condition, answers: a }; d.pro.score = moduleScore(d.pro); touch(p); render(); toast(`${modLabel(p).short} saved`); }
  if (f.id === 'labForm') { const code = $('#labCode').value; const raw = $('#labVal').value.trim(); const b = BIOMARKERS[code]; const val = b.titer ? raw : Number(raw); if (!b.titer && Number.isNaN(val)) { toast('Please enter a number'); return; } p.labs.push({ date: $('#labDate').value, code, value: val }); touch(p); render(); toast(`${b.short} saved`); }
  if (f.id === 'medsForm') { const d = ensureDay(p, date); p.meds.forEach((m, i) => (d.meds[m.name] = $(`[data-med="${i}"]`).checked)); touch(p); render(); toast('Medication adherence saved'); }
  if (f.id === 'addMedForm') { p.meds.push({ name: $('#medName').value.trim(), freq: $('#medFreq').value }); touch(p); render(); toast('Medication added'); }
  if (f.id === 'planForm') { p.condition = $('#setCond').value; p.protocolId = $('#setProt').value; p.watchTags = [...f.querySelectorAll('input[name=watch]:checked')].map(x => x.value); if (!p.synthetic) { const m = MODULES[p.condition]; p.conditionLabel = m.label; } touch(p); cache.clear(); render(); toast('Plan saved'); }
});

// Test/automation hook (used by the automated test-suite and demo recorder)
window.ImmunePlate = { get state() { return state; }, persona, series, toFHIR, toCSV, insights: () => insightBundle(), setUI: o => { Object.assign(ui, o); render(); } };

applyPrefs();
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
