"""Build the draft ImmunePlate demo video (and the time-coded demo script).

python3 video/make_video.py
Requires: Playwright (Chromium), ffmpeg/ffprobe, macOS `say` (voice: Ava Premium, falls back to Samantha).
Pipeline: synthesize narration per scene → drive the real app with Playwright while recording
1280×720 video, logging the start time of each scene → mix narration at those offsets →
H.264/AAC MP4 with soft English subtitles. Also writes video/demo_script.md with real timecodes.
"""
import json, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
from serve import serve  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

BUILD = os.path.join(HERE, 'build')
OUT = os.path.join(HERE, 'miniUN_io_LLC_ImmunePlate_demo.mp4')
VOICE = 'Ava (Premium)'

CURSOR_JS = r"""
(() => {
  const mk = () => { if (document.getElementById('__cur')) return;
    const c = document.createElement('div'); c.id='__cur';
    c.style.cssText='position:fixed;left:640px;top:360px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(234,88,12,.85);border:3px solid #fff;box-shadow:0 0 0 2px rgba(234,88,12,.5),0 2px 8px rgba(0,0,0,.3);z-index:99999;pointer-events:none;transition:left .55s ease,top .55s ease,transform .15s';
    document.documentElement.appendChild(c); };
  window.__cursor = (x, y) => { mk(); const c = document.getElementById('__cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; };
  window.__tap = () => { const c = document.getElementById('__cur'); if (!c) return; c.style.transform='scale(.6)'; setTimeout(()=>c.style.transform='scale(1)',160); };
  document.addEventListener('DOMContentLoaded', mk);
})();
"""

# ---------------------------------------------------------------- helpers

def pause(s):
    time.sleep(s)


def point(pg, sel, nth=0):
    loc = pg.locator(sel).nth(nth)
    loc.scroll_into_view_if_needed()
    bb = loc.bounding_box()
    pg.evaluate('([x,y]) => window.__cursor(x,y)', [bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2])
    pause(0.65)
    return loc


def click(pg, sel, nth=0, wait=0.6):
    loc = point(pg, sel, nth)
    pg.evaluate('() => window.__tap()')
    loc.click()
    pause(wait)


def select(pg, sel, value, wait=0.8):
    point(pg, sel)
    pg.select_option(sel, value)
    pause(wait)


def scroll_to(pg, sel, block='start', wait=1.0):
    pg.evaluate("([s,b]) => document.querySelector(s).scrollIntoView({behavior:'smooth', block:b})", [sel, block])
    pause(wait)


def scroll_by(pg, y, wait=1.0):
    pg.evaluate("y => window.scrollBy({top:y, behavior:'smooth'})", y)
    pause(wait)


def go(pg, base, path, wait=1.0):
    pg.goto(base + path)
    pause(wait)


def persona(pg, pid):
    select(pg, '#personaSel', pid, 0.8)
    pg.evaluate("() => document.querySelectorAll('.toast').forEach(t=>t.remove())")


# ---------------------------------------------------------------- scenes
SCENES = []


def scene(title, narration, elements):
    def deco(fn):
        SCENES.append({'title': title, 'narration': ' '.join(narration.split()), 'elements': elements, 'fn': fn})
        return fn
    return deco


@scene('Title — participant & app', """Hi. This is ImmunePlate, a working Phase 1 prototype from miniUN io, LLC, for the NIH NOURISH Autoimmunity
Digital Health Challenge. ImmunePlate helps people living with, or at risk of, autoimmune disease see how their own diet affects
their symptoms and immune health.""", ['Participant name', 'App title'])
def s_title(pg, base):
    go(pg, base, '/video/slides.html#s0', 0.5)


@scene('Problem overview', """Autoimmune diseases affect more than eight percent of Americans. Many patients believe food triggers their flares
and restrict their diets without guidance, yet diet trials show that responses differ from person to person. Food diaries, symptom
apps and lab portals are disconnected. ImmunePlate brings them together, and analyzes them for one person at a time.""", ['Problem overview'])
def s_problem(pg, base):
    go(pg, base, '/video/slides.html#s1', 0.5)


@scene('Dashboard — intended user (synthetic Crohn’s persona)', """Everything you'll see uses clearly labelled synthetic patients. This is Maya, a fictional woman with Crohn's disease
who is testing a Mediterranean-style diet. Her dashboard shows diet adherence, her Crohn's PRO-2 score, fecal calprotectin, and
today's check-in. ImmunePlate has already found a personal pattern: on days after dairy, her GI symptoms rise.""", ['Intended users / use case', 'Workflow overview'])
def s_today(pg, base):
    go(pg, base, '/app/index.html#/today', 1.8)
    point(pg, '.kpi', 0); pause(1.2)
    point(pg, '.kpi', 1); pause(1.2)
    point(pg, '.kpi', 2); pause(1.5)
    point(pg, '.insight'); pause(1.0)
    scroll_to(pg, '.insight', 'center', 1.5)


@scene('Diet & nutrition tracking', """Logging a meal takes seconds. Maya taps salmon, quinoa and cheese. ImmunePlate checks the meal against her plan,
tags it for dairy, fibre and omega-3, and flags that dairy is on her suspected-trigger watch list. Honest logging is encouraged,
never judged.""", ['Diet / nutrition tracking'])
def s_meal(pg, base):
    go(pg, base, '/app/index.html#/log', 1.0)
    click(pg, '[data-tab="meal"]')
    select(pg, '#mealType', 'dinner', 0.6)
    click(pg, '#foodQ'); pg.keyboard.type('salm', delay=90); pause(0.5)
    click(pg, '[data-food="salmon"]', wait=0.4)
    pg.fill('#foodQ', ''); pg.dispatch_event('#foodQ', 'input'); pause(0.4)
    click(pg, '[data-food="quinoa"]', wait=0.4)
    click(pg, '[data-food="cheese"]', wait=0.5)
    scroll_to(pg, '#mealForm', 'start', 1.0)
    point(pg, '.callout.info'); pause(2.0)
    click(pg, '#mealForm button[type=submit]', wait=1.2)


@scene('General symptoms (PROMIS-aligned)', """The daily check-in covers general symptoms in PROMIS-aligned domains: fatigue, pain interference, sleep, brain fog,
GI discomfort and stress, plus sleep hours and flares.""", ['General symptoms / health measures'])
def s_sym(pg, base):
    pg.evaluate('window.scrollTo(0,0)'); pause(0.3)
    click(pg, '[data-tab="symptoms"]', wait=0.8)
    for sid, v in [('fatigue', '4'), ('pain', '3'), ('gi', '6')]:
        point(pg, f'#s-{sid}'); pg.fill(f'#s-{sid}', v); pg.dispatch_event(f'#s-{sid}', 'input'); pause(0.5)
    scroll_to(pg, '#s-sleepHours', 'center', 0.8)
    click(pg, '#s-sleepHours'); pg.fill('#s-sleepHours', '6.5'); pause(0.4)
    click(pg, '#symForm button[type=submit]', wait=1.0)


@scene('Disease-specific symptoms (RAPID3 for RA)', """Disease-specific tracking uses validated instruments. James, a synthetic patient with rheumatoid arthritis, completes
RAPID3. The score updates live, with its severity category. Other modules include the Crohn's PRO-2 with the Bristol stool scale,
the Mayo patient-reported score for ulcerative colitis, and lupus, psoriasis and celiac modules.""", ['Disease-specific symptoms', 'Validated instruments'])
def s_disease(pg, base):
    persona(pg, 'james')
    go(pg, base, '/app/index.html#/log', 0.8)
    click(pg, '[data-tab="disease"]', wait=0.8)
    select(pg, '#d-fn0', '1', 0.5)
    select(pg, '#d-fn8', '2', 0.5)
    scroll_to(pg, '#d-pain', 'center', 0.8)
    point(pg, '#d-pain'); pg.fill('#d-pain', '7'); pg.dispatch_event('#d-pain', 'input'); pause(0.8)
    point(pg, '#d-global'); pg.fill('#d-global', '6'); pg.dispatch_event('#d-global', 'input'); pause(0.8)
    point(pg, '#proScore'); pause(2.5)
    pg.fill('#d-pain', '3'); pg.dispatch_event('#d-pain', 'input'); pause(1.5)
    click(pg, '#proForm button[type=submit]', wait=0.8)


@scene('Autoimmune outcomes & immune biomarkers', """Autoimmune outcomes and immune measures are tracked over time. Sofia, a synthetic lupus patient, follows
anti-double-stranded DNA, complement C3 and C4, CRP and vitamin D. Every test is LOINC-coded for interoperability.""", ['Autoimmune outcomes / immune measures'])
def s_labs(pg, base):
    persona(pg, 'sofia')
    go(pg, base, '/app/index.html#/labs', 1.2)
    point(pg, '.card h2', 0); pause(1.5)
    scroll_by(pg, 330, 1.6)
    scroll_by(pg, 330, 1.6)


@scene('N-of-1 insights — lag-window engine', """Now the core: the N-of-1 insights engine. For Maya, choose GI discomfort and a seventy-two-hour lag window. Orange dots
mark dairy days. The lag profile shows the effect peaking one to two days after dairy. Windows switch between twenty-four hours,
seventy-two hours and seven days. The trigger scan adjusts for other foods and diet phase, uses permutation tests, and controls the
false discovery rate, so only dairy stands out.""", ['N-of-1 insights', 'Diet vs symptoms'])
def s_insights(pg, base):
    persona(pg, 'maya')
    go(pg, base, '/app/index.html#/insights', 1.2)
    select(pg, '#outSel', 'gi', 1.0)
    select(pg, '#expSel', 'dairy', 1.0)
    point(pg, 'figure .chart', 0); pause(2.0)
    scroll_to(pg, 'section.grid.g2', 'start', 1.4)
    point(pg, '.chart', 1); pause(1.5)
    click(pg, '[data-lag="1"]', wait=1.4)
    click(pg, '[data-lag="7"]', wait=1.4)
    click(pg, '[data-lag="3"]', wait=1.0)
    point(pg, 'tr.clickable', 0); pause(2.0)


@scene('Null findings & reintroduction challenges', """Sofia believed nightshades caused her lupus flares. Her data show no signal for nightshades. Her strongest driver is
actually short sleep, which predicts next-day fatigue. Her structured reintroduction challenges read out eggs and nightshades as
tolerated. This helps prevent unnecessary restriction.""", ['Actionable personal insights'])
def s_sofia(pg, base):
    persona(pg, 'sofia')
    go(pg, base, '/app/index.html#/insights', 1.0)
    select(pg, '#outSel', 'disease', 0.8)
    select(pg, '#expSel', 'nightshade', 1.0)
    scroll_to(pg, 'section.grid.g2', 'start', 1.4)
    pg.evaluate('window.scrollTo(0,0)'); pause(0.4)
    select(pg, '#outSel', 'fatigue', 0.6)
    select(pg, '#expSel', 'short_sleep', 0.8)
    scroll_to(pg, 'section.grid.g2', 'start', 1.6)
    pg.evaluate("() => { const t=[...document.querySelectorAll('h2')].find(h=>h.textContent.includes('Reintroduction')); t.scrollIntoView({behavior:'smooth',block:'start'}); }"); pause(1.0)
    point(pg, '.badge.ok', 0); pause(1.2)


@scene('Clinician / researcher summary & FHIR export', """For clinicians and researchers, ImmunePlate generates a one-page summary: scores by diet phase, biomarkers, adherence,
medication gaps, and hypotheses with uncertainty. One click exports HL7 FHIR R4, with Patient, QuestionnaireResponse, Observation and
MedicationStatement resources, or a CSV file.""", ['Interoperability', 'Clinician / research use'])
def s_report(pg, base):
    persona(pg, 'maya')
    go(pg, base, '/app/index.html#/report', 1.2)
    scroll_by(pg, 420, 1.4)
    scroll_by(pg, 600, 1.4)
    pg.evaluate("() => document.querySelector('#btnPreview').scrollIntoView({behavior:'smooth', block:'start'})"); pause(1.0)
    click(pg, '#btnPreview', wait=1.0)
    scroll_by(pg, 260, 2.0)
    pg.evaluate('window.scrollTo({top:0,behavior:"smooth"})'); pause(0.8)
    point(pg, '#btnFhir'); pause(1.0)


@scene('Privacy, accessibility, cross-platform', """ImmunePlate is local-first. Data stays on the device, with no account and no tracking. It works offline, scales from phone
to desktop, and passes automated WCAG 2.1 double-A accessibility checks, with large-text and high-contrast modes.""", ['Privacy & security', 'Accessibility'])
def s_privacy(pg, base):
    go(pg, base, '/app/index.html#/settings', 1.0)
    scroll_by(pg, 380, 1.0)
    click(pg, '#prefLarge', wait=1.2)
    click(pg, '#prefContrast', wait=1.4)
    click(pg, '#prefLarge', wait=0.4)
    click(pg, '#prefContrast', wait=0.4)
    pg.set_viewport_size({'width': 400, 'height': 720})
    go(pg, base, '/app/index.html#/today', 2.5)
    pg.set_viewport_size({'width': 1280, 'height': 720}); pause(0.6)


@scene('Users, impact, feasibility, innovation', """ImmunePlate is for people living with or at risk of autoimmune disease, their clinicians and dietitians, and
researchers running diet studies. Impact: personal answers instead of guesswork, and standardized research data. Feasibility: it works
and is tested today, and in Phase 2 becomes native iOS and Android apps, co-designed with a paid patient partner panel. Innovation:
lag-aware, confounder-adjusted personal inference that closes the loop from hypothesis to a structured food challenge.""", ['Intended users', 'Impact', 'Feasibility', 'Innovation'])
def s_ifi(pg, base):
    go(pg, base, '/video/slides.html#s2', 0.5)


@scene('AI disclosure & close', """In line with the challenge rules: AI tools, including Anthropic's Claude, assisted with coding, literature synthesis and
drafting, under Daniel Shih's direction and review, and this narration uses a synthetic voice. ImmunePlate, by miniUN io, LLC.
Thank you.""", ['AI disclosure', 'Participant name'])
def s_close(pg, base):
    go(pg, base, '/video/slides.html#s3', 0.5)


# ---------------------------------------------------------------- pipeline

def dur(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).strip())


def tts():
    voices = subprocess.run(['say', '-v', '?'], capture_output=True, text=True).stdout
    voice = VOICE if VOICE.split(' (')[0] in voices else 'Samantha'
    for i, s in enumerate(SCENES):
        aiff = os.path.join(BUILD, f'n{i:02d}.aiff')
        subprocess.run(['say', '-v', voice, '-r', '192', '-o', aiff, s['narration']], check=True)
        s['audio'] = aiff
        s['audio_dur'] = dur(aiff)
    return voice


def record():
    with serve(8770) as base, sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1280, 'height': 720}, record_video_dir=BUILD, record_video_size={'width': 1280, 'height': 720}, device_scale_factor=1)
        ctx.add_init_script(CURSOR_JS)
        pg = ctx.new_page()
        t0 = time.monotonic()
        for s in SCENES:
            s['start'] = time.monotonic() - t0
            s['fn'](pg, base)
            remaining = s['audio_dur'] + 0.7 - (time.monotonic() - t0 - s['start'])
            if remaining > 0:
                pause(remaining)
            s['end'] = time.monotonic() - t0
        pause(1.0)
        video = pg.video.path()
        ctx.close(); b.close()
    return video


def srt_time(t):
    h, r = divmod(t, 3600); m, s = divmod(r, 60)
    return f'{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)) % 1000:03d}'


def write_srt(path):
    lines, k = [], 1
    for s in SCENES:
        sents = re.split(r'(?<=[.?!:])\s+', s['narration'])
        total = sum(len(x) for x in sents)
        t = s['start'] + 0.15
        for x in sents:
            d = s['audio_dur'] * len(x) / total
            lines += [str(k), f'{srt_time(t)} --> {srt_time(t + d)}', x, '']
            k += 1; t += d
    open(path, 'w').write('\n'.join(lines))


def mux(video, srt):
    inputs, filters = ['-i', video], []
    for i, s in enumerate(SCENES):
        inputs += ['-i', s['audio']]
        ms = int((s['start'] + 0.15) * 1000)
        filters.append(f'[{i + 1}:a]aresample=48000,adelay={ms}|{ms}[a{i}]')
    mix = ''.join(f'[a{i}]' for i in range(len(SCENES))) + f'amix=inputs={len(SCENES)}:normalize=0:dropout_transition=0,volume=1.0[aout]'
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-i', srt, '-filter_complex', ';'.join(filters + [mix]),
           '-map', '0:v', '-map', '[aout]', '-map', f'{len(SCENES) + 1}:s',
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
           '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng',
           '-metadata', 'title=ImmunePlate — miniUN io, LLC — NOURISH Phase 1 demo', '-movflags', '+faststart', OUT]
    subprocess.run(cmd, check=True)


def write_script(voice, total):
    def tc(t):
        return f'{int(t // 60)}:{int(t % 60):02d}'
    md = ['# ImmunePlate — Phase 1 demo video script (time-coded)', '',
          f'**Participant:** miniUN io, LLC · **App:** ImmunePlate · **Target length:** 3–5 min (this cut: {tc(total)}) · **Format:** 1280×720 MP4 (H.264/AAC) with soft English subtitles',
          f'**Draft narration voice:** macOS text-to-speech ("{voice}"), disclosed in the video. Daniel may re-record the narration over the same timeline (see “Re-recording” below).',
          '', 'All patient data shown are **synthetic** (Maya R. — Crohn’s; James T. — rheumatoid arthritis; Sofia L. — lupus).', '',
          '## NIH required-element coverage', '', '| NIH video requirement | Where |', '| --- | --- |']
    req = {'Participant name': 'Participant name', 'App title': 'App title', 'Problem overview': 'Problem overview', 'Diet / nutrition tracking': 'Diet or nutrition tracking',
           'Disease-specific symptoms': 'Disease-specific symptoms', 'General symptoms / health measures': 'General symptoms or health measures',
           'Autoimmune outcomes / immune measures': 'Autoimmune outcomes / immune-related measures', 'Workflow overview': 'Key features & user workflow',
           'Intended users': 'Intended users and use cases', 'Impact': 'Impact', 'Feasibility': 'Feasibility', 'Innovation': 'Innovation', 'AI disclosure': 'AI disclosure (Rule 14; disclosed in narrative too)'}
    for k, label in req.items():
        where = [f'{tc(s["start"])} {s["title"]}' for s in SCENES if k in s['elements']]
        md.append(f'| {label} | {"; ".join(where)} |')
    md += ['', '## Scene-by-scene', '']
    for i, s in enumerate(SCENES):
        md += [f'### {tc(s["start"])}–{tc(s["end"])} · {s["title"]}', '', f'**Narration:** “{s["narration"]}”', '', f'**On screen / clicks:** {ACTIONS[i]}', '']
    md += ['## Re-recording the narration (optional)', '',
           '1. Play `video/miniUN_io_LLC_ImmunePlate_demo.mp4` muted and read each scene’s narration starting at its timecode.',
           '2. Record to `voice.m4a` (any recorder), then: `ffmpeg -i video/miniUN_io_LLC_ImmunePlate_demo.mp4 -i voice.m4a -map 0:v -map 1:a -c:v copy -c:a aac -shortest video/final.mp4`.',
           '3. If narration is now human, update the AI-disclosure sentence about the synthetic voice (video close slide + narrative Section 6).',
           '4. Rebuild everything from scratch with `python3 video/make_video.py`.', '']
    open(os.path.join(HERE, 'demo_script.md'), 'w').write('\n'.join(md))


ACTIONS = [
    'Title slide: ImmunePlate logo, “miniUN io, LLC”, point of contact, “All patient data shown are synthetic”.',
    'Problem slide with four sourced statistics (Miller 2023; Limdi 2016; Lewis 2021; Kaplan 2022).',
    'App opens on Today for Maya (synthetic banner visible). Cursor visits Diet adherence, PRO-2 and Calprotectin tiles, then the “Dairy → GI discomfort · Strong signal” insight card; 30-day timeline below.',
    'Log → Meal. Meal type = Dinner. Type “salm” in search, tap Salmon; clear search; tap Quinoa and Cheese. Green “Fits your plan” plus blue “⚑ dairy is on your watch list” callouts and nutrient line appear. Save meal (toast).',
    'Log → Symptoms. Set Fatigue 4, Pain 3, GI 6 sliders; Sleep 6.5 h; Save check-in.',
    'Switch journal to James (RA). Log → RAPID3 tab. Change two function items, Pain 7, Global 6 → live score/severity box updates; lower pain to 3 → score drops; Save.',
    'Switch to Sofia (SLE). Labs page: anti-dsDNA, C3, C4, CRP, vitamin D trend charts with LOINC codes and typical ranges; scroll.',
    'Switch to Maya. Insights: Symptom = GI discomfort, Food = Dairy. Timeline with phase shading and orange dairy markers; scroll to lag profile (peaks +1d/+2d) and trigger table (only Dairy = Strong signal). Toggle 24 h → 7 days → 72 h.',
    'Switch to Sofia. Insights: Outcome = Lupus index, Food = Nightshades → “No signal” in lag profile and table. Then Outcome = Fatigue, Food = Short sleep → “Strong signal”. Scroll to Reintroduction challenges: Eggs and Nightshades “Tolerated”.',
    'Maya → Report: summary meta, PRO-2 by phase table, timeline, PROMIS table, biomarkers, hypotheses; click “Show bundle preview” to reveal FHIR resource counts and JSON; cursor rests on “⬇ FHIR R4 JSON”.',
    'Settings: toggle Larger text and Higher contrast on/off; then resize to a 400-px phone width to show the responsive mobile layout with bottom tab bar.',
    'Slide: intended users + Impact / Feasibility / Innovation cards.',
    'Closing slide: AI tool usage disclosure, ImmunePlate, miniUN io, LLC, prototype URL, synthetic-data / no-endorsement note.',
]


def main():
    os.makedirs(BUILD, exist_ok=True)
    for f in os.listdir(BUILD):
        os.remove(os.path.join(BUILD, f))
    assert len(ACTIONS) == len(SCENES)
    voice = tts()
    print('narration total', round(sum(s['audio_dur'] for s in SCENES), 1), 's')
    video = record()
    srt = os.path.join(HERE, 'miniUN_io_LLC_ImmunePlate_demo.en.srt')
    write_srt(srt)
    mux(video, srt)
    total = dur(OUT)
    write_script(voice, total)
    meta = {'file': os.path.basename(OUT), 'duration_s': round(total, 1), 'size_mb': round(os.path.getsize(OUT) / 1e6, 1), 'voice': voice,
            'scenes': [{'title': s['title'], 'start': round(s['start'], 1), 'end': round(s['end'], 1)} for s in SCENES]}
    json.dump(meta, open(os.path.join(HERE, 'video_meta.json'), 'w'), indent=1)
    print(json.dumps(meta, indent=1))


if __name__ == '__main__':
    main()
