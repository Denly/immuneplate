// ImmunePlate — HL7 FHIR R4 (4.0.1) export + CSV export.
// Bundle (type "collection") containing Patient, Questionnaire, QuestionnaireResponse
// (daily check-ins), Observation (labs with LOINC + UCUM, PRO scores, diet adherence,
// food exposures), and MedicationStatement. Synthetic records carry the HL7
// v3-ActReason "HTEST" (test health data) security label.
import { BIOMARKERS, MODULES, GENERAL_SYMPTOMS, FOOD_BY_ID, PROTOCOLS } from './instruments.js';
import { buildSeries, moduleScore } from './analytics.js';

export const CS = 'https://denly.github.io/immuneplate/fhir/CodeSystem/immuneplate';
const Q_URL = 'https://denly.github.io/immuneplate/fhir/Questionnaire/daily-checkin';
const HTEST = { system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason', code: 'HTEST', display: 'test health data' };
const cat = (code, display) => [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code, display }] }];

function hashId(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); }
function uuid(seed) { const h = (hashId(seed) + hashId(seed + 'a') + hashId(seed + 'b') + hashId(seed + 'c')).slice(0, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; }

export function questionnaire() {
  return {
    resourceType: 'Questionnaire', id: 'daily-checkin', url: Q_URL, version: '0.1.0', name: 'ImmunePlateDailyCheckin',
    title: 'ImmunePlate daily check-in (prototype)', status: 'draft', subjectType: ['Patient'],
    item: [
      ...GENERAL_SYMPTOMS.map(s => ({ linkId: s.id, text: `${s.label} (0–10)`, type: 'integer' })),
      { linkId: 'sleepHours', text: 'Hours of sleep', type: 'decimal' },
      { linkId: 'flare', text: 'Are you having a flare today?', type: 'boolean' },
    ],
  };
}

export function toFHIR(persona) {
  const S = buildSeries(persona);
  const pid = uuid('patient-' + persona.id);
  const ref = { reference: `urn:uuid:${pid}` };
  const meta = persona.synthetic ? { security: [HTEST], tag: [{ system: CS, code: 'synthetic', display: 'Synthetic demo data' }] } : undefined;
  const entries = [];
  const add = res => { const id = uuid(JSON.stringify([res.resourceType, res.code?.coding?.[0]?.code || '', res.effectiveDateTime || res.authored || '', res.valueQuantity?.value ?? res.valueString ?? res.medicationCodeableConcept?.text ?? '', entries.length])); if (meta) res.meta = meta; entries.push({ fullUrl: `urn:uuid:${id}`, resource: { ...res, id } }); };

  entries.push({ fullUrl: `urn:uuid:${pid}`, resource: { resourceType: 'Patient', id: pid, ...(meta ? { meta } : {}), active: true, name: [{ text: persona.name + (persona.synthetic ? ' (synthetic)' : '') }], ...(persona.sex ? { gender: persona.sex } : {}) } });
  const qid = uuid('questionnaire-daily-checkin');
  entries.push({ fullUrl: `urn:uuid:${qid}`, resource: { ...questionnaire(), id: qid } });

  const mod = MODULES[persona.condition] || MODULES.general;
  const protocol = PROTOCOLS[persona.protocolId];

  for (const [date, d] of Object.entries(persona.days).sort()) {
    const t = S.dates.indexOf(date);
    if (d.sym) {
      add({
        resourceType: 'QuestionnaireResponse', questionnaire: Q_URL, status: 'completed', subject: ref, authored: date,
        item: [
          ...GENERAL_SYMPTOMS.filter(s => d.sym[s.id] != null).map(s => ({ linkId: s.id, answer: [{ valueInteger: Math.round(d.sym[s.id]) }] })),
          ...(d.sym.sleepHours != null ? [{ linkId: 'sleepHours', answer: [{ valueDecimal: d.sym.sleepHours }] }] : []),
          { linkId: 'flare', answer: [{ valueBoolean: !!d.flare }] },
        ],
      });
    }
    const score = moduleScore(d.pro);
    if (score != null) {
      add({ resourceType: 'Observation', status: 'final', category: cat('survey', 'Survey'), code: { coding: [{ system: CS, code: `pro-${mod.id}`, display: mod.instrument }], text: mod.instrument }, subject: ref, effectiveDateTime: date, valueQuantity: { value: Math.round(score * 10) / 10, unit: '{score}', system: 'http://unitsofmeasure.org', code: '{score}' } });
    }
    if (t >= 0 && S.adherence[t] != null) {
      add({ resourceType: 'Observation', status: 'final', category: cat('survey', 'Survey'), code: { coding: [{ system: CS, code: 'diet-adherence', display: `Daily adherence to ${protocol?.label || 'diet plan'}` }] }, subject: ref, effectiveDateTime: date, valueQuantity: { value: S.adherence[t], unit: '%', system: 'http://unitsofmeasure.org', code: '%' } });
      const foods = [...new Set(d.meals.flatMap(m => m.foods))];
      add({ resourceType: 'Observation', status: 'final', category: cat('social-history', 'Social History'), code: { coding: [{ system: CS, code: 'foods-consumed', display: 'Foods consumed (daily log)' }] }, subject: ref, effectiveDateTime: date, valueString: foods.map(f => FOOD_BY_ID[f]?.label || f).join('; '), component: [...new Set(foods.flatMap(f => FOOD_BY_ID[f]?.tags || []))].map(tag => ({ code: { coding: [{ system: CS, code: `tag-${tag}` }] }, valueBoolean: true })) });
    }
  }
  for (const l of persona.labs) {
    const b = BIOMARKERS[l.code]; if (!b) continue;
    const res = { resourceType: 'Observation', status: 'final', category: cat('laboratory', 'Laboratory'), code: { coding: [{ system: 'http://loinc.org', code: b.loinc, display: b.loincName }], text: b.label }, subject: ref, effectiveDateTime: l.date };
    if (b.titer) res.valueString = String(l.value);
    else res.valueQuantity = { value: Number(l.value), unit: b.unit, system: 'http://unitsofmeasure.org', code: b.ucum };
    if (b.ref) res.referenceRange = [{ low: { value: b.ref[0], unit: b.unit, system: 'http://unitsofmeasure.org', code: b.ucum }, high: { value: b.ref[1], unit: b.unit, system: 'http://unitsofmeasure.org', code: b.ucum }, text: 'Typical adult range (display only)' }];
    add(res);
  }
  for (const m of persona.meds) {
    const vals = Object.values(persona.days).map(d => d.meds?.[m.name]).filter(v => v === true || v === false);
    add({ resourceType: 'MedicationStatement', status: 'active', medicationCodeableConcept: { text: m.name }, subject: ref, dosage: [{ text: m.freq }], note: vals.length ? [{ text: `Self-reported adherence ${Math.round((100 * vals.filter(Boolean).length) / vals.length)}% of ${vals.length} scheduled doses` }] : undefined });
  }
  return { resourceType: 'Bundle', id: uuid('bundle-' + persona.id + Date.now()), meta: { lastUpdated: new Date().toISOString(), ...(meta || {}) }, type: 'collection', timestamp: new Date().toISOString(), entry: entries.map(e => JSON.parse(JSON.stringify(e))) };
}

export function toCSV(persona) {
  const rows = [['date', 'persona', 'synthetic', 'domain', 'measure', 'value', 'unit', 'code_system', 'code']];
  const S = buildSeries(persona);
  for (const [date, d] of Object.entries(persona.days).sort()) {
    const t = S.dates.indexOf(date);
    if (d.sym) for (const [k, v] of Object.entries(d.sym)) rows.push([date, persona.name, persona.synthetic, 'symptom', k, v, k === 'sleepHours' ? 'h' : '0-10', '', '']);
    const sc = moduleScore(d.pro); if (sc != null) rows.push([date, persona.name, persona.synthetic, 'disease_pro', MODULES[persona.condition]?.short || 'score', Math.round(sc * 10) / 10, 'score', CS, `pro-${persona.condition}`]);
    if (d.pro) for (const [k, v] of Object.entries(d.pro.answers || {})) rows.push([date, persona.name, persona.synthetic, 'disease_item', k, typeof v === 'boolean' ? (v ? 1 : 0) : v, '', '', '']);
    if (t >= 0 && S.adherence[t] != null) rows.push([date, persona.name, persona.synthetic, 'diet', 'adherence', S.adherence[t], '%', CS, 'diet-adherence']);
    d.meals.forEach(m => rows.push([date, persona.name, persona.synthetic, 'meal', m.type, m.foods.map(f => FOOD_BY_ID[f]?.label || f).join('|'), '', '', '']));
    for (const [k, v] of Object.entries(d.meds || {})) if (v === true || v === false) rows.push([date, persona.name, persona.synthetic, 'medication', k, v ? 'taken' : 'missed', '', '', '']);
    if (d.flare) rows.push([date, persona.name, persona.synthetic, 'flare', 'self-reported flare', 1, '', '', '']);
  }
  for (const l of persona.labs) { const b = BIOMARKERS[l.code]; rows.push([l.date, persona.name, persona.synthetic, 'lab', b.label, l.value, b.unit, 'http://loinc.org', b.loinc]); }
  return rows.map(r => r.map(c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n');
}
