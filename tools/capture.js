// Usage: node tools/capture.js <candidates.json> <out.json> <rawDir> [concurrency]
// Loads each URL in headless Chromium (1440x900), dismisses common cookie banners,
// screenshots the first viewport and records title/description/detected tech.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [inFile, outFile, rawDir, conc = '6'] = process.argv.slice(2);
const items = JSON.parse(fs.readFileSync(inFile, 'utf8'));
fs.mkdirSync(rawDir, { recursive: true });
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const slug = u => new URL(u).hostname.replace(/^www\./, '').replace(/[^a-z0-9]+/gi, '-') +
  (new URL(u).pathname.replace(/\/$/, '').replace(/[^a-z0-9]+/gi, '-') || '');
const ACCEPT = /^(accept( all)?( cookies)?|allow( all)?( cookies)?|agree( and close)?|i agree|ok|okay|got it|alle akzeptieren|accepter|tout accepter|aceptar|accetta)$/i;
(async () => {
  let browser = await chromium.launch({args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  let ctx;
  const mkctx = async () => { if (!browser.isConnected()) browser = await chromium.launch({args:['--enable-unsafe-swiftshader']}); return browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' }); };
  const queue = items.filter(i => !done[i.url]);
  async function work() {
    while (queue.length) {
      const it = queue.shift(); const s = slug(it.url); const rec = { ...it, slug: s };
      const c = await mkctx(); const page = await c.newPage();
      const hard = setTimeout(() => c.close().catch(() => {}), 55000);
      const scripts = new Set();
      page.on('request', r => { if (r.resourceType() === 'script') scripts.add(r.url()); });
      try {
        const resp = await page.goto(it.url, { waitUntil: 'load', timeout: 40000 }).catch(async e => {
          await page.waitForTimeout(3000); return null; });
        rec.status = resp ? resp.status() : null;
        await page.waitForTimeout(+(process.env.WAIT || 3500));
        // cookie banners
        for (const b of await page.$$('button, a[role=button], [class*=cookie] a, [id*=cookie] a')) {
          try { const t = ((await b.innerText()) || '').trim(); if (ACCEPT.test(t) && await b.isVisible()) { await b.click({ timeout: 1500 }); await page.waitForTimeout(600); break; } } catch {}
        }
        await page.waitForTimeout(1200);
        rec.finalUrl = page.url();
        const info = await page.evaluate(() => {
          const m = n => (document.querySelector(`meta[name="${n}"],meta[property="${n}"]`) || {}).content || '';
          const html = document.documentElement;
          const inline = [...document.scripts].map(s => s.textContent.slice(0, 20000)).join(' ');
          let webgl = 0; document.querySelectorAll('canvas').forEach(c => { try { if (c.getContext('webgl2') || c.getContext('webgl')) webgl++; } catch { webgl++; } });
          return {
            title: document.title, description: m('description') || m('og:description'), ogTitle: m('og:title'),
            siteName: m('og:site_name'), generator: m('generator'), ogImage: m('og:image'),
            g: { gsap: !!window.gsap, ScrollTrigger: !!(window.ScrollTrigger || (window.gsap && window.gsap.plugins && window.gsap.plugins.scrollTrigger)),
              THREE: !!window.THREE, lenis: !!(window.lenis || window.Lenis || html.classList.contains('lenis') || document.querySelector('.lenis')),
              locomotive: html.classList.contains('has-scroll-smooth') || !!document.querySelector('[data-scroll-container]'),
              barba: !!window.barba || !!document.querySelector('[data-barba]'), swup: !!window.swup || !!document.querySelector('#swup'),
              webflow: !!html.getAttribute('data-wf-site'), framer: !!document.querySelector('[data-framer-name],#__framer-badge-container') || /framer/i.test(m('generator')),
              next: !!window.__NEXT_DATA__ || !!document.querySelector('#__next') || !!window.next, nuxt: !!window.__NUXT__ || !!window.$nuxt,
              shopify: !!window.Shopify, wordpress: /wordpress/i.test(m('generator')), webgl, splitText: /SplitText|splitting|split-type/i.test(inline),
              framerMotion: /framer-motion|motion\.dev/i.test(inline), lottie: !!window.lottie || !!document.querySelector('lottie-player,dotlottie-player') },
            bg: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(document.body).color,
            h: document.documentElement.scrollHeight, textLen: document.body.innerText.length
          };
        });
        Object.assign(rec, info);
        rec.scripts = [...scripts].filter(u => /gsap|scrolltrigger|lenis|three|framer|motion|locomotive|barba|swup|webflow|lottie|pixi|ogl|curtains|splitting|split-type|swiper|spline|rive|matter/i.test(u)).map(u => u.split('?')[0].slice(-120));
        await page.screenshot({ path: path.join(rawDir, s + '.png'), timeout: 15000 });
        rec.ok = true;
      } catch (e) { rec.ok = false; rec.err = String(e).slice(0, 200); }
      clearTimeout(hard); await c.close().catch(() => {});
      done[it.url] = rec; fs.writeFileSync(outFile, JSON.stringify(done, null, 1));
      process.stdout.write((rec.ok ? '.' : 'x'));
    }
  }
  await Promise.all(Array.from({ length: +conc }, work));
  await browser.close(); console.log('\ndone', Object.keys(done).length);
})();
