// End-to-end checks: node tools/test.js [baseUrl]
const { chromium } = require('playwright');
const fs = require('fs');
const base = process.argv[2] || 'http://localhost:8765/index.html';
const out = 'review'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errors = []; const bad = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('requestfailed', r => { if (!/fonts\.g|jsdelivr/.test(r.url())) bad.push(r.url()); });
  p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  ok(await p.$eval('h1.display', e => e.textContent.includes('Design Inspiration')), 'homepage title');
  ok(await p.$$eval('#featuredGrid .card', n => n.length) >= 6, 'featured cards');
  ok(await p.$$eval('#recentAdded .card', n => n.length) >= 10, 'recently added');
  ok(await p.$('#sotdWrap .sotd') !== null, 'website of the day');
  await p.screenshot({ path: `${out}/01-home-1440.png` });
  await p.screenshot({ path: `${out}/01b-home-full-1440.png`, fullPage: true });
  // explore + search
  await p.goto(base + '#/explore'); await p.waitForTimeout(800);
  const total = await p.$$eval('#exploreGrid .card', n => n.length);
  ok(total === 24, 'explore first batch 24 (lazy) got ' + total);
  await p.fill('#q', 'portfolio'); await p.waitForTimeout(500);
  const cnt1 = await p.$eval('#resultCount', e => parseInt(e.textContent));
  ok(cnt1 > 5 && cnt1 < 150, 'search portfolio -> ' + cnt1);
  await p.fill('#q', ''); await p.waitForTimeout(400);
  await p.click('.fg-btn[data-fg=style]'); await p.check('.fg-panel input[value="Dark Theme"]'); await p.waitForTimeout(400);
  const cnt2 = await p.$eval('#resultCount', e => parseInt(e.textContent));
  await p.click('.fg-btn[data-fg=type]'); await p.check('.fg-panel input[value="Agency & Creative Studios"]'); await p.waitForTimeout(400);
  const cnt3 = await p.$eval('#resultCount', e => parseInt(e.textContent));
  ok(cnt2 > 0 && cnt3 > 0 && cnt3 < cnt2, `combined filters dark=${cnt2} dark+agency=${cnt3}`);
  const allMatch = await p.evaluate(() => [...document.querySelectorAll('#exploreGrid .card')].every(c => { const s = window.LIBRARY.sites.find(x => x.id === c.dataset.id); return s.styles.includes('Dark Theme') && s.types.includes('Agency & Creative Studios'); }));
  ok(allMatch, 'every result satisfies both filters');
  await p.click('body', { position: { x: 5, y: 600 } });
  await p.selectOption('#sort', 'az'); await p.waitForTimeout(300);
  const names = await p.$$eval('#exploreGrid .card-title', n => n.map(x => x.textContent.trim()));
  ok(names.join() === [...names].sort((a, b) => a.localeCompare(b)).join(), 'A–Z sort');
  ok(p.url().includes('style=') && p.url().includes('sort=az'), 'filters in URL');
  await p.screenshot({ path: `${out}/02-explore-filtered-1440.png` });
  // favourite + collection + notes
  const firstId = await p.$eval('#exploreGrid .card', e => e.dataset.id);
  await p.hover('#exploreGrid .card'); await p.click('#exploreGrid .card .tool.fav');
  await p.click('#exploreGrid .card .tool[data-act=collect]'); await p.check('#collPicker input[data-pc=hero]');
  await p.fill('#pcForm input', 'Test Board'); await p.click('#pcForm button'); await p.waitForTimeout(300);
  await p.click('#exploreGrid .card .thumb'); await p.waitForTimeout(900);
  ok(await p.$eval('#detail', e => !e.hidden), 'detail modal opens');
  ok(await p.$$eval('#detailBody .related .card', n => n.length) === 4, 'related suggestions');
  await p.fill('#noteBox', 'Borrow the type scale'); await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/03-detail-modal-1440.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  ok(await p.$eval('#detail', e => e.hidden), 'modal closes with Esc');
  // compare
  const ids = await p.$$eval('#exploreGrid .card', n => n.slice(1, 3).map(x => x.dataset.id));
  for (const id of ids) { await p.hover(`#exploreGrid .card[data-id="${id}"]`); await p.click(`#exploreGrid .card[data-id="${id}"] .tool.cmp`); }
  await p.click('#compareTray [data-act=opencompare]'); await p.waitForTimeout(800);
  ok(await p.$$eval('#compareBody .cmp-col', n => n.length) === 2, 'compare 2 sites');
  await p.screenshot({ path: `${out}/04-compare-1440.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  // persistence
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('dil:v1')));
  ok(st.favs.includes(firstId), 'favourite persisted');
  ok(st.collections.find(c => c.id === 'hero').items.includes(firstId), 'collection add persisted');
  ok(st.collections.some(c => c.name === 'Test Board' && c.items.includes(firstId)), 'new collection persisted');
  ok(st.notes[firstId] === 'Borrow the type scale', 'note persisted');
  ok(st.recent[0] === firstId, 'recently viewed persisted');
  ok(st.compare.length === 2, 'compare persisted');
  ok(p.url().includes('sort=az') && await p.$eval('#sort', e => e.value) === 'az', 'filters restored on reload');
  await p.goto(base + '#/collections'); await p.waitForTimeout(700);
  ok(await p.$$eval('#collGrid .card', n => n.length) === 1, 'favourites view shows item');
  await p.click('.coll-item[data-coll=hero]'); await p.waitForTimeout(300);
  await p.hover('#collGrid .card'); await p.click('#collGrid .card .tool[data-act=remove]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('dil:v1')).collections.find(c => c.id === 'hero').items.length) === 0, 'remove from collection');
  p.once('dialog', d => d.accept('Renamed Board'));
  await p.click('.coll-item:has-text("Test Board")'); await p.click('[data-act=rename]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('dil:v1')).collections.some(c => c.name === 'Renamed Board')), 'rename collection');
  p.once('dialog', d => d.accept()); await p.click('[data-act=delete]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !JSON.parse(localStorage.getItem('dil:v1')).collections.some(c => c.name === 'Renamed Board')), 'delete collection');
  await p.screenshot({ path: `${out}/05-collections-1440.png` });
  await p.goto(base + '#/motion'); await p.waitForTimeout(900);
  ok(await p.$$eval('.mrow', n => n.length) >= 30, 'motion section rows');
  await p.screenshot({ path: `${out}/06-motion-1440.png` });
  await p.goto(base + '#/resources'); await p.waitForTimeout(500);
  ok(await p.$$eval('.res-card', n => n.length) >= 40, 'resources');
  // random
  await p.goto(base + '#/'); await p.waitForTimeout(600); await p.click('#randomBtn'); await p.waitForTimeout(700);
  ok(await p.$eval('#detail', e => !e.hidden), 'random opens a site'); await p.keyboard.press('Escape');
  // responsive
  for (const [w, h] of [[375, 812], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h }); await p.goto(base + '#/'); await p.waitForTimeout(1000);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(over <= 1, `no horizontal overflow at ${w}px (${over})`);
    await p.screenshot({ path: `${out}/07-home-${w}.png` });
    await p.goto(base + '#/explore'); await p.waitForTimeout(800);
    ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, `explore no overflow at ${w}px`);
    await p.screenshot({ path: `${out}/08-explore-${w}.png` });
    await p.click('#exploreGrid .card .thumb'); await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/09-detail-${w}.png` }); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  }
  // all images resolve
  await p.setViewportSize({ width: 1440, height: 900 });
  const missing = await p.evaluate(async () => { const r = []; for (const s of window.LIBRARY.sites) for (const u of [s.thumb, s.image].filter(Boolean)) { const ok = await new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = u; }); if (!ok) r.push(u); } return r; });
  ok(!missing.length, 'all thumbnails load (' + missing.length + ' missing)');
  ok(!errors.length, 'no console errors ' + JSON.stringify(errors.slice(0, 5)));
  ok(!bad.length, 'no failed local requests ' + JSON.stringify(bad.slice(0, 5)));
  await b.close();
})();
