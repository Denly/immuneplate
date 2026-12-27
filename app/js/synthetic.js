// ImmunePlate — deterministic synthetic 90-day patient journeys.
// SYNTHETIC DEMO DATA: these people do not exist. Each persona has known, planted
// diet→symptom effects (and planted null effects) so the N-of-1 engine can be
// validated against ground truth.
import { scoreRAPID3, scorePRO2CDDaily, scoreSLE, FOOD_BY_ID } from './instruments.js';
import { isoDate, addDays } from './util.js';

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = v => Math.round(v * 10) / 10;

const DAYS = 90;

const POOLS = {
  med: {
    breakfast: [['oats', 'berries', 'walnuts'], ['eggs', 'spinach', 'ww_toast'], ['oats', 'banana', 'almonds'], ['avocado', 'ww_toast', 'tomato'], ['berries', 'walnuts', 'tea']],
    lunch: [['lentils', 'spinach', 'olive_oil', 'quinoa'], ['chickpeas', 'tomato', 'peppers', 'olive_oil'], ['salmon', 'rice', 'broccoli'], ['sardines', 'spinach', 'ww_toast', 'olive_oil'], ['quinoa', 'chickpeas', 'avocado']],
    dinner: [['salmon', 'sweet_potato', 'broccoli', 'olive_oil'], ['chicken', 'quinoa', 'spinach', 'olive_oil'], ['lentils', 'rice', 'kimchi'], ['sardines', 'potato', 'broccoli', 'olive_oil'], ['tofu', 'rice', 'broccoli', 'olive_oil']],
  },
  usual: {
    breakfast: [['pastry', 'coffee'], ['bacon', 'eggs', 'ww_toast'], ['ww_toast', 'coffee'], ['oats', 'coffee']],
    lunch: [['fast_food', 'soda'], ['pizza'], ['pasta', 'tomato'], ['chicken', 'rice', 'chips'], ['beef', 'potato']],
    dinner: [['pasta', 'beef', 'tomato'], ['pizza', 'soda'], ['chicken', 'rice', 'broccoli'], ['fast_food'], ['beef', 'potato', 'spinach']],
  },
  aip: {
    breakfast: [['sweet_potato', 'chicken', 'spinach'], ['banana', 'berries', 'kefir_coco'], ['bone_broth', 'avocado', 'sweet_potato'], ['salmon', 'spinach', 'avocado']],
    lunch: [['salmon', 'broccoli', 'avocado', 'olive_oil'], ['chicken', 'spinach', 'sweet_potato', 'olive_oil'], ['sardines', 'spinach', 'avocado'], ['bone_broth', 'kimchi', 'broccoli']],
    dinner: [['chicken', 'sweet_potato', 'broccoli', 'olive_oil'], ['salmon', 'spinach', 'kimchi'], ['beef', 'broccoli', 'avocado'], ['sardines', 'sweet_potato', 'spinach']],
  },
};

function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

function genMeals(rng, pool, slipPool, pSlip, extraFoods = []) {
  const meals = ['breakfast', 'lunch', 'dinner'].map(type => {
    const usePool = rng() < pSlip ? slipPool : pool;
    return { type, foods: [...pick(rng, usePool[type])] };
  });
  extraFoods.forEach(f => { pick(rng, meals).foods.push(f); });
  return meals;
}

// effect kernels by lag day (index 0 = same day, 1 = next day, ...)
function lagged(series, t, kernel) {
  let s = 0;
  for (let k = 0; k < kernel.length; k++) if (t - k >= 0) s += (series[t - k] || 0) * kernel[k];
  return s;
}

function baseDay(date) { return { date, meals: [], sym: null, pro: null, meds: {}, flare: false, note: '' }; }

/* ---------------- Persona 1: Crohn's disease, Mediterranean + dairy suspicion -------- */
function maya(start) {
  const rng = mulberry32(1103);
  const p = {
    id: 'maya', name: 'Maya R.', synthetic: true, age: 34, sex: 'female', condition: 'cd',
    conditionLabel: "Crohn's disease (ileocolonic)", protocolId: 'mediterranean', watchTags: ['dairy'],
    story: 'Diagnosed 2019, on a biologic. Wants to know whether dairy drives her flares and whether a Mediterranean pattern lowers calprotectin.',
    phases: [
      { label: 'Baseline (usual diet)', type: 'baseline', startDay: 0, endDay: 20 },
      { label: 'Mediterranean-style', type: 'intervention', startDay: 21, endDay: 89 },
    ],
    meds: [{ name: 'Adalimumab 40 mg SC', freq: 'every 14 days', every: 14 }, { name: 'Vitamin D3 2000 IU', freq: 'daily', every: 1 }],
    startDate: isoDate(start), days: {}, labs: [],
  };
  const dairy = [], upf = [], adh = [];
  let infl = 6.2;
  for (let t = 0; t < DAYS; t++) {
    const date = isoDate(addDays(start, t));
    const d = baseDay(date);
    const intervention = t >= 21;
    const extra = [];
    const pDairy = intervention ? 0.16 : 0.4;
    if (rng() < pDairy) extra.push(pick(rng, ['milk', 'cheese', 'ice_cream', 'yogurt']));
    d.meals = genMeals(rng, intervention ? POOLS.med : POOLS.usual, POOLS.usual, intervention ? 0.12 : 0.15, extra);
    const tags = new Set(d.meals.flatMap(m => m.foods.flatMap(f => FOOD_BY_ID[f]?.tags || [])));
    dairy[t] = tags.has('dairy') ? 1 : 0; upf[t] = tags.has('upf') ? 1 : 0;
    adh[t] = intervention ? 0.8 : 0.35;
    const adh14 = adh.slice(Math.max(0, t - 13), t + 1).reduce((a, b) => a + b, 0) / Math.min(t + 1, 14);
    infl = infl + 0.12 * ((6.5 - 4.2 * adh14) - infl) + (rng() - 0.5) * 0.25;
    const dEff = lagged(dairy, t, [0.3, 1.0, 0.55, 0.15]);
    const uEff = lagged(upf, t, [0.2, 0.5, 0.2]);
    const noise = () => (rng() - 0.5) * 1.6;
    const sleepHours = r1(clamp(7.1 + (rng() - 0.5) * 1.6 - 0.15 * dEff, 4.5, 9));
    const gi = clamp(1 + 0.55 * infl + 2.2 * dEff + 0.6 * uEff + noise(), 0, 10);
    const abdPain = clamp(Math.round(0.15 * infl + 0.9 * dEff + 0.2 * uEff + (rng() - 0.5) * 0.8), 0, 3);
    const stools = clamp(Math.round(0.5 + 0.35 * infl + 1.6 * dEff + (rng() - 0.5) * 1.2), 0, 9);
    const bristol = clamp(Math.round(4 + 0.25 * infl + 0.9 * dEff + (rng() - 0.5) * 1.2), 1, 7);
    if (rng() > 0.06) {
      d.sym = {
        fatigue: r1(clamp(2 + 0.5 * infl + 0.6 * dEff + noise(), 0, 10)),
        pain: r1(clamp(1 + 0.45 * infl + 1.2 * dEff + noise(), 0, 10)),
        sleep: r1(clamp(9 - sleepHours + noise() * 0.6, 0, 10)),
        brainfog: r1(clamp(1.5 + 0.3 * infl + noise(), 0, 10)),
        gi: r1(gi),
        stress: r1(clamp(3.5 + noise() * 1.5, 0, 10)),
        sleepHours,
      };
      const answers = { stools, abdPain, bristol, blood: infl > 6 && rng() < 0.2 ? 1 : 0 };
      d.pro = { module: 'cd', answers, score: scorePRO2CDDaily(answers) };
    }
    d.meds = { 'Adalimumab 40 mg SC': t % 14 === 3 ? rng() > 0.05 : null, 'Vitamin D3 2000 IU': rng() > 0.12 };
    d.flare = gi >= 7.5 && abdPain >= 2;
    if (t === 5) d.note = 'Big latte + cheese pizza at work lunch.';
    if (t === 21) d.note = 'Started Mediterranean-style plan (week 1 meal prep).';
    p.days[date] = d;
    if ([0, 28, 56, 84].includes(t)) {
      p.labs.push({ date, code: 'fcal', value: Math.round(60 + 68 * infl + (rng() - 0.5) * 30) });
      p.labs.push({ date, code: 'crp', value: r1(0.8 + 1.5 * infl + (rng() - 0.5)) });
      p.labs.push({ date, code: 'ferritin', value: Math.round(16 + t * 0.2 + (rng() - 0.5) * 4) });
      p.labs.push({ date, code: 'hgb', value: r1(11.2 + t * 0.012 + (rng() - 0.5) * 0.3) });
      p.labs.push({ date, code: 'vitd', value: Math.round(21 + t * 0.12 + (rng() - 0.5) * 3) });
    }
  }
  p.truth = 'Planted: dairy → GI discomfort, abdominal pain and stool frequency, strongest 24–48 h after exposure. Ultra-processed food → weak GI effect. Adherence lowers latent inflammation (calprotectin, CRP).';
  return p;
}

/* ---------------- Persona 2: Rheumatoid arthritis, Mediterranean, alcohol/UPF -------- */
function james(start) {
  const rng = mulberry32(2207);
  const p = {
    id: 'james', name: 'James T.', synthetic: true, age: 52, sex: 'male', condition: 'ra',
    conditionLabel: 'Rheumatoid arthritis (seropositive)', protocolId: 'mediterranean', watchTags: ['alcohol', 'upf'],
    story: 'On methotrexate. His rheumatologist suggested a Mediterranean pattern; he suspects weekend drinks worsen joint pain.',
    phases: [
      { label: 'Baseline (usual diet)', type: 'baseline', startDay: 0, endDay: 13 },
      { label: 'Mediterranean + omega-3 fish ×3/wk', type: 'intervention', startDay: 14, endDay: 89 },
    ],
    meds: [{ name: 'Methotrexate 15 mg weekly', freq: 'weekly', every: 7 }, { name: 'Folic acid 1 mg', freq: 'daily', every: 1 }],
    startDate: isoDate(start), days: {}, labs: [],
  };
  const alc = [], upf = [], fish = [], missed = [];
  let infl = 6.5;
  for (let t = 0; t < DAYS; t++) {
    const date = isoDate(addDays(start, t));
    const d = baseDay(date);
    const intervention = t >= 14;
    const dow = addDays(start, t).getDay();
    const weekend = dow === 5 || dow === 6;
    const extra = [];
    if (rng() < (weekend ? (intervention ? 0.55 : 0.85) : (intervention ? 0.08 : 0.2))) extra.push(pick(rng, ['wine', 'beer', 'wine']));
    d.meals = genMeals(rng, intervention ? POOLS.med : POOLS.usual, POOLS.usual, intervention ? (weekend ? 0.3 : 0.1) : 0.2, extra);
    const tags = new Set(d.meals.flatMap(m => m.foods.flatMap(f => FOOD_BY_ID[f]?.tags || [])));
    alc[t] = tags.has('alcohol') ? 1 : 0; upf[t] = tags.has('upf') ? 1 : 0; fish[t] = tags.has('fish') ? 1 : 0;
    const fish21 = fish.slice(Math.max(0, t - 20), t + 1).reduce((a, b) => a + b, 0) / Math.min(t + 1, 21);
    infl = infl + 0.07 * ((6.8 - 6 * fish21 - (intervention ? 0.8 : 0)) - infl) + (rng() - 0.5) * 0.3;
    const aEff = lagged(alc, t, [0.2, 0.9, 0.7, 0.4]);
    const uEff = lagged(upf, t, [0.2, 0.5, 0.35]);
    const mtxDay = t % 7 === 1;
    const mtxTaken = mtxDay ? rng() > 0.08 : null;
    missed[t] = mtxDay && !mtxTaken ? 1 : 0;
    const mEff = lagged(missed, t, [0, 0.4, 0.6, 0.6, 0.5, 0.4, 0.3]);
    const noise = () => (rng() - 0.5) * 1.4;
    const pain = clamp(1.2 + 0.7 * infl + 1.3 * aEff + 0.7 * uEff + 1.2 * mEff + noise(), 0, 10);
    const sleepHours = r1(clamp(6.9 + (rng() - 0.5) * 1.4 - 0.3 * aEff, 4.5, 9));
    if (rng() > 0.07) {
      d.sym = {
        fatigue: r1(clamp(2 + 0.45 * infl + 0.5 * aEff + noise(), 0, 10)),
        pain: r1(pain),
        sleep: r1(clamp(8.5 - sleepHours + 0.4 * aEff + noise() * 0.6, 0, 10)),
        brainfog: r1(clamp(1 + 0.2 * infl + 0.4 * aEff + noise(), 0, 10)),
        gi: r1(clamp(1 + 0.4 * uEff + noise(), 0, 10)),
        stress: r1(clamp(4 + noise() * 1.5, 0, 10)),
        sleepHours,
      };
      const fnLevel = clamp(0.12 * infl + 0.15 * aEff, 0, 2.5);
      const answers = { pain: Math.round(pain), global: Math.round(clamp(0.9 * pain + (rng() - 0.5) * 1.5, 0, 10)) };
      for (let i = 0; i < 10; i++) answers['fn' + i] = clamp(Math.round(fnLevel * (i >= 8 ? 1.6 : 0.8) + (rng() - 0.6) * 0.8), 0, 3);
      d.pro = { module: 'ra', answers, score: scoreRAPID3(answers).score };
    }
    d.meds = { 'Methotrexate 15 mg weekly': mtxTaken, 'Folic acid 1 mg': rng() > 0.1 };
    d.flare = pain >= 7.5;
    if (t === 14) d.note = 'Started Mediterranean plan; salmon or sardines 3×/week.';
    p.days[date] = d;
    if ([0, 30, 60, 88].includes(t)) {
      p.labs.push({ date, code: 'crp', value: r1(1 + 2 * infl + (rng() - 0.5) * 1.5) });
      p.labs.push({ date, code: 'esr', value: Math.round(8 + 4 * infl + (rng() - 0.5) * 4) });
      p.labs.push({ date, code: 'hgb', value: r1(13.4 + (rng() - 0.5) * 0.5) });
    }
  }
  p.truth = 'Planted: alcohol → joint pain over 24–72 h; ultra-processed food → smaller pain effect; missed methotrexate → pain over the following week. Regular oily fish slowly lowers latent inflammation (CRP, ESR).';
  return p;
}

/* ---------------- Persona 3: SLE, AIP elimination → structured reintroduction ------- */
function sofia(start) {
  const rng = mulberry32(3301);
  const p = {
    id: 'sofia', name: 'Sofia L.', synthetic: true, age: 27, sex: 'female', condition: 'sle',
    conditionLabel: 'Systemic lupus erythematosus', protocolId: 'aip', watchTags: ['nightshade', 'dairy', 'eggs'],
    story: 'On hydroxychloroquine. Read online that nightshades cause lupus flares; is testing AIP with one-food-at-a-time reintroduction to find out.',
    phases: [
      { label: 'Baseline (usual diet)', type: 'baseline', startDay: 0, endDay: 20 },
      { label: 'AIP elimination', type: 'elimination', startDay: 21, endDay: 62 },
      { label: 'Reintroduce eggs', type: 'reintroduction', startDay: 63, endDay: 71, allow: ['eggs'], challenge: 'eggs', challengeFood: 'eggs' },
      { label: 'Reintroduce nightshades', type: 'reintroduction', startDay: 72, endDay: 80, allow: ['eggs', 'nightshade'], challenge: 'nightshade', challengeFood: 'tomato' },
      { label: 'Reintroduce dairy', type: 'reintroduction', startDay: 81, endDay: 89, allow: ['eggs', 'nightshade', 'dairy'], challenge: 'dairy', challengeFood: 'yogurt' },
    ],
    meds: [{ name: 'Hydroxychloroquine 200 mg', freq: 'daily', every: 1 }, { name: 'Vitamin D3 2000 IU', freq: 'daily (from day 21)', every: 1 }],
    startDate: isoDate(start), days: {}, labs: [],
  };
  const dairy = [], shortSleep = [];
  let infl = 5.2;
  for (let t = 0; t < DAYS; t++) {
    const date = isoDate(addDays(start, t));
    const d = baseDay(date);
    const phase = p.phases.find(ph => t >= ph.startDay && t <= ph.endDay);
    const extra = [];
    let pool = POOLS.aip, slip = 0.05;
    if (phase.type === 'baseline') { pool = POOLS.usual; slip = 0.2; }
    if (phase.type === 'reintroduction') {
      const k = t - phase.startDay;
      if (k <= 2) extra.push(phase.challengeFood);       // 3-day challenge
      if (phase.allow.includes('eggs') && phase.challenge !== 'eggs' && rng() < 0.4) extra.push('eggs');
      if (phase.allow.includes('nightshade') && phase.challenge !== 'nightshade' && rng() < 0.3) extra.push('peppers');
    }
    d.meals = genMeals(rng, pool, POOLS.usual, slip, extra);
    const tags = new Set(d.meals.flatMap(m => m.foods.flatMap(f => FOOD_BY_ID[f]?.tags || [])));
    dairy[t] = tags.has('dairy') ? 1 : 0;
    const stressy = rng() < 0.25;
    const sleepHours = r1(clamp((stressy ? 5.6 : 7.4) + (rng() - 0.5) * 1.4, 4, 9.5));
    shortSleep[t] = sleepHours < 6.5 ? 1 : 0;
    const vitD = t >= 21;
    infl = infl + 0.05 * ((vitD ? 3.6 : 5.2) - infl) + (rng() - 0.5) * 0.3 + (t >= 8 && t <= 12 ? 0.5 : 0); // UV-triggered flare ~day 10
    const sEff = lagged(shortSleep, t, [0.4, 1.0, 0.3]);
    const dEff = lagged(dairy, t, [0.2, 0.8, 0.4]);
    const noise = () => (rng() - 0.5) * 1.4;
    const fatigue = clamp(2.2 + 0.6 * infl + 2.0 * sEff + noise(), 0, 10);
    if (rng() > 0.05) {
      d.sym = {
        fatigue: r1(fatigue),
        pain: r1(clamp(1 + 0.6 * infl + 0.4 * sEff + noise(), 0, 10)),
        sleep: r1(clamp(9 - sleepHours + noise() * 0.5, 0, 10)),
        brainfog: r1(clamp(1.5 + 0.35 * infl + 1.5 * sEff + noise(), 0, 10)),
        gi: r1(clamp(1 + 1.5 * dEff + noise(), 0, 10)),
        stress: r1(clamp((stressy ? 6.5 : 3.5) + noise(), 0, 10)),
        sleepHours,
      };
      const answers = { global: Math.round(clamp(0.8 * infl + 0.5 * sEff + noise(), 0, 10)) };
      const prob = clamp(0.06 * infl, 0, 0.8);
      answers.joint = rng() < prob + 0.15; answers.rash = rng() < prob * (t >= 8 && t <= 14 ? 3 : 0.6);
      answers.ulcers = rng() < prob * 0.4; answers.hair = rng() < prob * 0.5; answers.raynaud = rng() < 0.12;
      answers.pleur = rng() < prob * 0.15; answers.fever = rng() < prob * 0.1; answers.swelling = rng() < prob * 0.1;
      d.pro = { module: 'sle', answers, score: scoreSLE(answers).score };
    }
    d.meds = { 'Hydroxychloroquine 200 mg': rng() > 0.06, 'Vitamin D3 2000 IU': vitD ? rng() > 0.1 : null };
    d.flare = t >= 9 && t <= 13;
    if (t === 9) d.note = 'Beach weekend, forgot sunscreen — malar rash returned.';
    if (t === 63) d.note = 'Reintroduction challenge: eggs (3 days, then observe).';
    if (t === 72) d.note = 'Reintroduction challenge: tomatoes (nightshade).';
    if (t === 81) d.note = 'Reintroduction challenge: yogurt (dairy).';
    p.days[date] = d;
    if ([0, 30, 60, 88].includes(t)) {
      p.labs.push({ date, code: 'dsdna', value: Math.round(18 + 13 * infl + (rng() - 0.5) * 8) });
      p.labs.push({ date, code: 'c3', value: Math.round(118 - 8 * infl + (rng() - 0.5) * 6) });
      p.labs.push({ date, code: 'c4', value: r1(22 - 2 * infl + (rng() - 0.5) * 2) });
      p.labs.push({ date, code: 'crp', value: r1(0.5 + 0.9 * infl + (rng() - 0.5)) });
      p.labs.push({ date, code: 'vitd', value: Math.round(17 + (vitD ? (t - 21) * 0.27 : 0) + (rng() - 0.5) * 3) });
      if (t === 0 || t === 88) p.labs.push({ date, code: 'ana', value: '1:640' });
    }
  }
  p.truth = 'Planted: short sleep (<6.5 h) → fatigue and brain fog next day (the strongest driver, not food). Dairy → modest GI effect. Nightshades and eggs → NO effect (planted null). Vitamin D repletion lowers latent activity (anti-dsDNA ↓, C3 ↑) — a confounder of the AIP phase.';
  return p;
}

export function generatePersonas(today = new Date()) {
  const start = addDays(today, -(DAYS - 1));
  return [maya(start), james(start), sofia(start)];
}

export function blankPersona(today = new Date(), condition = 'general', protocolId = 'antiinflam') {
  return {
    id: 'me', name: 'My journal', synthetic: false, age: null, sex: null, condition, conditionLabel: 'Your condition',
    protocolId, watchTags: [], story: 'Your own private journal. Data never leaves this device unless you export it.',
    phases: [{ label: 'Tracking', type: 'baseline', startDay: 0, endDay: 3650 }],
    meds: [], startDate: isoDate(today), days: {}, labs: [],
  };
}
