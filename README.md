# Design Inspiration Library

A personal, locally-runnable library of 221 hand-checked websites for UI/UX designers, plus 49 gallery/tool resources.
**Open `index.html` by double-clicking it** — no server or build step. (Fonts and GSAP load from CDNs; everything degrades gracefully offline.)

## Using it
- **Home** – Website of the Day, featured references, recently viewed/added, motion studies, trending resources, quick category chips.
- **Explore** – search (name, domain, tag, description), filter by Industry / Style / Element / Motion / detected Tech (filters combine; counts update), sort Recently added / A–Z / Z–A / Shuffled. Filters live in the URL, so views are bookmarkable.
- **Motion** – animation library with "what to study" notes and tech badges detected from each page's scripts (GSAP, ScrollTrigger, Lenis, Three.js, Barba…). Filter by technique.
- **Saved** – Favourites plus collections (seeded: Hero Inspiration, SaaS Websites, Creative Animations, Typography, Portfolio Ideas). Create / rename / delete, add/remove sites, auto moodboard strip, JSON export/import backup.
- **Card / modal** – ♡ favourite, + collection, compare (up to 3, side by side), Visit ↗, Copy URL, personal notes (autosaved), related suggestions.
- Shortcuts: `/` search, `R` random site, `Esc` close.
- Everything personal (favourites, collections, notes, recently viewed, compare) is in `localStorage` key `dil:v1` — per browser/profile. Use Export for backups.

## Project layout
```
index.html  css/styles.css  js/app.js
data/sites.js   (window.LIBRARY — used by the page, works on file://)
data/sites.json (same data for other tools)
images/thumbs (800px WebP)  images/large (1440px WebP)
tools/  add_site.py  capture.js  build_data.py  test.js  dumplinks.js
research/  curation.txt resources.json animation_notes.json captured.json x_*.txt (raw X API results) candidates.json …
review/  QA screenshots
```

## Adding / updating sites
Quick way (captures screenshot, detects tech, updates both data files):
```bash
npm i playwright && npx playwright install chromium   # once, in the project folder
pip install pillow                                    # once
python3 tools/add_site.py https://example.com --name "Example" \
  --desc "One-line description" --why "Why it's inspiring" \
  --types "SaaS & Technology" --styles "Minimal & Clean,Dark Theme" \
  --elements "Hero Sections" --animation "GSAP,Scroll-triggered" \
  --source "X · @handle" --source-url https://x.com/handle/status/123 --note "What to study (optional, shows in Motion)"
```
Allowed tag values are listed in `taxonomy` inside `data/sites.json`. To edit an entry just change `data/sites.json`, then regenerate `data/sites.js` (`python3 -c "import json;d=json.load(open('data/sites.json'));open('data/sites.js','w').write('window.LIBRARY = '+json.dumps(d,ensure_ascii=False)+';')"`).
Bulk: put entries in `research/candidates.json`, run `node tools/capture.js research/candidates.json research/captured.json research/raw 6`, write copy in `research/curation.txt` and run `python3 tools/build_data.py` (needs the `research/` raw captures).
Resources (galleries/tools) live in `research/resources.json` / the `resources` array of `data/sites.json`.

## Testing
`python3 -m http.server 8000` then `node tools/test.js http://localhost:8000/index.html` — checks search, combined filters, sort, favourites, collections, notes, compare, persistence across reload, modal, 375/768/1440 layouts, image loading and console errors; screenshots go to `review/`.

## Data notes
- 203 cards use a real headless-Chromium screenshot (1440×900 first viewport); 15 use the site's own `og:image` (heavy WebGL sites that render blank headless — labelled "Preview: site's own social image"); 3 use a styled fallback.
- "Detected tech" comes from the live page's globals/scripts, not guesses. Motion tags and "why it's inspiring" notes are editorial judgements from viewing the screenshots.
- `source` records where the site was found: an X post (with link), or the gallery's front page (SiteInspire, FWA, One Page Love, etc.). "Curator's pick" entries are well-known benchmark sites chosen by the library's author, not found via a feed.
- Screenshots are for reference only; all rights belong to the site owners.
