"""Build and verify the NOURISH Phase 1 narrative PDF.

python3 narrative/build_pdf.py
Renders narrative.html with headless Chromium (Playwright), US Letter, 1-inch margins,
header "miniUN io, LLC | ImmunePlate" on every page; then verifies with PyMuPDF:
page count <= 6, page size, all body text inside 1-inch margins, every font >= 11 pt,
font family (Calibri or metric-compatible Carlito), header present on every page.
"""
import base64, json, os, sys
import fitz  # PyMuPDF
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'scripts'))
from serve import serve  # noqa: E402

NAME = 'miniUN_io_LLC_ImmunePlate.pdf'
OUT = os.path.join(HERE, NAME)
HEADER_TEXT = 'miniUN io, LLC | ImmunePlate'


def font_b64(name):
    with open(os.path.join(HERE, 'fonts', name), 'rb') as f:
        return base64.b64encode(f.read()).decode()


def build():
    tmp = OUT + '.tmp.pdf'
    with serve(8768) as base, sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        pg.goto(base + '/narrative/narrative.html', wait_until='networkidle')
        pg.evaluate('document.fonts.ready')
        pg.pdf(path=tmp, format='Letter', print_background=True, display_header_footer=False,
               margin={'top': '1in', 'bottom': '1in', 'left': '1in', 'right': '1in'})
        b.close()
    # Stamp header/footer (11 pt Carlito, embedded) in the top/bottom margin of every page.
    doc = fitz.open(tmp)
    reg, bold = os.path.join(HERE, 'fonts', 'Carlito-Regular.ttf'), os.path.join(HERE, 'fonts', 'Carlito-Bold.ttf')
    teal, grey = (0.043, 0.337, 0.314), (0.33, 0.33, 0.33)
    n = doc.page_count
    for i, page in enumerate(doc):
        w, h = page.rect.width, page.rect.height
        page.insert_font(fontname='CarlitoB', fontfile=bold)
        page.insert_font(fontname='CarlitoR', fontfile=reg)
        y = 0.62 * 72
        page.insert_text((72, y), 'miniUN io, LLC', fontname='CarlitoB', fontsize=11, color=teal)
        wb = fitz.Font(fontfile=bold).text_length('miniUN io, LLC', fontsize=11)
        page.insert_text((72 + wb, y), ' | ImmunePlate', fontname='CarlitoR', fontsize=11, color=teal)
        right = 'NOURISH Phase 1 Narrative'
        wr = fitz.Font(fontfile=reg).text_length(right, fontsize=11)
        page.insert_text((w - 72 - wr, y), right, fontname='CarlitoR', fontsize=11, color=grey)
        page.draw_line((72, y + 5), (w - 72, y + 5), color=(0.61, 0.79, 0.76), width=0.6)
        foot = f'Page {i + 1} of {n}'
        wf = fitz.Font(fontfile=reg).text_length(foot, fontsize=11)
        page.insert_text(((w - wf) / 2, h - 0.5 * 72), foot, fontname='CarlitoR', fontsize=11, color=grey)
    doc.set_metadata({'title': 'ImmunePlate — NOURISH Phase 1 Narrative', 'author': 'miniUN io, LLC', 'subject': 'NIH NOURISH: Autoimmunity Digital Health Challenge — Phase 1 narrative proposal', 'creator': 'narrative/build_pdf.py (Chromium + PyMuPDF)'})
    doc.save(OUT, garbage=4, deflate=True)
    os.remove(tmp)


def verify():
    doc = fitz.open(OUT)
    rep = {'file': NAME, 'pages': doc.page_count, 'size_bytes': os.path.getsize(OUT)}
    fonts, min_body, min_any, outside, headers = set(), 99, 99, [], []
    for i, page in enumerate(doc):
        w, h = page.rect.width, page.rect.height
        rep['page_size_in'] = [round(w / 72, 2), round(h / 72, 2)]
        txt = page.get_text()
        headers.append(HEADER_TEXT in ' '.join(txt.split()))
        for blk in page.get_text('dict')['blocks']:
            for line in blk.get('lines', []):
                for sp in line['spans']:
                    if not sp['text'].strip():
                        continue
                    fonts.add(sp['font'])
                    x0, y0, x1, y1 = sp['bbox']
                    in_hdr_ftr = y1 < 72 or y0 > h - 72
                    min_any = min(min_any, sp['size'])
                    if not in_hdr_ftr:
                        min_body = min(min_body, sp['size'])
                        if x0 < 72 - 1 or x1 > w - 72 + 1:
                            outside.append((i + 1, sp['text'][:40], [round(v, 1) for v in sp['bbox']]))
        # images must be inside margins as well
        for img in page.get_image_info():
            x0, y0, x1, y1 = img['bbox']
            if x0 < 71 or x1 > w - 71 or y0 < 71 or y1 > h - 71:
                outside.append((i + 1, 'IMAGE', [round(v, 1) for v in img['bbox']]))
    rep.update({'fonts': sorted(fonts), 'min_font_pt_body': round(min_body, 2), 'min_font_pt_including_header_footer': round(min_any, 2),
                'content_outside_1in_margins': outside[:10], 'header_on_every_page': all(headers)})
    last = doc[-1]
    blocks = [b for b in last.get_text('blocks') if b[3] < last.rect.height - 72]
    rep['last_page_fill_pct'] = round(100 * (max(b[3] for b in blocks) - 72) / (last.rect.height - 144), 1) if blocks else 0
    ok = (rep['pages'] <= 6 and rep['page_size_in'] == [8.5, 11.0] and min_any >= 10.95 and not outside and all(headers)
          and all(('Carlito' in f or 'Calibri' in f) for f in fonts))
    rep['PASS'] = ok
    return rep


if __name__ == '__main__':
    build()
    r = verify()
    print(json.dumps(r, indent=1))
    with open(os.path.join(HERE, 'pdf_verification.json'), 'w') as f:
        json.dump(r, f, indent=1)
    sys.exit(0 if r['PASS'] else 1)
