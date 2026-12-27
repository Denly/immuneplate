"""ImmunePlate automated test-suite (headless Chromium via Playwright).

Run:  python3 tests/test_app.py
Optional deps: fhir.resources (+ eval_type_backport on py3.9) for FHIR schema validation;
axe-core is fetched from jsDelivr at test time for the accessibility scan.
"""
import json, os, sys, tempfile, urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
from serve import serve  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

RESULTS = []


def check(name, cond, detail=''):
    RESULTS.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  — {detail}' if detail else ''))


UNIT_JS = """async () => {
  const I = await import('/app/js/instruments.js');
  const out = {};
  // RAPID3: FN all 'some difficulty' (10 × 1 = 10 → 3.3) + pain 5 + global 4 = 12.3 → High (>12)
  const a = {pain: 5, global: 4}; for (let i=0;i<10;i++) a['fn'+i]=1;
  out.rapid3 = I.scoreRAPID3(a);
  out.rapid3Zero = I.scoreRAPID3({pain:0, global:0});
  out.rapid3Max = I.scoreRAPID3(Object.fromEntries([...Array(10)].map((_,i)=>['fn'+i,3]).concat([['pain',10],['global',10]])));
  out.pro2 = I.scorePRO2CDDaily({stools: 3, abdPain: 2});        // 2*3 + 5*2 = 16
  out.pro2cats = [7.9, 8, 13.9, 14, 33.9, 34].map(I.categorizePRO2CD);
  out.uc = I.scorePRO2UC({sf: 1, rb: 0});
  out.uc2 = I.scorePRO2UC({sf: 3, rb: 3});
  out.mealOK = I.mealCompliance(['salmon','broccoli'], I.PROTOCOLS.aip).compliant;
  out.mealBad = I.mealCompliance(['pizza'], I.PROTOCOLS.aip).violations;
  return out;
}"""

ENGINE_JS = """async () => {
  const syn = await import('/app/js/synthetic.js');
  const an = await import('/app/js/analytics.js');
  const ps = syn.generatePersonas(new Date(2026, 11, 28));
  const res = {};
  for (const p of ps) {
    const S = an.buildSeries(p, new Date(2026, 11, 28));
    const ins = an.insights(p, S, 3);
    res[p.id] = { strong: ins.top.map(r => r.exposure + '->' + r.outcome),
      allStrong: ins.all.filter(r => r.tier.id === 'strong').map(r => r.exposure + '->' + r.outcome),
      reintro: an.reintroductionReadout(S, p).map(r => [r.food, r.verdict]) };
  }
  return res;
}"""


def main():
    with serve(8766) as base, sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.goto(base + '/app/index.html#/today')
        page.wait_for_selector('.hero')

        # 1. Instrument scoring
        u = page.evaluate(UNIT_JS)
        check('RAPID3 scoring (FN 10/30→3.3 + 5 + 4 = 12.3, High)', u['rapid3']['score'] == 12.3 and u['rapid3']['category'] == 'High severity', json.dumps(u['rapid3']))
        check('RAPID3 bounds 0 and 30', u['rapid3Zero']['score'] == 0 and u['rapid3Max']['score'] == 30)
        check('Crohn PRO-2 daily = 2×stools + 5×pain', u['pro2'] == 16)
        check('PRO-2 thresholds 8/14/34 (Khanna 2015)', u['pro2cats'] == ['Remission range (<8)', 'Mild (8–<14)', 'Mild (8–<14)', 'Moderate (14–<34)', 'Moderate (14–<34)', 'Severe (≥34)'], str(u['pro2cats']))
        check('UC PRO-2 remission rule (SF≤1, RB=0)', u['uc']['category'] == 'Symptomatic remission' and u['uc2']['score'] == 6)
        check('AIP meal compliance', u['mealOK'] is True and set(u['mealBad']) >= {'gluten', 'dairy', 'nightshade'})

        # 2. Ground-truth recovery of planted effects (72 h window)
        e = page.evaluate(ENGINE_JS)
        check('Maya: planted dairy→GI recovered', 'dairy->gi' in e['maya']['allStrong'], str(e['maya']['allStrong']))
        check('James: planted alcohol→pain recovered', 'alcohol->pain' in e['james']['allStrong'], str(e['james']['allStrong']))
        check('Sofia: planted short sleep→fatigue recovered', 'short_sleep->fatigue' in e['sofia']['allStrong'], str(e['sofia']['allStrong']))
        check('Sofia: planted dairy→GI recovered', 'dairy->gi' in e['sofia']['allStrong'])
        planted = {'maya': {'dairy', 'upf'}, 'james': {'alcohol', 'upf', 'missed_med'}, 'sofia': {'short_sleep', 'dairy'}}
        fps = [f'{pid}:{s}' for pid, v in e.items() for s in v['allStrong'] if s.split('->')[0] not in planted[pid]]
        check('No false-positive strong signals on non-planted exposures', not fps, str(fps))
        check('Sofia: nightshade/eggs (planted null) not flagged', not any(s.startswith(('nightshade', 'eggs')) for s in e['sofia']['allStrong']))
        check('Sofia reintroduction: eggs & nightshades tolerated', dict(e['sofia']['reintro']).get('eggs') == 'Tolerated' and dict(e['sofia']['reintro']).get('nightshade') == 'Tolerated', str(e['sofia']['reintro']))

        # 3. End-to-end logging on the personal journal + persistence
        page.select_option('#personaSel', 'me')
        page.goto(base + '/app/index.html#/settings')
        page.select_option('#setCond', 'ra'); page.click('#planForm button[type=submit]')
        page.goto(base + '/app/index.html#/log'); page.wait_for_selector('#mealForm')
        page.click('[data-food="salmon"]'); page.click('[data-food="broccoli"]'); page.click('#mealForm button[type=submit]')
        page.click('[data-tab="symptoms"]'); page.fill('#s-fatigue', '6'); page.fill('#s-sleepHours', '6'); page.click('#symForm button[type=submit]')
        page.click('[data-tab="disease"]'); page.fill('#d-pain', '5'); page.fill('#d-global', '4'); page.click('#proForm button[type=submit]')
        page.click('[data-tab="labs"]'); page.select_option('#labCode', 'crp'); page.fill('#labVal', '7.5'); page.click('#labForm button[type=submit]')
        page.reload(); page.wait_for_selector('main')
        me = page.evaluate("() => { const p = ImmunePlate.state.personas.find(x => x.id==='me'); const d = Object.values(p.days)[0]; return {meals: d.meals.length, fatigue: d.sym && d.sym.fatigue, pro: d.pro && d.pro.score, labs: p.labs.length, cond: p.condition}; }")
        check('E2E: meal, check-in, RAPID3 and lab persisted across reload', me == {'meals': 1, 'fatigue': 6, 'pro': 9, 'labs': 1, 'cond': 'ra'}, str(me))

        # 4. FHIR export
        page.select_option('#personaSel', 'maya')
        bundle = page.evaluate("() => ImmunePlate.toFHIR(ImmunePlate.persona())")
        types = {}
        for en in bundle['entry']:
            types[en['resource']['resourceType']] = types.get(en['resource']['resourceType'], 0) + 1
        check('FHIR bundle contains Patient/Questionnaire/QR/Observation/MedicationStatement', all(t in types for t in ['Patient', 'Questionnaire', 'QuestionnaireResponse', 'Observation', 'MedicationStatement']), str(types))
        labs = [en['resource'] for en in bundle['entry'] if en['resource'].get('category', [{}])[0].get('coding', [{}])[0].get('code') == 'laboratory']
        check('FHIR labs LOINC-coded with UCUM units', labs and all(l['code']['coding'][0]['system'] == 'http://loinc.org' and ('valueQuantity' not in l or l['valueQuantity']['system'] == 'http://unitsofmeasure.org') for l in labs), f'{len(labs)} lab observations')
        check('FHIR synthetic records carry HTEST security label', bundle['entry'][0]['resource']['meta']['security'][0]['code'] == 'HTEST')
        ids = [en['fullUrl'] for en in bundle['entry']]
        check('FHIR fullUrls unique', len(ids) == len(set(ids)))
        try:
            from fhir.resources.R4B.bundle import Bundle
            Bundle.model_validate(bundle) if hasattr(Bundle, 'model_validate') else Bundle.parse_obj(bundle)
            check('FHIR bundle validates against fhir.resources R4B models', True, f"{len(bundle['entry'])} resources")
        except ImportError:
            check('FHIR schema validation (skipped: fhir.resources not installed)', True)
        except Exception as ex:  # noqa: BLE001
            check('FHIR bundle validates against fhir.resources R4B models', False, str(ex)[:600])
        csv = page.evaluate("() => ImmunePlate.toCSV(ImmunePlate.persona())")
        check('CSV export has header and rows', csv.startswith('date,persona,synthetic,domain') and csv.count('\n') > 500, f"{csv.count(chr(10))} rows")

        # 5. Accessibility (axe-core, WCAG 2.0/2.1 A & AA rules)
        axe_path = os.path.join(tempfile.gettempdir(), 'axe.min.js')
        if not os.path.exists(axe_path):
            urllib.request.urlretrieve('https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js', axe_path)
        axe_src = open(axe_path).read()
        total = []
        for pid in ['maya', 'james', 'sofia']:
            page.select_option('#personaSel', pid)
            for r in ['today', 'log', 'insights', 'labs', 'report', 'settings']:
                page.goto(base + '/app/index.html#/' + r); page.wait_for_timeout(250)
                page.evaluate(axe_src)
                v = page.evaluate("async () => (await axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v => v.id + ' (' + v.nodes.length + ')')")
                total += [f'{pid}/{r}: {x}' for x in v]
        check('axe-core: zero WCAG 2.1 A/AA violations on all 18 screens', not total, '; '.join(total[:12]))

        # 6. Offline (service worker)
        page.goto(base + '/app/index.html#/today'); page.wait_for_timeout(1500)
        page.evaluate("() => navigator.serviceWorker.ready")
        page.reload(); page.wait_for_timeout(800)
        ctx.set_offline(True)
        try:
            page.reload(); page.wait_for_selector('.hero', timeout=5000)
            check('Offline: app shell loads with network disabled (service worker)', True)
        except Exception as ex:  # noqa: BLE001
            check('Offline: app shell loads with network disabled (service worker)', False, str(ex)[:200])
        ctx.set_offline(False)

        check('No uncaught page errors', not errors, '; '.join(errors[:5]))
        browser.close()

    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print(f'\n{passed}/{len(RESULTS)} checks passed')
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'last_results.json'), 'w') as f:
        json.dump([{'check': n, 'pass': ok, 'detail': d} for n, ok, d in RESULTS], f, indent=1)
    sys.exit(0 if passed == len(RESULTS) else 1)


if __name__ == '__main__':
    main()
