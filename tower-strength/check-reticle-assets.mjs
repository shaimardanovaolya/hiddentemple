import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {TextureAtlas,AtlasAttachmentLoader,SkeletonJson,Skeleton,Skin,Physics,Texture,AnimationState,AnimationStateData} from '@esotericsoftware/spine-pixi-v8';
import {characters,sounds} from './reticle-assets.mjs';
import {mapAnimations} from './reticle-rules.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),assets=path.resolve(root,'../public/assets');
class TestTexture extends Texture{constructor(){super({width:1024,height:1024});}setFilters(){}setWraps(){}dispose(){}}
let hitEvents=0,emittedEvents=[];
for(const[key,s]of Object.entries(characters)){
 const dir=path.join(assets,s.folder),json=JSON.parse(fs.readFileSync(path.join(dir,s.file+'.json'),'utf8')),atlas=new TextureAtlas(fs.readFileSync(path.join(dir,(s.atlas||s.file)+'.atlas'),'utf8'));
 assert.equal(json.skeleton.spine,key==='chest'?'4.2.37':'4.2.43');
 for(const page of atlas.pages){assert.ok(page.pma);page.setTexture(new TestTexture());}
 const data=new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(json),skeleton=new Skeleton(data),merged=new Skin('test');
 for(const n of s.skins){const source=data.findSkin(n);assert.ok(source,key+' skin '+n);merged.addSkin(source);}skeleton.setSkin(merged);skeleton.setToSetupPose();skeleton.updateWorldTransform(Physics.update);
 const animations=mapAnimations(data.animations.map(a=>a.name));assert.ok(animations.idle);if(key==='hero')assert.ok(animations.attack&&animations.run&&animations.death);if(key==='chest')assert.ok(animations.open);
 const exercise=[animations.attack];if(key==='hero')for(const eventName of ['hit_final','shoot','upgrade']){const clip=Object.entries(json.animations).find(([,a])=>a.events?.some(e=>e.name===eventName))?.[0];if(clip)exercise.push(clip);}
 for(const clip of exercise.filter(Boolean)){const state=new AnimationState(new AnimationStateData(data));state.addListener({event:(entry,event)=>emittedEvents.push(event.data.name)});state.setAnimation(0,clip,false);for(let i=0;i<400;i++){state.update(1/60);state.apply(skeleton);skeleton.updateWorldTransform(Physics.update);}}
 if(key==='boss'){const png=fs.readFileSync(path.join(dir,'archidemon.png'));assert.equal(png.readUInt32BE(16),256);assert.equal(png.readUInt32BE(20),256);}
 hitEvents+=Object.keys(json.events||{}).filter(n=>['hit','hit_final','shoot','upgrade'].includes(n)).length;
}
assert.ok(hitEvents>5);assert.ok(emittedEvents.includes('hit'));assert.ok(emittedEvents.includes('hit_final'));assert.ok(emittedEvents.includes('shoot'));assert.ok(emittedEvents.includes('upgrade'));for(const n of sounds){const p=path.join(assets,'Sound',n+'.mp3');assert.ok(fs.statSync(p).size>500);}
const runtime=JSON.parse(fs.readFileSync(path.join(root,'node_modules/@esotericsoftware/spine-pixi-v8/package.json'),'utf8'));assert.match(runtime.version,/^4\.2\./);
console.log('PASS: all seven original skeletons parsed by Spine 4.2, skins and animation maps, PMA flags, boss 256x256 and nine MP3 files. Chest original export is 4.2.37.');
