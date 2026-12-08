import json,sys,re
def load(p):
    t=open(p).read()
    i=t.find('{"data"'); 
    dec=json.JSONDecoder(); obj,_=dec.raw_decode(t[i:]); return obj
def main():
  for p in sys.argv[1:]:
      o=load(p)
      users={u['id']:u['username'] for u in o.get('includes',{}).get('users',[])}
      for d in o.get('data',[]):
          urls=[(u.get('unwound_url') or u.get('expanded_url'), u.get('title','')) for u in d.get('entities',{}).get('urls',[]) if 'x.com' not in (u.get('expanded_url') or '')]
          txt=(d.get('note_tweet') or {}).get('text') or d.get('text')
          print('##',d['id'],d.get('created_at','')[:10],users.get(d.get('author_id'),''),'|',txt.replace('\n',' ')[:200])
          for u,t in urls: print('   ->',u,'|',t[:80])
      print('META',o.get('meta'))

if __name__=='__main__': main()