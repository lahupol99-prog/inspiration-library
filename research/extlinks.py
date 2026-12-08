import re,sys,html
from urllib.parse import urlparse
skip=re.compile(r'(twitter|x\.com|facebook|instagram|linkedin|youtube|google|pinterest|dribbble|behance|github|tiktok|apple\.com|cloudflare|gstatic|jsdelivr|unpkg|fonts|cdn|amazonaws|vimeo|threads|medium|discord|reddit|t\.me|wa\.me|mailto|figma\.com|framer\.com|webflow\.com|ko-fi|buymeacoffee|gumroad|carbonads|stripe|imgix|wp\.com|gravatar|schema\.org|w3\.org|substack|producthunt|spotify|bsky|ghost\.io|typekit|cookiebot|hotjar|ads|doubleclick)',re.I)
for p in sys.argv[1:]:
    t=open(p,errors='ignore').read()
    own=p.split('/')[-1].replace('www_','').split('_')[0]
    hs=set()
    for h in re.findall(r'href=["\']([^"\']+)["\']',t):
        h=html.unescape(h)
        if not h.startswith('http'): continue
        d=urlparse(h).netloc.lower()
        if own in d or skip.search(d): continue
        hs.add(h.split('?ref')[0])
    print('=====',p,len(hs))
    for h in sorted(hs)[:80]: print('  ',h)
