/* Design Inspiration Library — app logic (vanilla JS, no build step) */
(() => {
  'use strict';
  const DATA = window.LIBRARY || { sites: [], resources: [], taxonomy: {} };
  const SITES = DATA.sites;
  const BY_ID = Object.fromEntries(SITES.map(s => [s.id, s]));
  const TAX = DATA.taxonomy;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = () => (!reduced && window.gsap) ? window.gsap : null;

  /* ---------- persistent store ---------- */
  const KEY = 'dil:v1';
  const SEED = [
    ['hero', 'Hero Inspiration'], ['saas', 'SaaS Websites'], ['anim', 'Creative Animations'],
    ['type', 'Typography'], ['portfolio', 'Portfolio Ideas']
  ];
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { s = {}; }
    s.favs ??= []; s.notes ??= {}; s.recent ??= []; s.compare ??= [];
    s.collections ??= SEED.map(([id, name]) => ({ id, name, items: [], created: Date.now() }));
    // drop ids that no longer exist in the dataset
    const ok = id => !!BY_ID[id];
    s.favs = s.favs.filter(ok); s.recent = s.recent.filter(ok); s.compare = s.compare.filter(ok);
    s.collections.forEach(c => c.items = c.items.filter(ok));
    return s;
  }
  let store = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { toast('Could not save (storage full or blocked)'); } updateCounts(); };

  /* ---------- helpers ---------- */
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }
  const isFav = id => store.favs.includes(id);
  const inCompare = id => store.compare.includes(id);
  const initial = name => (name.replace(/[^A-Za-z0-9]/g, '')[0] || '•').toUpperCase();
  const fallback = s => `<div class="fallback" style="--fc:${esc(s.color || '#8a857b')}">${esc(initial(s.name))}<span>${esc(s.domain)}</span></div>`;
  function media(s, large = false) {
    const src = large ? (s.image || s.thumb) : s.thumb;
    if (!src) return fallback(s);
    return `<img src="${esc(src)}" alt="Screenshot of ${esc(s.name)}" loading="lazy" decoding="async" onload="this.classList.add('loaded')" onerror="this.outerHTML=window.__fb('${esc(s.id)}')">`;
  }
  window.__fb = id => fallback(BY_ID[id] || { name: '?', domain: '' });
  const I = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    cmp: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="7" height="14" rx="1.5"/><rect x="14" y="5" width="7" height="14" rx="1.5"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>'
  };
  const srcLink = s => s.sourceUrl ? `<a href="${esc(s.sourceUrl)}" target="_blank" rel="noopener">${esc(s.source)}</a>` : esc(s.source);

  function card(s, opts = {}) {
    const tags = [...s.types.slice(0, 1).map(t => [t, 'type']), ...s.styles.slice(0, 2).map(t => [t, 'style'])];
    const motion = s.animation.length ? `<span class="badge dark">${esc(s.animation[0])}${s.animation.length > 1 ? ' +' + (s.animation.length - 1) : ''}</span>` : '';
    return `<article class="card" data-id="${esc(s.id)}">
      <button class="thumb" data-act="open" aria-label="Open details for ${esc(s.name)}">${media(s)}
        <span class="thumb-over"><span class="badge">${esc(s.domain)}</span>${motion}</span></button>
      <div class="card-tools${isFav(s.id) ? ' on' : ''}">
        ${opts.remove ? `<button class="tool" data-act="remove" title="Remove from this collection" aria-label="Remove">${I.x}</button>` : ''}
        <button class="tool cmp${inCompare(s.id) ? ' on' : ''}" data-act="compare" title="Compare" aria-label="Add to compare" aria-pressed="${inCompare(s.id)}">${I.cmp}</button>
        <button class="tool" data-act="collect" title="Add to collection" aria-label="Add to collection">${I.plus}</button>
        <button class="tool fav${isFav(s.id) ? ' on' : ''}" data-act="fav" title="Favourite" aria-label="Save to favourites" aria-pressed="${isFav(s.id)}">${I.heart}</button>
      </div>
      <div class="card-meta"><div><h3 class="card-title"><button data-act="open">${esc(s.name)}</button></h3><div class="card-domain">${esc(s.domain)}</div></div>
        <a class="visit" href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="Visit ${esc(s.name)}">Visit</a></div>
      ${opts.compact ? '' : `<p class="card-desc">${esc(s.description)}</p>`}
      <div class="tags">${tags.map(([t, k]) => `<button class="tag ${k === 'type' ? 't-type' : ''}" data-act="filter" data-k="${k}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      ${opts.compact ? '' : `<div class="card-src"><span>via ${srcLink(s)}</span><span>${esc(s.dateAdded)}</span></div>`}
    </article>`;
  }

  /* ---------- animations ---------- */
  function animateIn(nodes) {
    const g = G(); if (!g || !nodes.length) return;
    g.from(nodes, { y: 26, opacity: 0, duration: .8, ease: 'power3.out', stagger: .045, clearProps: 'transform,opacity' });
  }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
    const vis = es.filter(e => e.isIntersecting).map(e => e.target);
    vis.forEach(v => io.unobserve(v)); animateIn(vis);
  }, { rootMargin: '0px 0px -40px 0px' }) : null;
  const observe = root => { if (io && G()) $$('.card,.teaser,.mrow,.res-list li', root).forEach(n => io.observe(n)); };

  /* ---------- router ---------- */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    return { view: path || 'home', params: new URLSearchParams(qs || '') };
  }
  function go(view, params) { const qs = params && params.toString(); location.hash = '#/' + (view === 'home' ? '' : view) + (qs ? '?' + qs : ''); }
  let current = '';
  function route() {
    const { view, params } = parseHash();
    const v = ['home', 'explore', 'motion', 'collections', 'resources'].includes(view) ? view : 'home';
    $$('.view').forEach(s => s.hidden = s.dataset.view !== v);
    $$('.mainnav a').forEach(a => a.classList.toggle('active', a.dataset.nav === v));
    if (v === 'explore') { readFilters(params); renderExplore(true); }
    if (v === 'motion') renderMotion();
    if (v === 'collections') renderCollections();
    if (v === 'resources') renderResources();
    if (v === 'home') renderHome();
    if (current !== v) { window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' }); const g = G(); if (g) g.from($(`.view[data-view="${v}"]`), { opacity: 0, y: 12, duration: .5, ease: 'power2.out', clearProps: 'all' }); }
    current = v;
    const site = params.get('site'); if (site && BY_ID[site]) openDetail(site);
  }

  /* ---------- home ---------- */
  const FEATURED = ['stripe-press', 'rideradian-com', 'experiment-obys-agency', 'linear-app', 'geoform-co', 'sobha-privy-collection-com', 'wedge-work', 'raycast-com', 'kolek-beta-vercel-app', 'nekohealth-com-en'].filter(id => BY_ID[id]);
  function siteOfDay() {
    const pool = SITES.filter(s => s.preview === 'screenshot');
    const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
    return pool[(day * 7919) % pool.length];
  }
  let homeDone = false;
  function renderHome() {
    $('#todayLabel').textContent = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const shots = SITES.filter(s => s.preview !== 'fallback').length;
    $('#stats').innerHTML = [[SITES.length, 'Websites'], [DATA.resources.length, 'Resources'], [SITES.filter(s => s.animation.length).length, 'Motion refs'], [new Set(SITES.map(s => s.source.split(' ·')[0])).size, 'Sources']]
      .map(([n, l]) => `<div><dt>${n}</dt><dd>${l}</dd></div>`).join('');
    const countBy = (k, v) => SITES.filter(s => s[k].includes(v)).length;
    $('#quicknav').innerHTML = TAX.types.map(t => `<a class="qchip" href="#/explore?type=${encodeURIComponent(t)}">${esc(t)} <small>${countBy('types', t)}</small></a>`).join('') +
      ['Dark Theme', 'Swiss & Editorial', '3D & Immersive', 'Typography-focused', 'Brutalist', 'Luxury & Premium', 'Illustrative'].map(t => `<a class="qchip style" href="#/explore?style=${encodeURIComponent(t)}">${esc(t)} <small>${countBy('styles', t)}</small></a>`).join('');
    const s = siteOfDay();
    $('#sotdWrap').innerHTML = s ? `<div class="sotd" data-id="${esc(s.id)}">
      <div class="sotd-media" data-act="open" role="button" tabindex="0" aria-label="Open ${esc(s.name)}">${media(s, true)}</div>
      <div><span class="sotd-label">Website of the day</span><h2>${esc(s.name)}</h2>
        <p class="why">${esc(s.why)}</p><p>${esc(s.description)}</p>
        <div class="tags">${[...s.types, ...s.styles].slice(0, 5).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        <div class="sotd-actions"><a class="pill-btn dark" href="${esc(s.url)}" target="_blank" rel="noopener">Visit site ↗</a><button class="pill-btn" data-act="open">Details</button><button class="pill-btn" data-act="fav">${isFav(s.id) ? '♥ Saved' : '♡ Save'}</button></div>
        <p class="mono small muted" style="margin-top:16px">Discovered via ${srcLink(s)}</p></div></div>` : '';
    const coll = ['stripe-press', 'rideradian-com', 'geoform-co', 'raycast-com'].map(id => BY_ID[id]).filter(Boolean);
    $('#mastCollage').innerHTML = coll.map(s => `<div class="mc" data-id="${esc(s.id)}" data-act="open">${media(s)}<span class="badge">${esc(s.name)}</span></div>`).join('');
    $('#featuredGrid').innerHTML = FEATURED.slice(0, 7).map(id => card(BY_ID[id])).join('');
    const recent = [...SITES].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded) || a.order - b.order).slice(0, 12);
    $('#recentAdded').innerHTML = recent.map(s => card(s, { compact: true })).join('');
    renderRecentViewed();
    const mt = SITES.filter(s => s.animationNote && s.preview !== 'fallback').slice(0, 4);
    $('#motionTeaser').innerHTML = mt.map(s => `<button class="teaser" data-id="${esc(s.id)}" data-act="open"><div class="tmedia">${media(s)}</div><div class="tbody"><h3>${esc(s.name)}</h3><p>${esc(s.animationNote)}</p><div class="tags">${s.animation.slice(0, 3).map(a => `<span class="tag">${esc(a)}</span>`).join('')}</div></div></button>`).join('');
    $('#trendingRes').innerHTML = DATA.resources.slice(0, 10).map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener"><span><span class="res-name">${esc(r.name)}</span><span class="res-desc">${esc(r.desc)}</span></span><span class="res-kind">${esc(r.kind)}</span></a></li>`).join('');
    if (!homeDone) {
      homeDone = true; const g = G();
      if (g) {
        g.from('.masthead .reveal', { y: 40, opacity: 0, duration: 1.1, ease: 'power4.out', stagger: .09, clearProps: 'all' });
        g.from('.mast-collage .mc', { y: 80, opacity: 0, rotate: 0, duration: 1.3, ease: 'expo.out', stagger: .12, delay: .2, clearProps: 'opacity,y' });
        const mc = $$('.mast-collage .mc'); const depth = [14, -10, 22, -18];
        addEventListener('pointermove', e => { if (current !== 'home') return; const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
          mc.forEach((m, i) => g.to(m, { x: x * depth[i], y: y * depth[i], duration: 1.2, ease: 'power3.out', overwrite: 'auto' })); }, { passive: true });
      }
    }
    observe($('.view[data-view="home"]'));
  }
  function renderRecentViewed() {
    const w = $('#recentViewedWrap'); const ids = store.recent.slice(0, 10);
    w.hidden = !ids.length; $('#recentViewed').innerHTML = ids.map(id => card(BY_ID[id], { compact: true })).join('');
  }

  /* ---------- explore ---------- */
  const GROUPS = [
    { k: 'type', field: 'types', label: 'Industry', opts: TAX.types },
    { k: 'style', field: 'styles', label: 'Style', opts: TAX.styles },
    { k: 'element', field: 'elements', label: 'Element', opts: TAX.elements },
    { k: 'anim', field: 'animation', label: 'Motion', opts: TAX.animation },
    { k: 'tech', field: 'tech', label: 'Tech', opts: [...new Set(SITES.flatMap(s => s.tech))].sort() }
  ];
  const F = { q: '', sort: 'recent', type: [], style: [], element: [], anim: [], tech: [] };
  let shuffleSeed = Math.random();
  function readFilters(p) {
    F.q = p.get('q') || ''; F.sort = p.get('sort') || 'recent';
    GROUPS.forEach(g => F[g.k] = (p.get(g.k) || '').split('|').filter(Boolean));
    $('#q').value = F.q; $('#sort').value = F.sort;
  }
  function writeFilters() {
    const p = new URLSearchParams();
    if (F.q) p.set('q', F.q); if (F.sort !== 'recent') p.set('sort', F.sort);
    GROUPS.forEach(g => F[g.k].length && p.set(g.k, F[g.k].join('|')));
    history.replaceState(null, '', '#/explore' + (p.toString() ? '?' + p : ''));
  }
  const hay = s => (s._h ??= [s.name, s.domain, s.description, s.why, s.source, ...s.types, ...s.styles, ...s.elements, ...s.animation, ...s.tech].join(' ').toLowerCase());
  function filtered(except) {
    const toks = F.q.toLowerCase().split(/\s+/).filter(Boolean);
    let list = SITES.filter(s => toks.every(t => hay(s).includes(t)) &&
      GROUPS.every(g => g.k === except || !F[g.k].length || F[g.k].some(v => s[g.field].includes(v))));
    if (F.sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (F.sort === 'za') list.sort((a, b) => b.name.localeCompare(a.name));
    else if (F.sort === 'shuffle') { const r = x => { let h = 0; for (const c of x.id + shuffleSeed) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }; list.sort((a, b) => r(a) - r(b)); }
    else list.sort((a, b) => b.dateAdded.localeCompare(a.dateAdded) || a.order - b.order);
    return list;
  }
  function renderFilterGroups() {
    $('#filterGroups').innerHTML = GROUPS.map(g => {
      const base = filtered(g.k);
      return `<div class="fg"><button class="fg-btn" data-fg="${g.k}" aria-expanded="false" aria-haspopup="true">${g.label}${F[g.k].length ? ` <span class="n">${F[g.k].length}</span>` : ''}</button>
      <div class="fg-panel" hidden>${g.opts.map(o => { const c = base.filter(s => s[g.field].includes(o)).length;
        return `<label><input type="checkbox" data-k="${g.k}" value="${esc(o)}" ${F[g.k].includes(o) ? 'checked' : ''}> ${esc(o)} <span class="c">${c}</span></label>`; }).join('')}</div></div>`;
    }).join('');
  }
  let list = [], shown = 0;
  function renderExplore(reset) {
    list = filtered(); shown = 0; $('#exploreGrid').innerHTML = '';
    const open = $('.fg-btn[aria-expanded=true]')?.dataset.fg;
    renderFilterGroups();
    if (open) toggleFg($(`.fg-btn[data-fg="${open}"]`), true);
    const act = GROUPS.flatMap(g => F[g.k].map(v => `<button class="afchip" data-act="unfilter" data-k="${g.k}" data-v="${esc(v)}">${esc(v)} <i>×</i></button>`));
    if (F.q) act.unshift(`<button class="afchip" data-act="unq">“${esc(F.q)}” <i>×</i></button>`);
    $('#activeFilters').innerHTML = act.length ? act.join('') + '<button class="afclear" data-clear>Clear all</button>' : '';
    $('#resultCount').textContent = `${list.length} ${list.length === 1 ? 'website' : 'websites'}${act.length ? ' match' : ''} · ${F.sort === 'az' ? 'A–Z' : F.sort === 'za' ? 'Z–A' : F.sort === 'shuffle' ? 'shuffled' : 'recently added first'}`;
    $('#exploreEmpty').hidden = list.length > 0;
    more();
  }
  function more() {
    if (shown >= list.length) return;
    const chunk = list.slice(shown, shown + 24); shown += chunk.length;
    const tmp = document.createElement('div'); tmp.innerHTML = chunk.map(s => card(s)).join('');
    const nodes = [...tmp.children]; nodes.forEach(n => $('#exploreGrid').appendChild(n)); animateIn(nodes);
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(e => { if (e[0].isIntersecting && current === 'explore') more(); }, { rootMargin: '600px' }).observe($('#sentinel'));
  function toggleFg(btn, force) {
    const panel = btn.nextElementSibling; const open = force ?? btn.getAttribute('aria-expanded') !== 'true';
    $$('.fg-btn').forEach(b => { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; });
    btn.setAttribute('aria-expanded', open); panel.hidden = !open;
  }
  let qT;
  $('#q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { F.q = e.target.value.trim(); writeFilters(); renderExplore(); }, 160); });
  $('#sort').addEventListener('change', e => { F.sort = e.target.value; writeFilters(); renderExplore(); });
  $('#shuffleBtn').addEventListener('click', () => { shuffleSeed = Math.random(); F.sort = 'shuffle'; $('#sort').value = 'shuffle'; writeFilters(); renderExplore(); toast('Shuffled'); });
  $('#filterGroups').addEventListener('change', e => {
    const i = e.target; if (!i.dataset.k) return;
    const arr = F[i.dataset.k]; i.checked ? arr.push(i.value) : arr.splice(arr.indexOf(i.value), 1);
    writeFilters(); renderExplore();
  });
  const homeSearch = $('#homeSearch');
  homeSearch.addEventListener('keydown', e => { if (e.key === 'Enter') { const p = new URLSearchParams(); if (homeSearch.value.trim()) p.set('q', homeSearch.value.trim()); go('explore', p); } });

  /* ---------- motion ---------- */
  let motionFilter = '';
  function renderMotion() {
    const pool = SITES.filter(s => s.animationNote || s.animation.length >= 2)
      .sort((a, b) => (!!b.animationNote - !!a.animationNote) || b.animation.length - a.animation.length);
    $('#motionChips').innerHTML = `<button class="chip${!motionFilter ? ' on' : ''}" data-mf="">All <small>${pool.length}</small></button>` +
      TAX.animation.map(a => { const n = pool.filter(s => s.animation.includes(a)).length; return n ? `<button class="chip${motionFilter === a ? ' on' : ''}" data-mf="${esc(a)}">${esc(a)} <small>${n}</small></button>` : ''; }).join('');
    const rows = pool.filter(s => !motionFilter || s.animation.includes(motionFilter));
    $('#motionList').innerHTML = rows.map((s, i) => `<article class="mrow card" data-id="${esc(s.id)}">
      <span class="num">${String(i + 1).padStart(2, '0')}</span>
      <button class="thumb" data-act="open" aria-label="Open ${esc(s.name)}">${media(s)}</button>
      <div><h3>${esc(s.name)}</h3>
        <div class="techs">${s.tech.filter(t => !/Next|Nuxt|WordPress|Shopify/.test(t)).map(t => `<span class="tech">${esc(t)}</span>`).join('')}${s.animation.map(a => `<span class="tech soft">${esc(a)}</span>`).join('')}</div>
        <p class="note"><b>What to study — </b>${esc(s.animationNote || s.why)}</p>
        <p class="mono small muted">via ${srcLink(s)}</p>
        <div class="mrow-actions"><a class="pill-btn dark" href="${esc(s.url)}" target="_blank" rel="noopener">Open live site ↗</a><button class="pill-btn" data-act="open">Details</button><button class="pill-btn" data-act="fav">${isFav(s.id) ? '♥ Saved' : '♡ Save'}</button><button class="pill-btn" data-act="collect">+ Collect</button></div></div></article>`).join('');
    observe($('#motionList'));
  }
  $('#motionChips').addEventListener('click', e => { const b = e.target.closest('[data-mf]'); if (!b) return; motionFilter = b.dataset.mf; renderMotion(); });

  /* ---------- collections ---------- */
  let activeColl = 'favs';
  function collById(id) { return id === 'favs' ? { id: 'favs', name: 'Favourites', items: store.favs, fixed: true } : store.collections.find(c => c.id === id); }
  function renderCollections() {
    if (!collById(activeColl)) activeColl = 'favs';
    const all = [collById('favs'), ...store.collections];
    $('#collSide').innerHTML = all.map(c => `<button class="coll-item${c.id === activeColl ? ' on' : ''}" data-coll="${esc(c.id)}"><span style="display:flex;align-items:center">${c.id === 'favs' ? '<span class="dot"></span>' : ''}${esc(c.name)}</span><small>${c.items.length}</small></button>`).join('');
    const c = collById(activeColl);
    const imgs = c.items.slice(0, 4).map(id => BY_ID[id]).filter(s => s && s.thumb);
    $('#collHead').innerHTML = `<div><p class="mono small muted" style="margin:0 0 6px">${c.fixed ? 'Default' : 'Collection'} · ${c.items.length} ${c.items.length === 1 ? 'site' : 'sites'}</p><h2>${esc(c.name)}</h2></div>
      <div class="btns">${c.items.length >= 2 ? `<button class="ghost-btn" data-act="cmpcoll">Compare first 3</button>` : ''}${c.fixed ? '' : `<button class="ghost-btn" data-act="rename">Rename</button><button class="ghost-btn" data-act="delete">Delete</button>`}</div>`;
    const grid = $('#collGrid');
    grid.innerHTML = (imgs.length >= 3 ? `<div class="mood" style="grid-column:1/-1">${imgs.map(s => `<div style="background-image:url('${esc(s.thumb)}')"></div>`).join('')}</div>` : '') +
      c.items.map(id => card(BY_ID[id], { remove: true })).join('');
    const empty = $('#collEmpty'); empty.hidden = c.items.length > 0;
    empty.innerHTML = `<p class="h3">${c.fixed ? 'No favourites yet.' : 'This collection is empty.'}</p><p class="muted">Use ♡ or + on any card to save it here.</p><a class="pill-btn dark" href="#/explore">Explore websites</a>`;
    observe(grid);
  }
  $('#collSide').addEventListener('click', e => { const b = e.target.closest('[data-coll]'); if (b) { activeColl = b.dataset.coll; renderCollections(); } });
  function newCollection(name, addId) {
    name = (name || '').trim(); if (!name) return null;
    const c = { id: 'c' + Date.now().toString(36), name, items: addId ? [addId] : [], created: Date.now() };
    store.collections.push(c); save(); return c;
  }
  $('#newCollection').addEventListener('click', () => { const n = prompt('Name your collection', 'Moodboard — '); const c = newCollection(n); if (c) { activeColl = c.id; renderCollections(); toast(`Created “${c.name}”`); } });
  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'inspiration-library-backup.json'; a.click(); URL.revokeObjectURL(a.href);
  });
  $('#importFile').addEventListener('change', async e => {
    try { const d = JSON.parse(await e.target.files[0].text()); localStorage.setItem(KEY, JSON.stringify(d)); store = load(); save(); renderCollections(); toast('Backup imported'); } catch { toast('That file is not a valid backup'); }
  });

  /* ---------- resources ---------- */
  function renderResources() {
    const kinds = [...new Set(DATA.resources.map(r => r.kind))];
    $('#resourceGroups').innerHTML = kinds.map(k => `<section class="res-group"><div class="section-head"><h2 class="h2">${esc(k)}</h2><span class="mono muted">${DATA.resources.filter(r => r.kind === k).length}</span></div>
      <div class="res-cards">${DATA.resources.filter(r => r.kind === k).map(r => `<a class="res-card" href="${esc(r.url)}" target="_blank" rel="noopener"><strong>${esc(r.name)} ↗</strong><span>${esc(r.desc)}</span><small>${esc(new URL(r.url).hostname.replace('www.', ''))} · found via ${esc(r.source)}</small></a>`).join('')}</div></section>`).join('');
  }

  /* ---------- detail modal ---------- */
  let lastFocus;
  function related(s, n = 4) {
    const score = o => o.id === s.id ? -1 : o.types.filter(t => s.types.includes(t)).length * 2 + o.styles.filter(t => s.styles.includes(t)).length * 1.5 + o.animation.filter(t => s.animation.includes(t)).length;
    return SITES.map(o => [score(o), o]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  }
  function openModal(el) {
    lastFocus = document.activeElement; el.hidden = false; document.body.style.overflow = 'hidden';
    const p = $('.modal-panel', el); p.scrollTop = 0; p.focus();
    const g = G(); if (g) { g.fromTo($('.modal-backdrop', el), { opacity: 0 }, { opacity: 1, duration: .3 }); g.fromTo(p, { y: 40, opacity: 0, scale: .985 }, { y: 0, opacity: 1, scale: 1, duration: .55, ease: 'power3.out' }); }
  }
  function closeModal(el) {
    const done = () => { el.hidden = true; if ($$('.modal').every(m => m.hidden)) document.body.style.overflow = ''; lastFocus?.focus?.(); };
    const g = G(); if (g) g.to($('.modal-panel', el), { y: 24, opacity: 0, duration: .25, ease: 'power2.in', onComplete: done }); else done();
  }
  function openDetail(id) {
    const s = BY_ID[id]; if (!s) return;
    store.recent = [id, ...store.recent.filter(x => x !== id)].slice(0, 16); save();
    const block = (t, arr, cls = '') => arr.length ? `<div class="d-block"><h4>${t}</h4><div class="tags">${arr.map(x => `<button class="tag ${cls}" data-act="filter" data-k="${{ 'Industry': 'type', 'Style': 'style', 'Elements': 'element', 'Motion & interaction': 'anim', 'Detected tech': 'tech' }[t]}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>` : '';
    const inColls = store.collections.filter(c => c.items.includes(id)).map(c => c.name);
    $('#detailBody').innerHTML = `<div data-id="${esc(id)}">
      <div class="d-hero">${media(s, true)}${s.preview === 'og-image' ? '<span class="badge pv">Preview: site\'s own social image</span>' : s.preview === 'fallback' ? '<span class="badge pv">Live screenshot unavailable — visit the site</span>' : ''}</div>
      <div class="d-grid"><div>
        <h2 class="d-title" id="dTitle">${esc(s.name)}</h2><div class="d-domain">${esc(s.domain)} · added ${esc(s.dateAdded)}</div>
        <p class="d-desc">${esc(s.description)}</p>
        <p class="d-why">${esc(s.why)}</p>
        ${s.animationNote ? `<div class="d-anim"><h4>Motion — what to study</h4>${esc(s.animationNote)}</div>` : ''}
        <div class="d-actions">
          <a class="pill-btn dark" href="${esc(s.url)}" target="_blank" rel="noopener">Visit website ↗</a>
          <button class="pill-btn" data-act="copy">${I.copy} Copy URL</button>
          <button class="pill-btn${isFav(id) ? ' accent' : ''}" data-act="fav">${isFav(id) ? '♥ Saved' : '♡ Save'}</button>
          <button class="pill-btn" data-act="collect">+ Collection${inColls.length ? ` (${inColls.length})` : ''}</button>
          <button class="pill-btn" data-act="compare">${inCompare(id) ? '✓ In compare' : 'Compare'}</button>
        </div>
        <div class="d-note"><h4 class="mono small muted" style="margin:0 0 6px;text-transform:uppercase;letter-spacing:.1em">Your design notes</h4>
          <textarea id="noteBox" placeholder="What do you want to borrow? Type scale, grid, hover states, transitions…">${esc(store.notes[id] || '')}</textarea><span class="saved" id="noteSaved">${store.notes[id] ? 'Saved locally' : 'Autosaves as you type'}</span></div>
      </div>
      <aside class="d-side">
        ${block('Industry', s.types, 't-type')}${block('Style', s.styles)}${block('Elements', s.elements)}${block('Motion & interaction', s.animation, 't-anim')}${block('Detected tech', s.tech)}
        <div class="d-block"><h4>Source of discovery</h4><p style="margin:0">${srcLink(s)}</p></div>
        ${inColls.length ? `<div class="d-block"><h4>In your collections</h4><p style="margin:0">${inColls.map(esc).join(', ')}</p></div>` : ''}
      </aside></div>
      <div class="related"><div class="section-head"><h3 class="h2" style="font-size:32px">Related <em>inspiration</em></h3></div><div class="grid">${related(s).map(r => card(r, { compact: true })).join('')}</div></div></div>`;
    let nT; $('#noteBox').addEventListener('input', e => { clearTimeout(nT); $('#noteSaved').textContent = 'Saving…'; nT = setTimeout(() => { const v = e.target.value; if (v.trim()) store.notes[id] = v; else delete store.notes[id]; save(); $('#noteSaved').textContent = 'Saved locally'; }, 350); });
    if ($('#detail').hidden) openModal($('#detail'));
    else { $('.modal-panel', $('#detail')).scrollTop = 0; }
  }

  /* ---------- compare ---------- */
  function renderTray() {
    const t = $('#compareTray'); t.hidden = !store.compare.length;
    t.innerHTML = `<span class="mono small">Compare ${store.compare.length}/3</span>${store.compare.map(id => `<span class="mini">${BY_ID[id].thumb ? `<img src="${esc(BY_ID[id].thumb)}" alt="">` : ''}</span>`).join('')}
      <button class="pill-btn" data-act="opencompare" ${store.compare.length < 2 ? 'disabled style="opacity:.5"' : ''}>Compare</button><button class="icon-btn" data-act="clearcompare" aria-label="Clear compare" style="width:34px;height:34px;background:transparent;color:#fff;border-color:rgba(255,255,255,.2)">${I.x}</button>`;
  }
  function openCompare() {
    const items = store.compare.map(id => BY_ID[id]);
    const row = (t, f) => `<div class="cmp-row"><h4>${t}</h4><div class="tags">${f.map(x => `<span class="tag">${esc(x)}</span>`).join('') || '<span class="muted">—</span>'}</div></div>`;
    $('#compareBody').innerHTML = `<h2 class="h2">Compare <em>references</em></h2><div class="cmp-grid" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">${items.map(s => `<div class="cmp-col" data-id="${esc(s.id)}">
      <div class="d-hero">${media(s, true)}</div><h3>${esc(s.name)}</h3><p class="mono small muted" style="margin:0">${esc(s.domain)}</p><p style="margin:0">${esc(s.why)}</p>
      ${row('Industry', s.types)}${row('Style', s.styles)}${row('Elements', s.elements)}${row('Motion', s.animation)}${row('Tech', s.tech)}
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="pill-btn dark" href="${esc(s.url)}" target="_blank" rel="noopener">Visit ↗</a><button class="pill-btn" data-act="compare">Remove</button></div></div>`).join('')}</div>`;
    if ($('#compareModal').hidden) openModal($('#compareModal'));
  }

  /* ---------- collection picker ---------- */
  function openPicker(id, anchor) {
    const p = $('#collPicker');
    p.innerHTML = `<h5>Add to collection</h5>${store.collections.map(c => `<label><input type="checkbox" data-pc="${esc(c.id)}" ${c.items.includes(id) ? 'checked' : ''}> ${esc(c.name)} <span class="mono small muted" style="margin-left:auto">${c.items.length}</span></label>`).join('')}
      <form id="pcForm"><input placeholder="New collection…" aria-label="New collection name" maxlength="40"><button>Add</button></form>`;
    p.dataset.id = id; p.hidden = false;
    const r = anchor.getBoundingClientRect(); const w = 250;
    p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    const h = p.offsetHeight; p.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 8) : r.bottom + 8) + 'px';
    const g = G(); if (g) g.from(p, { y: -6, opacity: 0, duration: .25, ease: 'power2.out' });
    $('#pcForm').addEventListener('submit', e => { e.preventDefault(); const c = newCollection(e.target[0].value, id); if (c) { toast(`Added to “${c.name}”`); openPicker(id, anchor); refresh(); } });
  }
  $('#collPicker').addEventListener('change', e => {
    const cid = e.target.dataset.pc; if (!cid) return; const id = $('#collPicker').dataset.id; const c = store.collections.find(x => x.id === cid);
    if (e.target.checked) { c.items.unshift(id); toast(`Added to “${c.name}”`); } else { c.items = c.items.filter(x => x !== id); toast(`Removed from “${c.name}”`); }
    save(); refresh();
  });

  /* ---------- global actions ---------- */
  function refresh() {
    // re-sync visual state of tools without full re-render
    $$('[data-id]').forEach(el => {
      const id = el.dataset.id;
      $$('.tool.fav', el).forEach(b => { b.classList.toggle('on', isFav(id)); b.setAttribute('aria-pressed', isFav(id)); b.closest('.card-tools')?.classList.toggle('on', isFav(id)); });
      $$('.tool.cmp', el).forEach(b => { b.classList.toggle('on', inCompare(id)); b.setAttribute('aria-pressed', inCompare(id)); });
    });
    if (current === 'collections') renderCollections();
    if (!$('#detail').hidden) { const id = $('#detailBody > div')?.dataset.id; if (id) { const st = $('#detail .modal-panel').scrollTop; openDetail(id); $('#detail .modal-panel').scrollTop = st; } }
    if (current === 'home') { $$('#sotdWrap [data-act=fav], .mrow [data-act=fav]').forEach(b => { const id = b.closest('[data-id]').dataset.id; b.textContent = isFav(id) ? '♥ Saved' : '♡ Save'; }); }
    if (current === 'motion') $$('.mrow [data-act=fav]').forEach(b => { const id = b.closest('[data-id]').dataset.id; b.textContent = isFav(id) ? '♥ Saved' : '♡ Save'; });
    renderTray();
  }
  function updateCounts() { const n = store.favs.length + store.collections.reduce((a, c) => a + c.items.length, 0); $('#savedCount').textContent = store.favs.length || ''; $('#savedCount').title = `${n} saved items`; }
  function random() { const pool = SITES; openDetail(pool[Math.floor(Math.random() * pool.length)].id); }

  document.addEventListener('click', e => {
    if (!e.target.closest('.fg') ) $$('.fg-btn[aria-expanded=true]').forEach(b => toggleFg(b, false));
    if (!e.target.closest('#collPicker') && !e.target.closest('[data-act=collect]')) $('#collPicker').hidden = true;
    const fg = e.target.closest('.fg-btn'); if (fg) { toggleFg(fg); return; }
    if (e.target.closest('[data-clear]')) { GROUPS.forEach(g => F[g.k] = []); F.q = ''; $('#q').value = ''; writeFilters(); renderExplore(); return; }
    if (e.target.closest('[data-close]')) { closeModal(e.target.closest('.modal')); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const host = b.closest('[data-id]'); const id = host?.dataset.id; const act = b.dataset.act;
    switch (act) {
      case 'open': e.preventDefault(); $('#collPicker').hidden = true; openDetail(id); break;
      case 'fav': store.favs = isFav(id) ? store.favs.filter(x => x !== id) : [id, ...store.favs]; save(); toast(isFav(id) ? `Saved ${BY_ID[id].name}` : 'Removed from favourites');
        if (window.gsap && !reduced) gsap.fromTo(b, { scale: .8 }, { scale: 1, duration: .5, ease: 'back.out(3)' }); refresh(); break;
      case 'collect': e.stopPropagation(); openPicker(id, b); break;
      case 'compare':
        if (inCompare(id)) store.compare = store.compare.filter(x => x !== id);
        else { if (store.compare.length >= 3) { toast('Compare holds up to 3 — remove one first'); break; } store.compare.push(id); toast(`Added to compare (${store.compare.length}/3)`); }
        save(); refresh(); if (!$('#compareModal').hidden) store.compare.length >= 1 ? openCompare() : closeModal($('#compareModal')); break;
      case 'opencompare': if (store.compare.length >= 2) openCompare(); break;
      case 'clearcompare': store.compare = []; save(); refresh(); break;
      case 'cmpcoll': store.compare = collById(activeColl).items.slice(0, 3); save(); refresh(); openCompare(); break;
      case 'copy': {
        const u = BY_ID[id].url; const ok = () => toast('URL copied');
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(u).then(ok, () => fallbackCopy(u) && ok()); else { fallbackCopy(u); ok(); }
        break; }
      case 'filter': { const p = new URLSearchParams(); p.set(b.dataset.k, b.dataset.v); $$('.modal').forEach(m => !m.hidden && closeModal(m)); go('explore', p); break; }
      case 'unfilter': F[b.dataset.k] = F[b.dataset.k].filter(v => v !== b.dataset.v); writeFilters(); renderExplore(); break;
      case 'unq': F.q = ''; $('#q').value = ''; writeFilters(); renderExplore(); break;
      case 'remove': { const c = collById(activeColl); if (c.fixed) store.favs = store.favs.filter(x => x !== id); else c.items = c.items.filter(x => x !== id); save(); toast(`Removed from “${c.name}”`); refresh(); break; }
      case 'rename': { const c = collById(activeColl); const n = prompt('Rename collection', c.name); if (n && n.trim()) { c.name = n.trim(); save(); renderCollections(); toast('Renamed'); } break; }
      case 'delete': { const c = collById(activeColl); if (confirm(`Delete “${c.name}”? Saved sites stay in the library.`)) { store.collections = store.collections.filter(x => x !== c); activeColl = 'favs'; save(); renderCollections(); toast('Collection deleted'); } break; }
    }
  });
  function fallbackCopy(t) { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } ta.remove(); return ok; }
  document.addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea,select')) { if (e.key !== 'Escape') return; e.target.blur(); if (!e.target.closest('.modal')) return; }
    if (e.key === 'Escape') { const open = $$('.modal').filter(m => !m.hidden).pop(); if (open) closeModal(open); $('#collPicker').hidden = true; }
    else if (e.key === '/') { e.preventDefault(); focusSearch(); }
    else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) random();
    else if (e.key === 'Enter' && e.target.matches('.sotd-media')) openDetail(e.target.closest('[data-id]').dataset.id);
  });
  function focusSearch() { if (current === 'home') homeSearch.focus(); else { if (current !== 'explore') go('explore'); setTimeout(() => $('#q').focus(), 60); } }
  $('#searchBtn').addEventListener('click', focusSearch);
  $('#randomBtn').addEventListener('click', random);
  $('#clearRecent').addEventListener('click', () => { store.recent = []; save(); renderRecentViewed(); });
  addEventListener('scroll', () => $('#topbar').classList.toggle('scrolled', scrollY > 8), { passive: true });
  addEventListener('hashchange', route);

  updateCounts(); renderTray(); route();
})();
