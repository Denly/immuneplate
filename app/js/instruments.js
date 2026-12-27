// ImmunePlate — clinical instruments, biomarkers, foods and diet protocols.
// All scoring rules below are implemented from the published sources cited in
// each block. Item wording is paraphrased for the prototype; licensed/validated
// wording will be confirmed with instrument owners before any research use.

/* ------------------------------------------------------------------ */
/* General symptoms (PROMIS-domain-aligned single-item 0–10 ratings)    */
/* Domains chosen to mirror PROMIS adult profile domains (Cella 2010).  */
/* Phase 2: replace with PROMIS short forms / CAT via HealthMeasures.   */
/* ------------------------------------------------------------------ */
export const GENERAL_SYMPTOMS = [
  { id: 'fatigue', label: 'Fatigue', hint: '0 = none · 10 = worst imaginable', promis: 'Fatigue' },
  { id: 'pain', label: 'Pain interference', hint: 'How much did pain interfere with your day?', promis: 'Pain Interference' },
  { id: 'sleep', label: 'Sleep disturbance', hint: '0 = slept very well · 10 = very poor sleep', promis: 'Sleep Disturbance' },
  { id: 'brainfog', label: 'Brain fog', hint: 'Trouble thinking, concentrating or remembering', promis: 'Cognitive Function' },
  { id: 'gi', label: 'GI discomfort', hint: 'Bloating, cramping, urgency, nausea', promis: 'GI Symptoms' },
  { id: 'stress', label: 'Stress / anxiety', hint: '0 = calm · 10 = extremely stressed', promis: 'Anxiety' },
];
export const GENERAL_EXTRA = [
  { id: 'sleepHours', label: 'Sleep (hours)', min: 0, max: 14, step: 0.5 },
];

/* ------------------------------------------------------------------ */
/* Disease-specific modules                                             */
/* ------------------------------------------------------------------ */

// RAPID3 (Pincus et al., J Rheumatol 2008;35:2136-47).
// FN: 10 MDHAQ activities scored 0–3 (sum 0–30 → 0–10), pain 0–10, patient global 0–10.
// Total 0–30. Severity: ≤3 near-remission, 3.1–6 low, 6.1–12 moderate, >12 high.
const RAPID3_FN = [
  'Dress yourself, including tying shoelaces and doing buttons',
  'Get in and out of bed',
  'Lift a full cup or glass to your mouth',
  'Walk outdoors on flat ground',
  'Wash and dry your entire body',
  'Bend down to pick up clothing from the floor',
  'Turn regular faucets on and off',
  'Get in and out of a car, bus, train or airplane',
  'Walk two miles or three kilometers, if you wish',
  'Participate in recreational activities and sports as you would like',
];
export const FN_CHOICES = ['Without any difficulty', 'With some difficulty', 'With much difficulty', 'Unable to do'];

export function scoreRAPID3(a) {
  const fnRaw = RAPID3_FN.reduce((s, _, i) => s + (Number(a['fn' + i]) || 0), 0);
  const fn = Math.round((fnRaw / 3) * 10) / 10; // 0–10 (linear conversion; published table differs by ≤0.3)
  const pain = Number(a.pain) || 0;
  const global = Number(a.global) || 0;
  const total = Math.round((fn + pain + global) * 10) / 10;
  let category = 'High severity';
  if (total <= 3) category = 'Near remission';
  else if (total <= 6) category = 'Low severity';
  else if (total <= 12) category = 'Moderate severity';
  return { score: total, max: 30, category, parts: { fn, pain, global } };
}

// Crohn's disease PRO-2 (Khanna et al., Aliment Pharmacol Ther 2015;41:77-86).
// PRO2 = 2 × mean daily liquid/very-soft stool count + 5 × mean daily abdominal pain (0–3), 7-day means.
// Values corresponding to CDAI 150 / 220 / 450 were 8 / 14 / 34.
export function scorePRO2CDDaily(a) {
  return 2 * (Number(a.stools) || 0) + 5 * (Number(a.abdPain) || 0);
}
export function categorizePRO2CD(v) {
  if (v < 8) return 'Remission range (<8)';
  if (v < 14) return 'Mild (8–<14)';
  if (v < 34) return 'Moderate (14–<34)';
  return 'Severe (≥34)';
}

// Ulcerative colitis PRO-2: Mayo stool-frequency (0–3) + rectal-bleeding (0–3) subscores
// (Schroeder et al., N Engl J Med 1987;317:1625-9).
export function scorePRO2UC(a) {
  const v = (Number(a.sf) || 0) + (Number(a.rb) || 0);
  const category = (Number(a.sf) || 0) <= 1 && (Number(a.rb) || 0) === 0 ? 'Symptomatic remission' : v <= 2 ? 'Mild' : v <= 4 ? 'Moderate' : 'Severe';
  return { score: v, max: 6, category };
}

// SLE: symptom checklist informed by SLAQ domains (Karlson et al., Lupus 2003;12:280-6)
// + patient global 0–10. Not the scored SLAQ; used for longitudinal self-monitoring.
export const SLE_ITEMS = [
  ['rash', 'Rash (incl. malar / photosensitive)'],
  ['ulcers', 'Mouth or nose sores'],
  ['hair', 'Unusual hair loss'],
  ['joint', 'Joint pain or swelling'],
  ['pleur', 'Chest pain when breathing deeply'],
  ['fever', 'Fever (>100°F / 37.8°C)'],
  ['raynaud', 'Fingers turning white/blue in cold'],
  ['swelling', 'Swollen ankles / puffy eyes'],
];
export function scoreSLE(a) {
  const count = SLE_ITEMS.reduce((s, [id]) => s + (a[id] ? 1 : 0), 0);
  const global = Number(a.global) || 0;
  const score = count + global; // 0–18 monitoring index
  const category = score <= 3 ? 'Quiet' : score <= 7 ? 'Mild activity' : score <= 11 ? 'Moderate activity' : 'High activity';
  return { score, max: 18, category, parts: { count, global } };
}

// Psoriasis / PsA: itch NRS 0–10 + self-assessed affected body surface area (palm ≈ 1% BSA)
export function scorePsoriasis(a) {
  const itch = Number(a.itch) || 0;
  const bsa = Number(a.bsa) || 0;
  const score = Math.round((itch + Math.min(bsa, 20) / 2) * 10) / 10; // 0–20 monitoring index
  const category = bsa < 3 ? 'Mild extent (<3% BSA)' : bsa <= 10 ? 'Moderate extent (3–10% BSA)' : 'Severe extent (>10% BSA)';
  return { score, max: 20, category };
}

// Celiac disease: GI symptom checklist + suspected gluten exposure (tTG-IgA tracked as lab)
export const CELIAC_ITEMS = [
  ['bloat', 'Bloating'], ['abd', 'Abdominal pain'], ['diar', 'Diarrhea'], ['const', 'Constipation'], ['naus', 'Nausea'], ['rash', 'Itchy blistering rash'],
];
export function scoreCeliac(a) {
  const count = CELIAC_ITEMS.reduce((s, [id]) => s + (a[id] ? 1 : 0), 0);
  const sev = Number(a.severity) || 0;
  const score = count + sev; // 0–16
  return { score, max: 16, category: score <= 3 ? 'Quiet' : score <= 8 ? 'Symptomatic' : 'Highly symptomatic' };
}

export const BRISTOL = [
  [1, 'Separate hard lumps'], [2, 'Lumpy, sausage-shaped'], [3, 'Sausage with cracks'], [4, 'Smooth, soft sausage'],
  [5, 'Soft blobs, clear edges'], [6, 'Fluffy, mushy pieces'], [7, 'Entirely liquid'],
];

export const MODULES = {
  ra: { id: 'ra', label: 'Rheumatoid arthritis', instrument: 'RAPID3 (0–30)', short: 'RAPID3', max: 30, citation: 'Pincus 2008' },
  cd: { id: 'cd', label: "Crohn's disease", instrument: 'PRO-2, 7-day weighted (CDAI-derived)', short: 'PRO-2', max: 40, citation: 'Khanna 2015' },
  uc: { id: 'uc', label: 'Ulcerative colitis', instrument: 'Mayo PRO-2 (0–6)', short: 'UC PRO-2', max: 6, citation: 'Schroeder 1987' },
  sle: { id: 'sle', label: 'Systemic lupus erythematosus', instrument: 'SLAQ-informed checklist + global (0–18)', short: 'Lupus index', max: 18, citation: 'Karlson 2003' },
  pso: { id: 'pso', label: 'Psoriasis / psoriatic arthritis', instrument: 'Itch NRS + self-assessed BSA (0–20)', short: 'Skin index', max: 20, citation: 'Patient-reported' },
  celiac: { id: 'celiac', label: 'Celiac disease', instrument: 'GI checklist + severity (0–16)', short: 'Celiac index', max: 16, citation: 'Patient-reported' },
  general: { id: 'general', label: 'At risk / other autoimmune', instrument: 'PROMIS-aligned general symptoms', short: 'Symptom mean', max: 10, citation: 'Cella 2010' },
};
export { RAPID3_FN };

/* ------------------------------------------------------------------ */
/* Biomarkers — LOINC codes verified against NLM Clinical Tables (LOINC) */
/* ------------------------------------------------------------------ */
export const BIOMARKERS = {
  crp: { label: 'C-reactive protein', short: 'CRP', unit: 'mg/L', ucum: 'mg/L', loinc: '1988-5', loincName: 'C reactive protein [Mass/volume] in Serum or Plasma', ref: [0, 5], higherWorse: true },
  esr: { label: 'Erythrocyte sedimentation rate', short: 'ESR', unit: 'mm/h', ucum: 'mm/h', loinc: '4537-7', loincName: 'Erythrocyte sedimentation rate by Westergren method', ref: [0, 20], higherWorse: true },
  fcal: { label: 'Fecal calprotectin', short: 'Calprotectin', unit: 'µg/g', ucum: 'ug/g', loinc: '38445-3', loincName: 'Calprotectin [Mass/mass] in Stool', ref: [0, 50], higherWorse: true },
  vitd: { label: '25-hydroxyvitamin D', short: 'Vitamin D', unit: 'ng/mL', ucum: 'ng/mL', loinc: '62292-8', loincName: '25-Hydroxyvitamin D3+25-Hydroxyvitamin D2 [Mass/volume] in Serum or Plasma', ref: [30, 100], higherWorse: false },
  ferritin: { label: 'Ferritin', short: 'Ferritin', unit: 'ng/mL', ucum: 'ng/mL', loinc: '2276-4', loincName: 'Ferritin [Mass/volume] in Serum or Plasma', ref: [30, 300], higherWorse: false },
  hgb: { label: 'Hemoglobin', short: 'Hemoglobin', unit: 'g/dL', ucum: 'g/dL', loinc: '718-7', loincName: 'Hemoglobin [Mass/volume] in Blood', ref: [12, 17], higherWorse: false },
  dsdna: { label: 'Anti-dsDNA antibody', short: 'Anti-dsDNA', unit: 'IU/mL', ucum: '[IU]/mL', loinc: '5130-0', loincName: 'DNA double strand Ab [Units/volume] in Serum', ref: [0, 30], higherWorse: true },
  c3: { label: 'Complement C3', short: 'C3', unit: 'mg/dL', ucum: 'mg/dL', loinc: '4485-9', loincName: 'Complement C3 [Mass/volume] in Serum or Plasma', ref: [90, 180], higherWorse: false },
  c4: { label: 'Complement C4', short: 'C4', unit: 'mg/dL', ucum: 'mg/dL', loinc: '4498-2', loincName: 'Complement C4 [Mass/volume] in Serum or Plasma', ref: [10, 40], higherWorse: false },
  ana: { label: 'Antinuclear antibody titer (IFA)', short: 'ANA titer', unit: 'titer', ucum: '{titer}', loinc: '5048-4', loincName: 'Nuclear Ab [Titer] in Serum by Immunofluorescence', ref: null, higherWorse: true, titer: true },
  ttg: { label: 'Tissue transglutaminase IgA', short: 'tTG-IgA', unit: 'U/mL', ucum: '[arb\'U]/mL', loinc: '31017-7', loincName: 'Tissue transglutaminase IgA Ab [Units/volume] in Serum', ref: [0, 4], higherWorse: true },
};
// Reference ranges are typical adult ranges for display only; labs vary — users enter their lab's range in Phase 2.

/* ------------------------------------------------------------------ */
/* Food library with diet-relevant tags & approximate nutrients         */
/* ------------------------------------------------------------------ */
// tags: gluten, grains, dairy, eggs, nightshade, legumes, nuts, alcohol, coffee, sugar, upf (ultra-processed),
// redmeat, fish (omega-3), greens, fermented, oliveoil, plant
// nutrients per typical serving: fiber (g), sugar (added g), o3 (omega-3 servings)
export const FOODS = [
  ['oats', 'Oatmeal', ['grains', 'plant'], 4, 0, 0],
  ['ww_toast', 'Whole-wheat toast', ['gluten', 'grains', 'plant'], 3, 2, 0],
  ['gf_bread', 'Gluten-free bread', ['grains', 'plant'], 1, 3, 0],
  ['pasta', 'Pasta (wheat)', ['gluten', 'grains', 'plant'], 3, 0, 0],
  ['rice', 'Brown rice', ['grains', 'plant'], 3, 0, 0],
  ['quinoa', 'Quinoa', ['plant'], 5, 0, 0],
  ['sweet_potato', 'Sweet potato', ['plant'], 4, 0, 0],
  ['yogurt', 'Greek yogurt', ['dairy', 'fermented'], 0, 0, 0],
  ['milk', 'Milk / latte', ['dairy'], 0, 0, 0],
  ['cheese', 'Cheese', ['dairy'], 0, 0, 0],
  ['ice_cream', 'Ice cream', ['dairy', 'sugar', 'upf'], 0, 20, 0],
  ['kefir_coco', 'Coconut kefir', ['fermented'], 0, 2, 0],
  ['eggs', 'Eggs', ['eggs'], 0, 0, 0],
  ['salmon', 'Salmon', ['fish'], 0, 0, 1],
  ['sardines', 'Sardines', ['fish'], 0, 0, 1],
  ['chicken', 'Chicken', [], 0, 0, 0],
  ['beef', 'Red meat', ['redmeat'], 0, 0, 0],
  ['bacon', 'Bacon / processed meat', ['redmeat', 'upf'], 0, 0, 0],
  ['lentils', 'Lentils', ['legumes', 'plant'], 8, 0, 0],
  ['chickpeas', 'Chickpeas / hummus', ['legumes', 'plant'], 6, 0, 0],
  ['tofu', 'Tofu', ['legumes', 'plant'], 2, 0, 0],
  ['almonds', 'Almonds', ['nuts', 'plant'], 3, 0, 0],
  ['walnuts', 'Walnuts', ['nuts', 'plant'], 2, 0, 0.5],
  ['spinach', 'Spinach / leafy greens', ['greens', 'plant'], 3, 0, 0],
  ['broccoli', 'Broccoli', ['greens', 'plant'], 5, 0, 0],
  ['tomato', 'Tomatoes', ['nightshade', 'plant'], 2, 0, 0],
  ['peppers', 'Bell peppers', ['nightshade', 'plant'], 2, 0, 0],
  ['potato', 'White potato', ['nightshade', 'plant'], 3, 0, 0],
  ['eggplant', 'Eggplant', ['nightshade', 'plant'], 3, 0, 0],
  ['berries', 'Berries', ['plant'], 4, 0, 0],
  ['banana', 'Banana', ['plant'], 3, 0, 0],
  ['avocado', 'Avocado', ['plant'], 7, 0, 0],
  ['olive_oil', 'Extra-virgin olive oil', ['oliveoil'], 0, 0, 0],
  ['kimchi', 'Sauerkraut / kimchi', ['fermented', 'plant'], 2, 0, 0],
  ['bone_broth', 'Bone broth', [], 0, 0, 0],
  ['coffee', 'Coffee', ['coffee'], 0, 0, 0],
  ['tea', 'Green tea', ['plant'], 0, 0, 0],
  ['wine', 'Wine', ['alcohol'], 0, 0, 0],
  ['beer', 'Beer', ['alcohol', 'gluten'], 0, 0, 0],
  ['soda', 'Soda / sweet drink', ['sugar', 'upf'], 0, 35, 0],
  ['pastry', 'Pastry / donut', ['gluten', 'grains', 'sugar', 'upf'], 1, 18, 0],
  ['chips', 'Chips / packaged snack', ['upf', 'nightshade'], 1, 1, 0],
  ['fast_food', 'Fast-food meal', ['upf', 'gluten', 'redmeat', 'dairy'], 2, 8, 0],
  ['pizza', 'Pizza', ['gluten', 'dairy', 'nightshade', 'upf'], 2, 4, 0],
  ['chocolate', 'Dark chocolate', ['sugar', 'plant'], 3, 8, 0],
].map(([id, label, tags, fiber, sugar, o3]) => ({ id, label, tags, fiber, sugar, o3 }));
export const FOOD_BY_ID = Object.fromEntries(FOODS.map(f => [f.id, f]));

export const TAGS = {
  gluten: 'Gluten', grains: 'Grains', dairy: 'Dairy', eggs: 'Eggs', nightshade: 'Nightshades', legumes: 'Legumes', nuts: 'Nuts/seeds',
  alcohol: 'Alcohol', coffee: 'Coffee', sugar: 'Added sugar', upf: 'Ultra-processed', redmeat: 'Red/processed meat', fish: 'Oily fish (ω-3)',
  greens: 'Leafy greens', fermented: 'Fermented', oliveoil: 'Olive oil', plant: 'Plants',
};
// Tags offered as candidate exposures in the lag engine
export const EXPOSURE_TAGS = ['gluten', 'dairy', 'eggs', 'nightshade', 'legumes', 'alcohol', 'sugar', 'upf', 'redmeat', 'fish', 'coffee', 'fermented'];

/* ------------------------------------------------------------------ */
/* Diet protocols                                                       */
/* ------------------------------------------------------------------ */
// avoid: tags that make a meal non-compliant; encourage: tags that add points
export const PROTOCOLS = {
  mediterranean: {
    id: 'mediterranean', label: 'Mediterranean-style',
    desc: 'Vegetables, legumes, whole grains, oily fish and olive oil; limit red/processed meat, added sugar and ultra-processed food.',
    avoid: ['upf', 'sugar', 'redmeat'], encourage: ['fish', 'oliveoil', 'greens', 'legumes', 'plant', 'nuts'],
    evidence: 'Sköldstam 2003 (RA); Lewis 2021 DINE-CD (Crohn’s)',
  },
  aip: {
    id: 'aip', label: 'Autoimmune Protocol (AIP) elimination',
    desc: 'Eliminates grains, legumes, dairy, eggs, nuts/seeds, nightshades, coffee, alcohol, added sugar and processed food, followed by structured one-at-a-time reintroduction.',
    avoid: ['grains', 'gluten', 'legumes', 'dairy', 'eggs', 'nuts', 'nightshade', 'coffee', 'alcohol', 'sugar', 'upf'], encourage: ['greens', 'fish', 'fermented', 'plant'],
    evidence: 'Konijeti 2017 (IBD); Abbott 2019 (Hashimoto’s)',
  },
  glutenfree: {
    id: 'glutenfree', label: 'Strict gluten-free',
    desc: 'Medically required for celiac disease; tracks inadvertent exposure.',
    avoid: ['gluten'], encourage: ['plant', 'greens'], evidence: 'Rubio-Tapia 2023 (ACG guideline)',
  },
  antiinflam: {
    id: 'antiinflam', label: 'Anti-inflammatory (general)',
    desc: 'Limit ultra-processed food and added sugar; emphasise fibre, plants and omega-3 sources.',
    avoid: ['upf', 'sugar'], encourage: ['fish', 'greens', 'plant', 'fermented', 'oliveoil'], evidence: 'Ford 2018 (psoriasis/PsA dietary recommendations)',
  },
  custom: {
    id: 'custom', label: 'Custom elimination / reintroduction',
    desc: 'Choose the foods you are eliminating; ImmunePlate schedules single-food reintroduction challenges.',
    avoid: [], encourage: ['plant'], evidence: 'N-of-1 design: Kaplan 2022; Kravitz 2018',
  },
};

// Meal compliance for a protocol given a list of food ids and an optional phase override.
export function mealCompliance(foodIds, protocol, phase) {
  const avoid = new Set(phase && phase.avoid ? phase.avoid : protocol.avoid);
  if (phase && phase.allow) phase.allow.forEach(t => avoid.delete(t));
  const tags = new Set(foodIds.flatMap(id => (FOOD_BY_ID[id] ? FOOD_BY_ID[id].tags : [])));
  const violations = [...avoid].filter(t => tags.has(t));
  return { compliant: violations.length === 0, violations };
}

// Daily adherence (0–100): % of compliant meals, with up to +/-10 for encouraged foods (capped 0–100)
export function dailyAdherence(meals, protocol, phase) {
  if (!meals || !meals.length) return null;
  let ok = 0; const enc = new Set();
  for (const m of meals) {
    if (mealCompliance(m.foods, protocol, phase).compliant) ok++;
    m.foods.forEach(id => (FOOD_BY_ID[id]?.tags || []).forEach(t => { if (protocol.encourage.includes(t)) enc.add(t); }));
  }
  const base = (ok / meals.length) * 90;
  const bonus = Math.min(10, enc.size * 2.5);
  return Math.round(Math.max(0, Math.min(100, base + bonus)));
}

export function dailyNutrients(meals) {
  const out = { fiber: 0, sugar: 0, o3: 0, upf: 0, plants: 0 };
  const plants = new Set();
  for (const m of meals || []) for (const id of m.foods) {
    const f = FOOD_BY_ID[id]; if (!f) continue;
    out.fiber += f.fiber; out.sugar += f.sugar; out.o3 += f.o3;
    if (f.tags.includes('upf')) out.upf += 1;
    if (f.tags.includes('plant')) plants.add(id);
  }
  out.plants = plants.size;
  return out;
}
