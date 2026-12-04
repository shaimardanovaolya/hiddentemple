// Dev tool: rewrites data/level.json in a compact readable layout (short arrays and small objects on one line).
// Usage: node format-level.cjs <level.json> [patch.js]  — patch.js exports (level) => void to change data first.
const fs=require('fs');const path=require('path');
const [file,patch]=process.argv.slice(2);
const L=JSON.parse(fs.readFileSync(file,'utf8'));
if(patch)require(path.resolve(patch))(L);
const prim=v=>v===null||typeof v!=='object';
const inline=v=>JSON.stringify(v).replace(/,/g,', ').replace(/":/g,'": ').replace(/\{/g,'{ ').replace(/\}/g,' }');
function fmt(v,ind){
  if(prim(v))return JSON.stringify(v);
  const pad='  '.repeat(ind+1),end='  '.repeat(ind);
  if(Array.isArray(v)){
    if(v.every(prim))return '['+v.map(x=>JSON.stringify(x)).join(', ')+']';
    if(v.every(x=>Array.isArray(x)&&x.every(prim))){
      const parts=v.map(x=>'['+x.map(y=>JSON.stringify(y)).join(', ')+']');
      const lines=[];let cur='';
      for(const p of parts){if((cur+p).length>90){lines.push(cur.trimEnd());cur='';}cur+=p+', ';}
      lines.push(cur.replace(/, $/,''));
      return '[\n'+lines.map(l=>pad+l).join('\n')+'\n'+end+']';
    }
    if(v.every(x=>Array.isArray(x)))return '[\n'+v.map(x=>pad+inline(x)).join(',\n')+'\n'+end+']';
    return '[\n'+v.map(x=>pad+fmt(x,ind+1)).join(',\n')+'\n'+end+']';
  }
  const ks=Object.keys(v);
  if(ks.every(k=>prim(v[k])||(Array.isArray(v[k])&&v[k].every(prim)))&&inline(v).length<100&&ind>1)return inline(v);
  return '{\n'+ks.map(k=>pad+JSON.stringify(k)+': '+fmt(v[k],ind+1)).join(',\n')+'\n'+end+'}';
}
const out=fmt(L,0)+'\n';JSON.parse(out);fs.writeFileSync(file,out);
