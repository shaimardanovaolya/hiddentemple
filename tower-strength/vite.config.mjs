import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const folders = ['boss','chest','gal','girl','witch','loot','sound','ui','generated-goblins','generated-cast'];
const images = ['egypt/mummy.png','egypt/kneeling-skeleton.png','egypt/night-desert.jpg','egypt/night-stone.jpg','egypt/night-crown.png','egypt/night-island.png','crypt-sample/v1/wall.jpg','crypt-sample/v1/floor.png','crypt-sample/v2/column.png'];
function bundledAssets(){
  return {
    name:'bundled-game-assets',
    transformIndexHtml(html){const notices=fs.readFileSync(path.join(root,'LICENSES.txt'),'utf8').replaceAll('<','&lt;');return html.replace('</body>','<script type="text/plain" id="third-party-notices">'+notices+'</script></body>');},
    resolveId:id=>id==='virtual:game-assets'?'\0game-assets':null,
    load(id){
      if(id!=='\0game-assets')return;
      const files=[...images];
      for(const folder of folders)for(const name of fs.readdirSync(path.join(root,'assets',folder)))if(/\.(png|jpg|svg|json|atlas|mp3)$/.test(name))files.push(`${folder}/${name}`);
      const types={png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',mp3:'audio/mpeg'};
      const assets=Object.fromEntries(files.map(file=>{
        const bytes=fs.readFileSync(path.join(root,'assets',file)),ext=file.split('.').at(-1);
        return ['assets/'+file,['json','atlas'].includes(ext)?bytes.toString('utf8'):`data:${types[ext]};base64,${bytes.toString('base64')}`];
      }));
      return 'export default '+JSON.stringify(assets);
    }
  };
}
export default defineConfig({
  root:path.join(root,'src'),base:'./',publicDir:false,
  plugins:[bundledAssets(),viteSingleFile()],
  build:{outDir:path.join(root,'dist'),emptyOutDir:true,target:'es2022',assetsInlineLimit:Infinity,chunkSizeWarningLimit:20000},
  server:{fs:{allow:[root]}}
});
