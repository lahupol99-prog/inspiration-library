"""Builds images/ and data/sites.js + data/sites.json from research files.
Run from the project root: python3 tools/build_data.py"""
import json, os, re
from urllib.parse import urlparse, urlunparse, parse_qsl, urlencode
from PIL import Image, ImageStat
R='research'
cap=json.load(open(f'{R}/captured.json'))
ret={v['slug']:v for v in json.load(open(f'{R}/retake_out.json')).values() if v.get('ok')}
by={v['slug']:v for v in cap.values()}
OG=set(json.load(open(f'{R}/og_urls.json')).keys())
RETAKE_BETTER=set("experiment-obys-agency modus-fantik-studio 2xa-studio hollywoodexhibit2026-com alessandroressia-com zrk-technology fromanother-love surya-aditya-com vendredi-society-com bfcm-shopify-com kosinov-com how-studio connorkelly-info becaneparis-com drone-riotters-com madebyigor-com film-4wide-jp martincantonny-com quangdinh-im".split())
RETAKE2={'nothing-tech'}
NOIMG={'activetheory-net','hirotos-com','orwell-byholm-co'}
T={'saas':'SaaS & Technology','agency':'Agency & Creative Studios','portfolio':'Personal Portfolios','ecom':'E-commerce & Retail','arch':'Architecture & Interior','realestate':'Real Estate','fintech':'Finance & Fintech','health':'Healthcare','edu':'Education','corp':'Corporate & B2B','product':'Product Landing Pages','startup':'Startup Websites','culture':'Culture, Media & Events'}
S={'min':'Minimal & Clean','swiss':'Swiss & Editorial','type':'Typography-focused','brut':'Brutalist','exp':'Experimental & Creative','3d':'3D & Immersive','dark':'Dark Theme','lux':'Luxury & Premium','illus':'Illustrative','bento':'Bento Grid','grad':'Modern Gradients','motion':'Motion & Interaction'}
E={'hero':'Hero Sections','nav':'Navigation & Menus','footer':'Creative Footers','pricing':'Pricing Sections','case':'Case Studies','about':'About Pages','contact':'Contact Pages','scroll':'Scroll Animations','micro':'Micro-interactions','layout':'Typography & Layouts'}
A={'gsap':'GSAP','motionlib':'Framer Motion / Motion','st':'Scroll-triggered','lenis':'Lenis smooth scroll','webgl':'WebGL / Three.js','parallax':'Parallax','textreveal':'Text reveals','story':'Interactive storytelling','3dprod':'3D product presentation','transitions':'Page & nav transitions','micro':None}
def clean(u):
    p=urlparse(u); q=[(k,v) for k,v in parse_qsl(p.query) if not k.startswith('utm') and k not in ('ref','via')]
    return urlunparse(p._replace(query=urlencode(q),fragment=''))
def tech(v):
    g=v.get('g',{}); sc=' '.join(v.get('scripts',[])).lower(); t=[]
    if g.get('gsap') or 'gsap' in sc: t.append('GSAP')
    if g.get('ScrollTrigger') or 'scrolltrigger' in sc: t.append('ScrollTrigger')
    if 'splittext' in sc or 'split-type' in sc or g.get('splitText'): t.append('SplitText / Split-type')
    if g.get('lenis') or 'lenis' in sc: t.append('Lenis')
    if g.get('locomotive'): t.append('Locomotive Scroll')
    if g.get('THREE') or re.search(r'three[.-]', sc): t.append('Three.js')
    if g.get('barba'): t.append('Barba.js')
    if g.get('swup'): t.append('Swup')
    if g.get('lottie'): t.append('Lottie')
    if g.get('webflow'): t.append('Webflow')
    if g.get('framer') or 'framerusercontent' in sc: t.append('Framer')
    if g.get('next'): t.append('Next.js')
    if g.get('nuxt'): t.append('Nuxt')
    if g.get('shopify'): t.append('Shopify')
    if g.get('wordpress'): t.append('WordPress')
    return t
TECH2ANIM={'GSAP':'gsap','ScrollTrigger':'st','Lenis':'lenis','Locomotive Scroll':'lenis','Three.js':'webgl','Barba.js':'transitions','Swup':'transitions','SplitText / Split-type':'textreveal','Framer':'motionlib'}
def save(img,slug):
    img=img.convert('RGB'); w,h=img.size; tr=16/10
    if w/h>tr: nw=int(h*tr); img=img.crop(((w-nw)//2,0,(w-nw)//2+nw,h))
    elif w/h<tr: nh=int(w/tr); img=img.crop((0,0,w,nh))
    color='#%02x%02x%02x'%tuple(int(c) for c in ImageStat.Stat(img.resize((32,20))).mean[:3])
    img.resize((1440,900),Image.LANCZOS).save(f'images/large/{slug}.webp','WEBP',quality=72,method=5)
    img.resize((800,500),Image.LANCZOS).save(f'images/thumbs/{slug}.webp','WEBP',quality=70,method=5)
    return color
ANOTES=json.load(open(f'{R}/animation_notes.json'))
sites=[];order=0
for line in open(f'{R}/curation.txt'):
    if not line.strip() or line.startswith('#'): continue
    slug,name,desc,why,ty,st,el,an=[x.strip() for x in line.rstrip('\n').split('|')]
    v=by[slug]; order+=1
    if slug in RETAKE_BETTER and slug in ret: v={**v,**{k:ret[slug][k] for k in ('g','scripts') if k in ret[slug]}}; img=f'{R}/raw_retake/{slug}.png'; pt='screenshot'
    elif slug in RETAKE2: img=f'{R}/raw_retake2/{slug}.png'; pt='screenshot'
    elif slug in OG: img=f'{R}/og/{slug}'; pt='og-image'
    elif slug in NOIMG: img=None; pt='fallback'
    else: img=f'{R}/raw/{slug}.png'; pt='screenshot'
    color=None
    if img:
        try:
            im=Image.open(img); im.seek(0); color=save(im,slug)
        except Exception as e: print('img fail',slug,e); pt='fallback'
    tk=tech(v)
    anim=[a for a in an.split(',') if a]+[x for x in el.split(',') if x and x not in E]
    for t in tk:
        a=TECH2ANIM.get(t)
        if a and a not in anim: anim.append(a)
    src=v['source']; srcurl=v.get('sourceUrl','')
    date=v.get('discovered') or '2026-12-07'
    url=clean(v.get('finalUrl') or v['url'])
    if 'region' in url: url=clean(v['url'])
    sites.append({'id':slug,'name':name,'url':url,'domain':urlparse(url).netloc.replace('www.',''),
      'description':desc,'why':why,'types':[T[x] for x in ty.split(',') if x],'styles':[S[x] for x in st.split(',') if x],
      'elements':[E[x] for x in el.split(',') if x in E],'animation':[A[x] for x in anim if A.get(x)],'tech':tk,
      'source':src,'sourceUrl':srcurl,'dateAdded':date,'order':order,'preview':pt,
      'thumb':f'images/thumbs/{slug}.webp' if pt!='fallback' else None,'image':f'images/large/{slug}.webp' if pt!='fallback' else None,
      'color':color or '#e9e6df','animationNote':ANOTES.get(slug)})
ids=[s['id'] for s in sites]; assert len(ids)==len(set(ids)),'dupe ids'
urls=[s['domain']+urlparse(s['url']).path.rstrip('/') for s in sites]; dup=[u for u in urls if urls.count(u)>1]; assert not dup,dup
RES=json.load(open(f'{R}/resources.json'))
out={'generated':'2026-12-07','sites':sites,'resources':RES,'taxonomy':{'types':list(T.values()),'styles':list(S.values()),'elements':list(E.values()),'animation':[v for v in A.values() if v]}}
json.dump(out,open('data/sites.json','w'),indent=1,ensure_ascii=False)
open('data/sites.js','w').write('/* Generated by tools/build_data.py — edit research/curation.txt or data/sites.json, then rebuild. */\nwindow.LIBRARY = '+json.dumps(out,ensure_ascii=False)+';\n')
print('sites',len(sites),'screens',sum(s['preview']=='screenshot' for s in sites),'og',sum(s['preview']=='og-image' for s in sites),'fallback',sum(s['preview']=='fallback' for s in sites),'resources',len(RES))
missing=[s['id'] for s in sites if s['thumb'] and not os.path.exists(s['thumb'])]; print('missing imgs',missing)
