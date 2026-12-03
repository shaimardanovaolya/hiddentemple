import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {characters,sounds} from './reticle-assets.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),assetRoot=path.resolve(root,'../public/assets');
const zip=file=>gzipSync(fs.readFileSync(file)).toString('base64');
const uri=(file,mime)=>`data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
function assets(){return{
 name:'reticle-offline-assets',
 transformIndexHtml(html){const text=fs.readFileSync(path.join(root,'LICENSES.txt'),'utf8').replaceAll('<','&lt;');return html.replace('</body>','<script type="text/plain" id="third-party-notices">'+text+'</script></body>');},
 resolveId:id=>id==='virtual:reticle-assets'?'\0reticle-assets':null,
 load(id){if(id!=='\0reticle-assets')return;
  const selected=Object.fromEntries(Object.entries(characters).map(([key,s])=>{const folder=path.join(assetRoot,s.folder);return[key,{json:zip(path.join(folder,s.file+'.json')),atlas:zip(path.join(folder,(s.atlas||s.file)+'.atlas')),png:uri(path.join(folder,(s.atlas||s.file)+'.png'),'image/png')}];}));
  const audio=Object.fromEntries(sounds.map(n=>[n,uri(path.join(assetRoot,'Sound',n+'.mp3'),'audio/mpeg')]));
  return 'export default '+JSON.stringify({characters:selected,audio});
 }
};}
export default defineConfig({root:path.join(root,'src'),base:'./',publicDir:false,plugins:[assets(),viteSingleFile()],build:{outDir:path.join(root,'dist'),emptyOutDir:true,target:'es2022',assetsInlineLimit:Infinity,chunkSizeWarningLimit:6000},server:{fs:{allow:[root,assetRoot]}}});
