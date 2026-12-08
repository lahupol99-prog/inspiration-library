const { chromium } = require('playwright');
const fs=require('fs');
(async()=>{
 const urls=process.argv.slice(2);
 const b=await chromium.launch();
 const ctx=await b.newContext({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',viewport:{width:1440,height:900}});
 const out={};
 await Promise.all(urls.map(async u=>{
  const p=await ctx.newPage();
  try{ await p.goto(u,{waitUntil:'domcontentloaded',timeout:30000}); await p.waitForTimeout(4000);
   for(let i=0;i<3;i++){await p.mouse.wheel(0,3000);await p.waitForTimeout(800);}
   out[u]={title:await p.title(),links:await p.$$eval('a[href]',as=>as.map(a=>[a.href,(a.innerText||a.title||'').trim().slice(0,60)]))};
  }catch(e){out[u]={err:String(e).slice(0,200)}}
  await p.close();
 }));
 fs.writeFileSync(process.env.OUT||'links.json',JSON.stringify(out,null,1));
 await b.close();
})();
