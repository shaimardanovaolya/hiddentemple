/* Developer-only: actual mobile input and layout methods, no browser storage. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),C=require('./curriculum.js');
const source=fs.readFileSync(__dirname+'/game.js','utf8');
const extract=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
const layout=extract('gooLayout(){','drawGoo(){');
for(const theme of ['garden','harbor','space'])for(const [width,height]of [[302,329],[372,605],[649,200]]){
 const ctx={task:{theme},gooCamera:350,gooSourceDrag:null};vm.createContext(ctx);
 const scene=vm.runInContext('new (class {'+layout+'})()',ctx);scene.scale={width,height};
 scene.game={canvas:{getBoundingClientRect:()=>({left:8,top:150,width,height})}};
 const a=scene.gooLayout(),p={x:440,y:300};
 const inverse=scene.gooPoint(a.x+p.x*a.s,a.y+p.y*a.s);
 assert(Math.abs(inverse.x-p.x)<1e-8&&Math.abs(inverse.y-p.y)<1e-8);
 const event={clientX:8+a.x+p.x*a.s,clientY:150+a.y+p.y*a.s};
 const direct=scene.gooPointClient(event);assert(Math.abs(direct.y-p.y)<1e-8);
 ctx.gooSourceDrag={touch:true};
 const lifted=scene.gooPointClient(event);assert(Math.abs(lifted.y-(p.y-56/a.s))<1e-8);
 if(theme==='space'&&height>250){
  ctx.gooCamera=260;const left=scene.gooLayout();ctx.gooCamera=740;const right=scene.gooLayout();
  assert(left.x>right.x,'Camera slider must reveal the other bank');assert.equal(left.s,right.s);
 }
}
const gooInput=extract('installGooInput(){','gooLayout(){');
for(const pointerType of ['touch','mouse'])for(const drag of [false,true]){
 const handlers={},capture=new Set(),placed=[];
 const canvas={addEventListener:(n,f)=>handlers[n]=f,getBoundingClientRect:()=>({left:0,top:0,width:300,height:400}),setPointerCapture:i=>capture.add(i),hasPointerCapture:i=>capture.has(i),releasePointerCapture:i=>capture.delete(i)};
 let paused=false;
 const ctx={task:{type:'goo'},blocked:()=>paused,gooReady:true,gooSourceDrag:null,gooPreview:null,placeGoo:p=>placed.push(p)};
 vm.createContext(ctx);const scene=vm.runInContext('({'+gooInput+'})',ctx);
 scene.game={canvas};scene.scale={width:300,height:400};scene.gooPoint=(x,y)=>({x,y});scene.installGooInput();
 const event=(x,y)=>({clientX:x,clientY:y,pointerId:3,button:0,pointerType,preventDefault(){}});
 handlers.pointerdown(event(100,200));
 if(drag)handlers.pointermove(event(200,220));
 handlers.pointerup(event(drag?200:100,drag?220:200));
 assert.equal(placed.length,1);assert.equal(placed[0].y,drag?(pointerType==='touch'?164:220):200);
 assert.equal(capture.size,0);
 handlers.pointerdown(event(100,200));handlers.pointercancel(event(100,200));handlers.pointerup(event(200,220));assert.equal(placed.length,1,'Cancelled gesture must not place');
 handlers.pointerdown(event(100,200));paused=true;handlers.pointerup(event(100,200));assert.equal(placed.length,1,'Settings pause must block placement');
}
const traceInput=extract('installTraceInput(){','installGooInput(){');
const visit=extract('function visitPoint(i){','class TraceScene');
function euler(t){const used=new Set(),out=[],start=t.points.findIndex((_,i)=>t.edges.filter(e=>e.includes(i)).length%2);function walk(i){t.edges.forEach(([a,b],j)=>{if((a===i||b===i)&&!used.has(j)){used.add(j);walk(a===i?b:a);}});out.push(i);}walk(Math.max(0,start));return out.reverse();}
for(const task of C.lessons.flatMap(l=>l.tasks).filter(t=>t.type==='trace')){
 const handlers={},points=task.points.map(([x,y])=>[x*300,y*330]);
 const ctx={task,C,$:()=>null,traceNotice:'',traceNoticeKind:'',keyboardMode:false,traceTapMode:true,tracePath:[],usedEdges:new Set(),dragging:false,solved:false,attempts:0,blocked:()=>false,feedback(){},phaserScene:{redraw(){}},edgeKey:(a,b)=>[a,b].sort((a,b)=>a-b).join('-')};
 ctx.success=()=>ctx.solved=true;vm.createContext(ctx);vm.runInContext(visit,ctx);
 const scene=vm.runInContext('({'+traceInput+'})',ctx);scene.scale={width:300,height:330};scene.coords=()=>points;scene.nearest=p=>points.findIndex(([x,y])=>Math.hypot(x-p.x,y-p.y)<25);
 scene.game={canvas:{style:{},addEventListener:(n,f)=>handlers[n]=f,getBoundingClientRect:()=>({left:0,top:0,width:300,height:330})}};scene.installTraceInput();
 for(const i of euler(task)){const [x,y]=points[i],e={clientX:x,clientY:y,button:0,pointerId:7,preventDefault(){}};handlers.pointerdown(e);handlers.pointerup(e);}
 assert(ctx.solved,task.name+' can be completed with separate taps');assert.equal(ctx.usedEdges.size,task.edges.length);
 ctx.solved=false;ctx.tracePath=[0];ctx.usedEdges=new Set([ctx.edgeKey(...task.edges[0])]);
 vm.runInContext('visitPoint(1)',ctx); // A repeated or disconnected edge must never add progress.
 assert(ctx.usedEdges.size<=1);
}
const coords=extract('coords(){','nearest(p)');
for(const task of C.lessons.flatMap(l=>l.tasks).filter(t=>t.type==='trace'))for(const [width,height]of [[302,329],[372,605],[649,200]]){
 const ctx={task,$:()=>({offsetHeight:height<250?40:70})};vm.createContext(ctx);
 const scene=vm.runInContext('({'+coords+'})',ctx);scene.scale={width,height};
 for(const [x,y]of scene.coords()){assert(x>=25&&x<=width-25);assert(y>=23&&y<=height-(height<250?0:70)-20);}
}
console.log('PASS: touch preview/release, mouse and tap targeting, cancel/pause, camera inverse, all three tap routes and drawing bounds');
