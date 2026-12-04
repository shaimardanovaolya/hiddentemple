// Dev tool: screenshot a page. Usage: node shot.cjs <url> <out.png> [w] [h]
const {chromium}=require('playwright-core');
(async()=>{const [url,out,w,h]=process.argv.slice(2);
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:+w||1600,height:+h||900}});
const logs=[];p.on('console',m=>logs.push(m.type()+': '+m.text()));p.on('pageerror',e=>logs.push('PAGEERROR '+e.message));
await p.goto(url);await p.waitForFunction(()=>window.__ready,null,{timeout:30000}).catch(()=>logs.push('timeout'));
await p.waitForTimeout(300);await p.screenshot({path:out,fullPage:true});console.log(logs.join('\n'));await b.close();})();
