# ImmunePlate — Phase 1 demo video script (time-coded)

**Participant:** miniUN io, LLC · **App:** ImmunePlate · **Target length:** 3–5 min (this cut: 4:28) · **Format:** 1280×720 MP4 (H.264/AAC) with soft English subtitles
**Draft narration voice:** macOS text-to-speech ("Ava (Premium)"), disclosed in the video. Daniel may re-record the narration over the same timeline (see “Re-recording” below).

All patient data shown are **synthetic** (Maya R. — Crohn’s; James T. — rheumatoid arthritis; Sofia L. — lupus).

## NIH required-element coverage

| NIH video requirement | Where |
| --- | --- |
| Participant name | 0:00 Title — participant & app; 4:09 AI disclosure & close |
| App title | 0:00 Title — participant & app |
| Problem overview | 0:18 Problem overview |
| Diet or nutrition tracking | 1:01 Diet & nutrition tracking |
| Disease-specific symptoms | 1:31 Disease-specific symptoms (RAPID3 for RA) |
| General symptoms or health measures | 1:19 General symptoms (PROMIS-aligned) |
| Autoimmune outcomes / immune-related measures | 1:54 Autoimmune outcomes & immune biomarkers |
| Key features & user workflow | 0:39 Dashboard — intended user (synthetic Crohn’s persona) |
| Intended users and use cases | 3:38 Users, impact, feasibility, innovation |
| Impact | 3:38 Users, impact, feasibility, innovation |
| Feasibility | 3:38 Users, impact, feasibility, innovation |
| Innovation | 3:38 Users, impact, feasibility, innovation |
| AI disclosure (Rule 14; disclosed in narrative too) | 4:09 AI disclosure & close |

## Scene-by-scene

### 0:00–0:18 · Title — participant & app

**Narration:** “Hi. This is ImmunePlate, a working Phase 1 prototype from miniUN io, LLC, for the NIH NOURISH Autoimmunity Digital Health Challenge. ImmunePlate helps people living with, or at risk of, autoimmune disease see how their own diet affects their symptoms and immune health.”

**On screen / clicks:** Title slide: ImmunePlate logo, “miniUN io, LLC”, point of contact, “All patient data shown are synthetic”.

### 0:18–0:39 · Problem overview

**Narration:** “Autoimmune diseases affect more than eight percent of Americans. Many patients believe food triggers their flares and restrict their diets without guidance, yet diet trials show that responses differ from person to person. Food diaries, symptom apps and lab portals are disconnected. ImmunePlate brings them together, and analyzes them for one person at a time.”

**On screen / clicks:** Problem slide with four sourced statistics (Miller 2023; Limdi 2016; Lewis 2021; Kaplan 2022).

### 0:39–1:01 · Dashboard — intended user (synthetic Crohn’s persona)

**Narration:** “Everything you'll see uses clearly labelled synthetic patients. This is Maya, a fictional woman with Crohn's disease who is testing a Mediterranean-style diet. Her dashboard shows diet adherence, her Crohn's PRO-2 score, fecal calprotectin, and today's check-in. ImmunePlate has already found a personal pattern: on days after dairy, her GI symptoms rise.”

**On screen / clicks:** App opens on Today for Maya (synthetic banner visible). Cursor visits Diet adherence, PRO-2 and Calprotectin tiles, then the “Dairy → GI discomfort · Strong signal” insight card; 30-day timeline below.

### 1:01–1:19 · Diet & nutrition tracking

**Narration:** “Logging a meal takes seconds. Maya taps salmon, quinoa and cheese. ImmunePlate checks the meal against her plan, tags it for dairy, fibre and omega-3, and flags that dairy is on her suspected-trigger watch list. Honest logging is encouraged, never judged.”

**On screen / clicks:** Log → Meal. Meal type = Dinner. Type “salm” in search, tap Salmon; clear search; tap Quinoa and Cheese. Green “Fits your plan” plus blue “⚑ dairy is on your watch list” callouts and nutrient line appear. Save meal (toast).

### 1:19–1:31 · General symptoms (PROMIS-aligned)

**Narration:** “The daily check-in covers general symptoms in PROMIS-aligned domains: fatigue, pain interference, sleep, brain fog, GI discomfort and stress, plus sleep hours and flares.”

**On screen / clicks:** Log → Symptoms. Set Fatigue 4, Pain 3, GI 6 sliders; Sleep 6.5 h; Save check-in.

### 1:31–1:54 · Disease-specific symptoms (RAPID3 for RA)

**Narration:** “Disease-specific tracking uses validated instruments. James, a synthetic patient with rheumatoid arthritis, completes RAPID3. The score updates live, with its severity category. Other modules include the Crohn's PRO-2 with the Bristol stool scale, the Mayo patient-reported score for ulcerative colitis, and lupus, psoriasis and celiac modules.”

**On screen / clicks:** Switch journal to James (RA). Log → RAPID3 tab. Change two function items, Pain 7, Global 6 → live score/severity box updates; lower pain to 3 → score drops; Save.

### 1:54–2:11 · Autoimmune outcomes & immune biomarkers

**Narration:** “Autoimmune outcomes and immune measures are tracked over time. Sofia, a synthetic lupus patient, follows anti-double-stranded DNA, complement C3 and C4, CRP and vitamin D. Every test is LOINC-coded for interoperability.”

**On screen / clicks:** Switch to Sofia (SLE). Labs page: anti-dsDNA, C3, C4, CRP, vitamin D trend charts with LOINC codes and typical ranges; scroll.

### 2:11–2:39 · N-of-1 insights — lag-window engine

**Narration:** “Now the core: the N-of-1 insights engine. For Maya, choose GI discomfort and a seventy-two-hour lag window. Orange dots mark dairy days. The lag profile shows the effect peaking one to two days after dairy. Windows switch between twenty-four hours, seventy-two hours and seven days. The trigger scan adjusts for other foods and diet phase, uses permutation tests, and controls the false discovery rate, so only dairy stands out.”

**On screen / clicks:** Switch to Maya. Insights: Symptom = GI discomfort, Food = Dairy. Timeline with phase shading and orange dairy markers; scroll to lag profile (peaks +1d/+2d) and trigger table (only Dairy = Strong signal). Toggle 24 h → 7 days → 72 h.

### 2:39–2:58 · Null findings & reintroduction challenges

**Narration:** “Sofia believed nightshades caused her lupus flares. Her data show no signal for nightshades. Her strongest driver is actually short sleep, which predicts next-day fatigue. Her structured reintroduction challenges read out eggs and nightshades as tolerated. This helps prevent unnecessary restriction.”

**On screen / clicks:** Switch to Sofia. Insights: Outcome = Lupus index, Food = Nightshades → “No signal” in lag profile and table. Then Outcome = Fatigue, Food = Short sleep → “Strong signal”. Scroll to Reintroduction challenges: Eggs and Nightshades “Tolerated”.

### 2:58–3:21 · Clinician / researcher summary & FHIR export

**Narration:** “For clinicians and researchers, ImmunePlate generates a one-page summary: scores by diet phase, biomarkers, adherence, medication gaps, and hypotheses with uncertainty. One click exports HL7 FHIR R4, with Patient, QuestionnaireResponse, Observation and MedicationStatement resources, or a CSV file.”

**On screen / clicks:** Maya → Report: summary meta, PRO-2 by phase table, timeline, PROMIS table, biomarkers, hypotheses; click “Show bundle preview” to reveal FHIR resource counts and JSON; cursor rests on “⬇ FHIR R4 JSON”.

### 3:21–3:38 · Privacy, accessibility, cross-platform

**Narration:** “ImmunePlate is local-first. Data stays on the device, with no account and no tracking. It works offline, scales from phone to desktop, and passes automated WCAG 2.1 double-A accessibility checks, with large-text and high-contrast modes.”

**On screen / clicks:** Settings: toggle Larger text and Higher contrast on/off; then resize to a 400-px phone width to show the responsive mobile layout with bottom tab bar.

### 3:38–4:09 · Users, impact, feasibility, innovation

**Narration:** “ImmunePlate is for people living with or at risk of autoimmune disease, their clinicians and dietitians, and researchers running diet studies. Impact: personal answers instead of guesswork, and standardized research data. Feasibility: it works and is tested today, and in Phase 2 becomes native iOS and Android apps, co-designed with a paid patient partner panel. Innovation: lag-aware, confounder-adjusted personal inference that closes the loop from hypothesis to a structured food challenge.”

**On screen / clicks:** Slide: intended users + Impact / Feasibility / Innovation cards.

### 4:09–4:27 · AI disclosure & close

**Narration:** “In line with the challenge rules: AI tools, including Anthropic's Claude, assisted with coding, literature synthesis and drafting, under Daniel Shih's direction and review, and this narration uses a synthetic voice. ImmunePlate, by miniUN io, LLC. Thank you.”

**On screen / clicks:** Closing slide: AI tool usage disclosure, ImmunePlate, miniUN io, LLC, prototype URL, synthetic-data / no-endorsement note.

## Re-recording the narration (optional)

1. Play `video/miniUN_io_LLC_ImmunePlate_demo.mp4` muted and read each scene’s narration starting at its timecode.
2. Record to `voice.m4a` (any recorder), then: `ffmpeg -i video/miniUN_io_LLC_ImmunePlate_demo.mp4 -i voice.m4a -map 0:v -map 1:a -c:v copy -c:a aac -shortest video/final.mp4`.
3. If narration is now human, update the AI-disclosure sentence about the synthetic voice (video close slide + narrative Section 6).
4. Rebuild everything from scratch with `python3 video/make_video.py`.
