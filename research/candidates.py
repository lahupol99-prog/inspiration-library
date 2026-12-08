import json
from urllib.parse import urlparse
xm=json.load(open('x_url_map.json'))
def dom(u): return urlparse(u if '://' in u else 'https://'+u).netloc.lower().replace('www.','')
xd={}
for u,v in xm.items(): xd.setdefault(dom(u),(u,v))
X=["likova.space","drone.riotters.com","sobha-privy-collection.com","saifullah.dev","hollywoodexhibit2026.com","experiment.obys.agency","rideradian.com","hirotos.com","hear.ai","venice.inc","orwell.byholm.co","showcase.noomoagency.com","inspiring.nk.studio","unanim.studio","felixrieseberg.com","itomdev.com","modus.fantik.studio","telhaclarke.com.au","vibrant.noomoagency.com","averi.ai","papertiger.com","pedroluzelobos.com","grungeology.org","izum.study","attentionshoppers.net","rylo.com","kolek-beta.vercel.app","pixelkarat.vercel.app","baselinehq.com"]
G={
"SiteInspire":"https://www.siteinspire.com","FWA":"https://thefwa.com","One Page Love":"https://onepagelove.com","Minimal Gallery":"https://minimal.gallery","Httpster":"https://httpster.net","Hoverstat.es":"https://hoverstat.es","Land-book":"https://land-book.com","Landing Love":"https://www.landing.love","Lapa Ninja":"https://www.lapa.ninja","Curated Design":"https://www.curated.design","Dark Mode Design":"https://www.darkmodedesign.com","Footer Design":"https://www.footer.design","SaaS Landing Page":"https://saaslandingpage.com","Best Website Gallery":"https://bestwebsite.gallery","Curator's pick":""}
L={
"SiteInspire":"stripe.press madethought.com wedge.work typical.net albersfoundation.org charles.fr etoile.com blond.cc maisonintegre.com officebenganz.com conwest.com atera.spa berryreader.com under10archive.com typedarkroom.com maximalestudio.com fredericlord.com istdawards.com martinfoucaut.com madebyhusk.com arrova.eu haikoo.org t-able.org/en instituteforpostnaturalstudies.org tacaloa.com",
"FWA":"activetheory.net unseen.co fantasy.co makemepulse.com 4wide.jp unhued.4wide.jp/en michaelbay.studio nk.studio orchestrated.nl profiil.com rackfish.com incredible-space.com cameronduncalfe.com daikifujita.com katiasmet.com discarchive.art expedia.com/route66/ keseysignal.2advanced.com screenagers.io lavidesign.studio olivergareis.com akqa.com 2xa.studio dversostudio.io undreamstudio.com",
"One Page Love":"geoform.co gethoy.app mandl.design ntch.design petrillo.studio sunstill.app soma-health.co tegra.nyc muesli.ing fonting.co yanndo.com danielyesung.com northeasttomato.com onceagain.au notreal.media madebyigor.com justinschueler.com",
"Minimal Gallery":"oblikworks.com halaska.com leslie.world mannadesign.net operaneon.com shapesbyhydro.com/en/ anekdotestudio.dk teriksandersstudio.com mariona.agency/en/ aitormurillo.com gianlucaboccia.me mareksevcik.com dada-montreal.ca julieshannon.com",
"Httpster":"bauhausclock.com counter-forms.com middlename.co.uk ossa.wine patrickmason.studio wam.studio uncut.wtf buffet.digital snohetta.com wiz.io overpass.com makingsoftware.com jackywinter.gallery visualjournal.it",
"Hoverstat.es":"xk.studio lafour.com muda.co othermeans.us threezerofive.studio tiger.exposed softlabor.biz anorakfilm.com anaiis.world becaneparis.com schemamagazine.com",
"Land-book":"zero.inc optimism.io prado.com/en-eu sandbar.com getsphere.com how.studio thayon.com deadwater.fr gob.earth baukit.app/en corridoradvisors.com sparkpark.digital",
"Landing Love":"athleticsnyc.com nekohealth.com/en weareexample.com zero.university monolayer.dev generaladmission.house dmcg.co portresearch.co niceunderground.xyz vonder.ai lettra.dev connorkelly.info peekpaper.com iventions.com exhibition.ofhorse.se film.4wide.jp bfcm.shopify.com zrk.technology fromanother.love martincantonny.com alessandroressia.com",
"Lapa Ninja":"unitedcarriers.com joyco.studio infinitegarden.com handsomefrank.com steel.dev exe.dev fal.ai strawberrybrowser.com offscreencanvas.com maximatherapy.com surya-aditya.com antoniocalvino.com adrienquechon.com carnilove.ashfall.studio okaydev.co shortscut.com kite.new",
"Curated Design":"useplanes.com subframe.com krea.ai/krea-3 bridgemoney.co aren.com inflight.co vendredi-society.com outsidework.design lue.studio byassociationonly.com authier.pm incolume.mx kosinov.com trbn.design santalarch.com dappled.com.au",
"Dark Mode Design":"adriselab.com carbonapp.eu/en hellomatik.com/en limeduo.com nashra.ai pravex.app tale.dev joinvitrine.com mathiasadolfsson.dev",
"Footer Design":"chaosmos.studio inferact.ai terrafirma.inc baseten.co lanternhq.com nooon.studio quangdinh.im luckyairballoon.com trove.quest",
"SaaS Landing Page":"trustly.com telli.com restless.ai relato.com getsymmetry.com crafted.is ratel.sh audienceful.com",
"Best Website Gallery":"mistral.ai paper.design noww.ch schmelzle.de superlogical.com/rex buffmotion.com agentation.com elyx.design",
"Curator's pick":"linear.app stripe.com vercel.com lusion.co igloo.inc bruno-simon.com raycast.com family.co rauno.me basement.studio cuberto.com locomotive.ca darkroom.engineering obys.agency dogstudio.co resend.com apple.com/airpods-pro/ arc.net cosmos.so are.na teenage.engineering nothing.tech poolsuite.net",
}
out=[];seen=set()
for d in X:
    if d in xd:
        u,v=xd[d]; out.append({'url':u,'source':'X · @'+v['account'],'sourceUrl':v['post'],'discovered':v['date']})
    else: print('missing X',d)
for g,s in L.items():
    for d in s.split():
        out.append({'url':'https://'+d+('' if '/' in d else '/'),'source':g,'sourceUrl':G[g]})
res=[]
for o in out:
    k=dom(o['url'])+urlparse(o['url']).path.rstrip('/')
    if k in seen: continue
    seen.add(k); res.append(o)
json.dump(res,open('candidates.json','w'),indent=1); print(len(res))
