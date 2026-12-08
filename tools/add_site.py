#!/usr/bin/env python3
"""Add (or refresh) one site: captures a screenshot, writes WebP thumbs, updates data/sites.json + data/sites.js.
Requires: node + playwright (npm i playwright && npx playwright install chromium) and Python Pillow.
Usage (from project root):
  python3 tools/add_site.py https://example.com --name "Example" --desc "What it is." \
     --why "Why it's inspiring." --types "SaaS & Technology" --styles "Minimal & Clean" \
     --elements "Hero Sections" --animation "GSAP" --source "X · @someone" --source-url https://x.com/someone/status/123
"""
import argparse, json, os, re, subprocess, sys, tempfile, datetime
from urllib.parse import urlparse
from PIL import Image, ImageStat
ap = argparse.ArgumentParser()
ap.add_argument('url'); ap.add_argument('--name', required=True); ap.add_argument('--desc', required=True); ap.add_argument('--why', default='')
for k in ('types', 'styles', 'elements', 'animation'): ap.add_argument('--' + k, default='')
ap.add_argument('--source', default='Manual'); ap.add_argument('--source-url', default=''); ap.add_argument('--note', default='')
a = ap.parse_args()
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(root)
tmp = tempfile.mkdtemp(); cand = os.path.join(tmp, 'c.json'); out = os.path.join(tmp, 'o.json')
json.dump([{'url': a.url, 'source': a.source, 'sourceUrl': a.source_url}], open(cand, 'w'))
subprocess.run(['node', 'tools/capture.js', cand, out, tmp, '1'], check=True)
rec = list(json.load(open(out)).values())[0]
dom = urlparse(rec.get('finalUrl') or a.url).netloc.replace('www.', '')
slug = re.sub(r'[^a-z0-9]+', '-', (dom + urlparse(a.url).path).lower()).strip('-')
lib = json.load(open('data/sites.json'))
if any(s['id'] == slug or s['domain'] == dom and urlparse(s['url']).path.rstrip('/') == urlparse(a.url).path.rstrip('/') for s in lib['sites']):
    sys.exit('Already in library: ' + slug)
thumb = image = color = None
png = os.path.join(tmp, rec['slug'] + '.png')
if rec.get('ok') and os.path.exists(png):
    im = Image.open(png).convert('RGB'); w, h = im.size
    nh = int(w / 1.6); im = im.crop((0, 0, w, min(h, nh)))
    color = '#%02x%02x%02x' % tuple(int(c) for c in ImageStat.Stat(im.resize((32, 20))).mean[:3])
    os.makedirs('images/thumbs', exist_ok=True); os.makedirs('images/large', exist_ok=True)
    im.resize((1440, 900)).save(f'images/large/{slug}.webp', quality=72, method=5)
    im.resize((800, 500)).save(f'images/thumbs/{slug}.webp', quality=70, method=5)
    thumb, image = f'images/thumbs/{slug}.webp', f'images/large/{slug}.webp'
else: print('Screenshot failed; the card will use the styled fallback.')
g = rec.get('g', {}); tech = [n for n, ok in [('GSAP', g.get('gsap')), ('ScrollTrigger', g.get('ScrollTrigger')), ('Lenis', g.get('lenis')), ('Three.js', g.get('THREE')), ('Webflow', g.get('webflow')), ('Framer', g.get('framer')), ('Next.js', g.get('next'))] if ok]
sp = lambda s: [x.strip() for x in s.split(',') if x.strip()]
lib['sites'].append({'id': slug, 'name': a.name, 'url': rec.get('finalUrl') or a.url, 'domain': dom, 'description': a.desc, 'why': a.why or a.desc,
  'types': sp(a.types), 'styles': sp(a.styles), 'elements': sp(a.elements), 'animation': sp(a.animation), 'tech': tech, 'source': a.source, 'sourceUrl': a.source_url,
  'dateAdded': datetime.date.today().isoformat(), 'order': len(lib['sites']) + 1, 'preview': 'screenshot' if thumb else 'fallback', 'thumb': thumb, 'image': image,
  'color': color or '#e9e6df', 'animationNote': a.note or None})
json.dump(lib, open('data/sites.json', 'w'), indent=1, ensure_ascii=False)
open('data/sites.js', 'w').write('/* Generated — see README */\nwindow.LIBRARY = ' + json.dumps(lib, ensure_ascii=False) + ';\n')
print('Added', slug, '| detected tech:', tech)
