/* Optional developer check: exercises the actual native pointer handlers. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const C=require('./curriculum.js');
const source=fs.readFileSync(__dirname+'/game.js','utf8');
const method=source.slice(source.indexOf('installTraceInput(){'),source.indexOf('installGooInput(){'));
const visit=source.slice(source.indexOf('function visitPoint(i){'),source.indexOf('class TraceScene'));
const t=C.lessons[1].tasks.find(t=>t.name==='Воздушный змей');
function run(width,height,reverse,samples){
const listeners={},captured=new Set();
const canvas={style:{},addEventListener:(name,fn)=>listeners[name]=fn,getBoundingClientRect:()=>({left:0,top:0,width,height}),setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id)};
const context={task:t,C,$:()=>null,traceNotice:'',traceNoticeKind:'',keyboardMode:false,traceTapMode:false,dragging:false,tracePath:[],usedEdges:new Set(),solved:false,attempts:0,blocked:()=>false,feedback:()=>{},phaserScene:{redraw(){}},edgeKey:(a,b)=>[a,b].sort((a,b)=>a-b).join('-')};
context.success=()=>{context.solved=true;context.dragging=false;};
vm.createContext(context);vm.runInContext(visit,context);
const handlers=vm.runInContext('({'+method+'})',context);
const points=t.points.map(([x,y])=>[x*width,y*height]);
const scene={game:{canvas},scale:{width,height},coords:()=>points,nearest:({x,y})=>points.findIndex(([a,b])=>Math.hypot(a-x,b-y)<18),release(){context.dragging=false;}};
handlers.installTraceInput.call(scene);
const route=[1,4,6,7,8,5,3,1,7,3,4,8,3,2].map(i=>i-1);
if(reverse)route.reverse();
const event=(point,extra={})=>({clientX:point[0],clientY:point[1],pointerId:7,button:0,buttons:1,preventDefault(){},...extra});
listeners.pointerdown(event(points[route[0]]));assert(captured.has(7));
assert(!listeners.gameout,'Leaving a line or canvas must not release the pointer');
for(let segment=1;segment<route.length;segment++){
  const a=points[route[segment-1]],b=points[route[segment]];
  for(let sample=1;sample<=samples;sample++)listeners.pointermove(event([a[0]+(b[0]-a[0])*sample/samples,a[1]+(b[1]-a[1])*sample/samples],{getCoalescedEvents:()=>[]}));
}
assert(context.solved,`Continuous kite path: ${width}×${height}, reverse=${reverse}, samples=${samples}`);
assert.equal(context.usedEdges.size,t.edges.length);
listeners.pointerup(event(points[route.at(-1)]));assert(!captured.has(7));
}
for(const [width,height]of [[600,400],[240,240],[160,160]])for(const reverse of [false,true])for(const samples of [1,30])run(width,height,reverse,samples);
console.log('PASS: 12 continuous kite gestures, both starts, slow/fast movement, desktop/mobile');
