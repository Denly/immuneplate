# ImmunePlate

**Privacy-first, N-of-1 tracking of diet, symptoms and immune outcomes across autoimmune diseases.**
Phase 1 prototype by **miniUN io, LLC** for the NIH *NOURISH: Autoimmunity Digital Health Challenge*.

> ⚠️ All patient data in this prototype are **synthetic** (fictional personas). ImmunePlate is not a medical device and does not give medical advice. No government endorsement is implied.

**Live demo:** https://denly.github.io/immuneplate/ · **Narrative (PDF):** [`narrative/miniUN_io_LLC_ImmunePlate.pdf`](narrative/miniUN_io_LLC_ImmunePlate.pdf) · **Demo video:** [`video/miniUN_io_LLC_ImmunePlate_demo.mp4`](video/miniUN_io_LLC_ImmunePlate_demo.mp4)

## What it does

| Stream | In the prototype |
| --- | --- |
| Diet & nutrition interventions | Tap-to-log meals against a protocol (Mediterranean, AIP elimination → one-food reintroduction, gluten-free, anti-inflammatory, custom). Food tags (gluten, dairy, nightshades, ultra-processed, added sugar, oily fish…), protocol adherence, fibre / added sugar / ω-3 / plant diversity, suspected-trigger watch list. |
| Disease-specific symptoms | RAPID3 (RA), Crohn’s PRO-2 + Bristol Stool Form Scale, UC Mayo PRO-2, SLAQ-informed lupus checklist, psoriasis itch + BSA, celiac GI checklist — with live scoring. |
| General symptoms | PROMIS-domain-aligned 0–10 ratings: fatigue, pain interference, sleep disturbance, brain fog, GI, stress; sleep hours; flares; notes. |
| Autoimmune outcomes & immune measures | CRP, ESR, fecal calprotectin, anti-dsDNA, C3, C4, ANA titer, tTG-IgA, 25-OH vitamin D, ferritin, hemoglobin (LOINC-coded); medication/biologic adherence. |
| N-of-1 analytics | 24 h / 72 h / 7-day lag-window trigger scan, detrended against the person’s own ±7-day baseline, adjusted for co-occurring foods and diet phase (Frisch–Waugh–Lovell), permutation p-values, Benjamini–Hochberg FDR; lag profiles; signal map; phase (ABA) comparison with 95% CIs; reintroduction-challenge read-outs; “no reliable signal” reporting for suspected triggers. |
| Interoperability | One-click HL7 **FHIR R4** Bundle (Patient, Questionnaire, QuestionnaireResponse, Observation w/ LOINC + UCUM, MedicationStatement; HTEST label on synthetic data), CSV export, printable clinician/researcher summary. |
| Privacy & accessibility | Local-first (browser storage only; no account, analytics or third-party scripts), offline PWA, WCAG 2.1 AA-minded UI (axe-core: 0 violations), large-text / high-contrast / reduced-motion modes, chart text summaries + data tables. |

Synthetic personas: **Maya R.** (Crohn’s, Mediterranean, dairy suspicion), **James T.** (RA, Mediterranean, alcohol/ultra-processed food), **Sofia L.** (SLE, AIP elimination → reintroduction). Each has planted effects *and* planted nulls so the analytics can be validated against ground truth. A blank **My journal** is available for live logging.

## Run locally

No build step, no dependencies:

```bash
python3 -m http.server 8000      # from the repo root
open http://localhost:8000/app/  # works in desktop Chrome/Safari/Edge, iOS Safari, Android Chrome
```

Install to a phone home screen via the browser’s *Add to Home Screen*; it then works offline.

## Repository layout

```
app/                 Progressive web app (HTML/CSS/ES modules, no framework)
  js/instruments.js  Instruments, scoring rules, biomarkers (LOINC), foods, diet protocols
  js/synthetic.js    Deterministic 90-day synthetic journeys with planted effects
  js/analytics.js    N-of-1 lag-window engine, phase & reintroduction analysis
  js/fhir.js         FHIR R4 + CSV export
  js/charts.js       Accessible SVG charts
  js/app.js          UI / router
narrative/           Phase 1 narrative source (HTML), figures, Carlito fonts (OFL), PDF + build/verify script
video/               Demo video, time-coded script, subtitles, slides, build script
tests/test_app.py    23 automated checks (scoring, ground-truth recovery, E2E, FHIR, axe-core, offline)
scripts/             Local server + figure capture helpers
```

## Tests and builds

```bash
pip install playwright pymupdf fhir.resources eval_type_backport && python3 -m playwright install chromium
python3 tests/test_app.py          # 23/23 checks
python3 narrative/build_pdf.py     # builds + verifies the ≤6-page, 1-inch-margin, ≥11-pt PDF
python3 scripts/capture_figures.py # regenerates narrative screenshots
python3 video/make_video.py        # macOS: narration (say) + Playwright recording + ffmpeg mux
```

## Scientific basis

Instrument scoring is implemented from the primary sources (Pincus 2008 RAPID3; Khanna 2015 PRO-2; Schroeder 1987 Mayo; Karlson 2003 SLAQ; Lewis & Heaton 1997 Bristol; Cella 2010 PROMIS). Item wording is paraphrased pending licensing. Full, DOI-verified references are in the narrative PDF.

## AI tool usage disclosure

AI tools (Anthropic Claude, Claude Opus model, via Claude Code) assisted with prototype code, literature synthesis, drafting the narrative and video script, and the draft video’s synthetic narration, under the direction and review of Daniel Shih (miniUN io, LLC). See narrative Section 6.

## License

© 2026 miniUN io, LLC. All rights reserved. Carlito fonts © The Carlito Project Authors, SIL Open Font License 1.1 (`narrative/fonts/OFL.txt`).
