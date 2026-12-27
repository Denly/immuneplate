"""Capture prototype screenshots used as figures in the narrative PDF."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from serve import serve
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'narrative', 'figures')
os.makedirs(OUT, exist_ok=True)
CLEAN = "() => document.querySelectorAll('.toast').forEach(t => t.remove())"

def go(pg, base, persona, route, ui=None):
    pg.goto(base + '/app/index.html#/' + route); pg.wait_for_selector('main .card')
    if pg.evaluate("() => ImmunePlate.state.activeId") != persona:
        pg.select_option('#personaSel', persona); pg.wait_for_timeout(300)
    if ui: pg.evaluate("o => ImmunePlate.setUI(o)", ui)
    pg.wait_for_timeout(300); pg.evaluate(CLEAN)

with serve(8767) as base, sync_playwright() as p:
    b = p.chromium.launch()
    m = b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2)
    pg = m.new_page()
    go(pg, base, 'maya', 'today'); pg.screenshot(path=f'{OUT}/m1_today.png')
    go(pg, base, 'maya', 'log', {'logTab': 'meal', 'mealFoods': ['salmon', 'quinoa', 'cheese']}); pg.evaluate("() => window.scrollTo(0, 300)"); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/m2_meal.png')
    go(pg, base, 'james', 'log', {'logTab': 'disease'}); pg.evaluate("() => document.querySelector('#d-pain').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/m3_rapid3.png')
    go(pg, base, 'sofia', 'labs'); pg.screenshot(path=f'{OUT}/m4_labs.png')
    m.close()
    d = b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=2)
    pg = d.new_page()
    go(pg, base, 'maya', 'insights', {'outcome': 'gi', 'lag': 3, 'exposure': 'dairy'})
    cards = pg.locator('main section.card').first; cards.screenshot(path=f'{OUT}/d1_timeline.png')
    pg.locator('main section.grid.g2').first.screenshot(path=f'{OUT}/d2_lag_scan.png')
    go(pg, base, 'sofia', 'insights', {'outcome': 'fatigue', 'lag': 3, 'exposure': 'short_sleep'})
    pg.locator('main section.card', has_text='Signal map').screenshot(path=f'{OUT}/d3_heatmap.png')
    go(pg, base, 'maya', 'report'); pg.click('#btnPreview'); pg.wait_for_timeout(200); pg.evaluate(CLEAN)
    pg.locator('main section.card').last.screenshot(path=f'{OUT}/d4_fhir.png')
    d.close(); b.close()
print('ok', sorted(os.listdir(OUT)))
