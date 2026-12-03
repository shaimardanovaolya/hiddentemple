import * as PIXI from 'pixi.js';
import {Spine,SpineTexture,TextureAtlas,AtlasAttachmentLoader,SkeletonJson,Skin} from '@esotericsoftware/spine-pixi-v8';
import {gsap} from 'gsap';
import assets from 'virtual:game-assets';
export {Skin,gsap};
export const ViewMath={
  Math:{Clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),Linear:(a,b,t)=>a+(b-a)*t,
    Easing:{Cubic:{Out:t=>1-(1-t)**3,InOut:t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2}}},
  Display:{Color:{GetColor:(r,g,b)=>(r<<16)|(g<<8)|b}}
};

// Small scene-facing drawing API. All display objects and drawing are native Pixi.
// Keeping the scene's coordinates independent of Pixi preserves the tested MVP rules.
function view(o){
  Object.defineProperties(o,{scaleX:{get(){return this.scale.x;},set(v){this.scale.x=v;}},scaleY:{get(){return this.scale.y;},set(v){this.scale.y=v;}}});
  o.setPosition=function(x,y=x){this.position.set(x,y);return this;};
  o.setScale=function(x,y=x){this.scale.set(x,y);return this;};
  o.setAlpha=function(v){this.alpha=v;return this;};
  o.setVisible=function(v){this.visible=v;return this;};
  o.setDepth=function(v){this.zIndex=v;return this;};
  o.setOrigin=function(x,y=x){if(this.anchor)this.anchor.set(x,y);else this.pivot.set(this.width*x,this.height*y);return this;};
  o.setDisplaySize=function(w,h){this.width=w;this.height=h;return this;};
  o.setAngle=function(v){this.rotation=v*Math.PI/180;return this;};
  o.setRotation=function(v){this.rotation=v;return this;};
  o.setTint=function(v){this.tint=v;return this;};
  o.setScrollFactor=function(v){this.fixed=v===0;return this;};
  o.setMask=function(mask){this.mask=mask;return this;};
  o.add=function(child){this.addChild(child);return this;};
  return o;
}
class Draw extends PIXI.Graphics{
  constructor(){super();view(this);this.paint={color:0xffffff,alpha:1};this.pen={width:1,color:0xffffff,alpha:1};}
  fillStyle(color,alpha=1){this.paint={color,alpha};return this;}
  lineStyle(width,color,alpha=1){this.pen={width,color,alpha};return this;}
  fillRect(x,y,w,h){return this.rect(x,y,w,h).fill(this.paint);}
  fillRoundedRect(x,y,w,h,r){return this.roundRect(x,y,w,h,r).fill(this.paint);}
  strokeRoundedRect(x,y,w,h,r){return this.roundRect(x,y,w,h,r).stroke(this.pen);}
  fillCircle(x,y,r){return this.circle(x,y,r).fill(this.paint);}
  strokeCircle(x,y,r){return this.circle(x,y,r).stroke(this.pen);}
  fillEllipse(x,y,w,h){return this.ellipse(x,y,w/2,h/2).fill(this.paint);}
  strokeEllipse(x,y,w,h){return this.ellipse(x,y,w/2,h/2).stroke(this.pen);}
  fillPoints(points,closed=true){this.poly(points.flatMap(p=>[p.x,p.y]),closed).fill(this.paint);return this;}
  strokePoints(points,closed=false){if(!points.length)return this;this.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))this.lineTo(p.x,p.y);if(closed)this.closePath();return this.stroke(this.pen);}
  lineBetween(x,y,a,b){return this.moveTo(x,y).lineTo(a,b).stroke(this.pen);}
  beginPath(){this.context.beginPath();return this;}
  strokePath(){return this.stroke(this.pen);}
  createGeometryMask(){this.visible=true;return this;}
}
class Signals{
  constructor(){this.events=new Map();}
  on(name,fn){if(!this.events.has(name))this.events.set(name,[]);this.events.get(name).push(fn);return this;}
  emit(name,...args){for(const fn of this.events.get(name)||[])fn(...args);}
}
class AudioBank{
  constructor(){this.urls=new Map();this.playing=new Map();this.active=new Set();this.buffers=new Map();this.locked=true;}
  unlock(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    if(!this.context){this.context=new Context();const silent=this.context.createBufferSource();silent.buffer=this.context.createBuffer(1,1,22050);silent.connect(this.context.destination);silent.start();}
    this.context.resume();this.locked=false;
  }
  buffer(name){
    if(!this.buffers.has(name)){const raw=atob(this.urls.get(name).split(',')[1]),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));this.buffers.set(name,this.context.decodeAudioData(bytes.buffer));}
    return this.buffers.get(name);
  }
  play(name,{volume=.45}={}){
    if(this.locked)return;
    const voice={cancelled:false,source:null,stop(){this.cancelled=true;try{this.source?.stop();}catch{}},destroy:()=>{if(this.playing.get(name)===voice)this.playing.delete(name);}};
    this.active.add(voice);this.playing.set(name,voice);
    this.buffer(name).then(buffer=>{
      if(voice.cancelled||this.context.state!=='running'){this.active.delete(voice);return;}
      const source=this.context.createBufferSource(),gain=this.context.createGain();voice.source=source;source.buffer=buffer;gain.gain.value=volume;source.connect(gain);gain.connect(this.context.destination);source.start();
      source.onended=()=>{this.active.delete(voice);voice.destroy();source.disconnect();gain.disconnect();};
    }).catch(()=>{this.active.delete(voice);voice.destroy();});
  }
  get(name){return this.playing.get(name);}
  stopAll(){for(const voice of this.active)voice.stop();this.active.clear();this.playing.clear();}
}
class Camera{
  constructor(){this.scrollX=0;this.scrollY=0;this.zoom=1;this.shake={x:0,y:0};}
  setViewport(x,y,w,h){this.width=w;this.height=h;return this;}
  setZoom(z){this.zoom=z;return this;}
  centerOn(x,y){this.scrollX=x-this.width/2;this.scrollY=y-this.height/2;return this;}
  getWorldPoint(x,y){return{x:(x-this.width/2)/this.zoom+this.scrollX+this.width/2,y:(y-this.height/2)/this.zoom+this.scrollY+this.height/2};}
}
export class RenderScene{}
export async function launch(Scene){
  const app=new PIXI.Application();
  await app.init({background:0x07151f,antialias:true,preference:'webgl',resolution:Math.min(devicePixelRatio||1,2),autoDensity:true});
  document.getElementById('game').appendChild(app.canvas);
  const s=new Scene(),textures=new Map(),skeletons=new Map(),json=new Map(),atlases=new Map(),requests=[];
  const world=new PIXI.Container(),fixed=new PIXI.Container(),overlay=new PIXI.Container();world.sortableChildren=true;fixed.sortableChildren=true;app.stage.addChild(fixed,world,overlay);
  const sound=new AudioBank(),input=new Signals(),scale=new Signals();scale.width=innerWidth;scale.height=innerHeight;
  const add=o=>{world.addChild(o);return o;};
  const image=(x,y,key,frame)=>{const t=textures.get(key);if(!t)throw Error('Нет текстуры '+key);const o=view(new PIXI.Sprite(frame?t.frames.get(frame):t));return add(o.setPosition(x,y).setOrigin(.5));};
  s.game={canvas:app.canvas};s.sound=sound;s.input=input;s.scale=scale;s.cameras={main:new Camera()};
  s.cache={audio:{exists:k=>sound.urls.has(k)}};
  s.textures={get:key=>{const t=textures.get(key);return{getSourceImage:()=>t.source.resource,add:(name,index,x,y,w,h)=>{t.frames??=new Map();t.frames.set(name,new PIXI.Texture({source:t.source,frame:new PIXI.Rectangle(x,y,w,h)}));}};}};
  const graphics=()=>add(new Draw());
  s.make={graphics:()=>{const g=graphics();g.visible=false;return g;}};
  s.add={
    graphics,image,
    screenImage:(x,y,key)=>{const o=image(x,y,key);overlay.addChild(o);return o;},
    container:(x=0,y=0)=>{const o=view(new PIXI.Container());o.sortableChildren=true;return add(o.setPosition(x,y));},
    ellipse:(x,y,w,h,c,a=1)=>graphics().fillStyle(c,a).fillEllipse(x,y,w,h),
    text:(x,y,text,style)=>{
      const o=view(new PIXI.Text({text,style:{fontFamily:style.fontFamily,fontSize:parseFloat(style.fontSize),fontWeight:style.fontStyle==='bold'?'bold':'normal',fill:style.color,stroke:style.stroke?{color:style.stroke,width:style.strokeThickness}:undefined,padding:8}}));
      o.setText=function(t){this.text=t;return this;};o.setColor=function(c){this.style.fill=c;return this;};return add(o.setPosition(x,y));
    },
    tileSprite:(x,y,w,h,key)=>{const o=view(new PIXI.TilingSprite({texture:textures.get(key),width:w,height:h}));o.setTileScale=function(v){this.tileScale.set(v);return this;};o.setTilePosition=function(x,y){this.tilePosition.set(x,y);return this;};return add(o.setPosition(x,y));},
    spine:(x,y,key)=>{const o=view(new Spine({skeletonData:skeletons.get(key),autoUpdate:false}));o.animationState=o.state;o.animationStateData=o.state.data;o.updatePose=dt=>o.update(dt);return add(o.setPosition(x,y));}
  };
  const enqueue=(kind,key,path)=>requests.push({kind,key,path});
  s.load={image:(...a)=>enqueue('image',...a),audio:(...a)=>enqueue('audio',...a),spineJson:(...a)=>enqueue('json',...a),spineAtlas:(...a)=>enqueue('atlas',...a),on(){}};
  s.preload();
  await Promise.all(requests.map(async({kind,key,path})=>{
    const src=assets[path];if(!src)throw Error('Не упакован ресурс '+path);
    if(kind==='image'){const img=new Image();img.src=src;await img.decode();textures.set(key,PIXI.Texture.from(img));}
    if(kind==='audio')sound.urls.set(key,src);
    if(kind==='json')json.set(key,JSON.parse(src));
    if(kind==='atlas')atlases.set(key,{text:src,path});
  }));
  for(const[key,data]of json){
    const {text,path}=atlases.get(key),atlas=new TextureAtlas(text);
    await Promise.all(atlas.pages.map(async page=>{const url=assets[path.slice(0,path.lastIndexOf('/')+1)+page.name];if(!url)throw Error('Нет страницы атласа '+page.name);const img=new Image();img.src=url;await img.decode();page.setTexture(SpineTexture.from(PIXI.Texture.from(img).source));}));
    skeletons.set(key,new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(data));
  }
  let isDown=false;
  const pointer=e=>{const r=app.canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top,isDown,event:e};};
  app.canvas.addEventListener('pointerdown',e=>{isDown=true;app.canvas.setPointerCapture(e.pointerId);s.lastGesture=performance.now();s.hand?.setVisible(false);input.emit('pointerdown',pointer(e));});
  app.canvas.addEventListener('pointermove',e=>{if(isDown)s.lastGesture=performance.now();input.emit('pointermove',pointer(e));});
  app.canvas.addEventListener('pointerup',e=>{s.lastGesture=performance.now();isDown=false;input.emit('pointerup',pointer(e));});
  app.canvas.addEventListener('pointercancel',()=>{isDown=false;input.emit('pointerupoutside');});
  app.canvas.addEventListener('wheel',e=>{e.preventDefault();s.lastGesture=performance.now();input.emit('wheel',pointer(e),[],e.deltaX,e.deltaY);},{passive:false});
  const resize=()=>{scale.width=innerWidth;scale.height=innerHeight;app.renderer.resize(innerWidth,innerHeight);scale.emit('resize');};
  s.create();resize();
  // Screen layers follow the same camera transform as the MVP coordinates.
  for(const o of [...world.children])if(o.fixed)fixed.addChild(o);
  app.ticker.add(ticker=>{
    s.update(performance.now(),ticker.deltaMS);
    for(const a of s.actors||[])a.spine.update(Math.min(ticker.deltaMS,60)/1000);
    const cam=s.cameras.main;world.scale.set(cam.zoom);world.position.set(cam.width/2-(cam.scrollX+cam.width/2)*cam.zoom+cam.shake.x,cam.height/2-(cam.scrollY+cam.height/2)*cam.zoom+cam.shake.y);
    // Scene background objects already compensate for zoom, retaining their original anchoring.
    for(const o of fixed.children){o.scale.set(1);if(o===s.backdrop){o.position.set(scale.width/2,scale.height/2);const z=cam.zoom;o.width=1718*Math.max(scale.width/1718,scale.height/916);o.height=916*Math.max(scale.width/1718,scale.height/916);}else{o.position.set(0,0);}}
  });
  addEventListener('resize',resize);
  return {sound,scene:s,app};
}
