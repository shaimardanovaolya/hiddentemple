export const ascent={D1:{x:1300,y:770},D2:{x:1390,y:575},F:{x:1480,y:380}};
const point=(R,id)=>({x:R.rooms[id][0],y:R.rooms[id][1]});
const ladderX=x=>x+(x===250?-97:x===500?90:100);
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function arrival(R,to,from,via,dead=[]){const p=point(R,to),enemy=Object.entries(R.foes).some(([id,f])=>f.room===to&&!dead.includes(id));if(to==='D1')return{x:from==='C1'?925:ascent.D1.x,y:p.y};if(to==='D2'||to==='F')return{...ascent[to]};return{x:to==='A2'&&from==='A1'?p.x+85:via==='ladder'&&enemy?p.x+(to==='A1'?-85:82):p.x-65,y:p.y};}
export function hop(R,from,to,dead=[]){
 const edge=R.edges.find(([a,b])=>a===from&&b===to||a===to&&b===from);if(!edge)return[];const p=point(R,from),q=point(R,to),via=edge[2],end=arrival(R,to,from,via,dead);
 if(ascent[from]&&ascent[to])return[{...ascent[from]},{...ascent[to]},end];
 if(via==='passage'||via==='open')return[end];
 if(via==='ladder'){const x=ladderX(p.x);return[{x,y:p.y},{x,y:q.y,climb:true},end];}
 const low=p.y>q.y?p:q,high=p.y>q.y?q:p,a={x:low.x+55,y:low.y},b={x:high.x+105,y:high.y};return p.y>q.y?[a,b,end]:[b,a,end];
}
export function floors(R){const lines=[];for(const[id,[x,y]]of Object.entries(R.rooms)){let left=x-125,right=x+(id==='D1'?375:125);if(id==='F'){left=1480;right=2310;}if(id==='D2'){left=1360;right=1420;}lines.push({a:{x:left,y},b:{x:right,y},room:id});}
 for(const[a,b,kind]of R.edges){if(kind==='passage'||kind==='open')continue;const p=point(R,a),q=point(R,b);let low,high;
  if(ascent[a]&&ascent[b]){low=ascent[a];high=ascent[b];}else if(kind==='ladder'){low={x:ladderX(p.x),y:p.y};high={x:ladderX(p.x),y:q.y};}else{low={x:p.x+55,y:p.y};high={x:q.x+105,y:q.y};}
  lines.push({a:low,b:high,room:a,otherRoom:b,kind});
 }return lines;
}
export function project(p,line){const{a,b}=line,dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return{x:a.x+t*dx,y:a.y+t*dy,t};}
export function clampToFloor(R,p){let best;for(const line of floors(R)){const q=project(p,line),d=distance(p,q);if(!best||d<best.distance){let room=line.room;if(line.otherRoom&&q.t>.5)room=line.otherRoom;best={x:q.x,y:q.y,distance:d,room};}}return best;}
export function pathTo(R,from,to,dead,canEnter=()=>true){const search=clear=>{const queue=[[from]],seen=new Set([from]);while(queue.length){const path=queue.shift(),cur=path.at(-1);if(cur===to)return path;for(const[a,b]of R.edges){const n=a===cur?b:b===cur?a:null;if(!n||seen.has(n)||!canEnter(n)||clear&&cur!==from&&Object.entries(R.foes).some(([id,f])=>f.room===cur&&!dead.includes(id)))continue;seen.add(n);queue.push([...path,n]);}}return null;};return search(true)||search(false);}
export function actionPoint(R,intent,hero){const p=point(R,intent.room);if(intent.kind==='fight'){const f=R.foes[intent.id],x=p.x+(f.offsetX??20);return{x:x+(hero.x<x?-1:1)*(intent.id==='BOSS'?280:75),y:p.y};}if(intent.kind==='chest')return{x:p.x+(intent.id==='T0'?25:-25)+43,y:p.y};if(intent.kind==='armor')return{x:p.x+(R.armor.offsetX||0)+43,y:p.y};if(intent.kind==='rescue')return{x:2110,y:383};return intent.point?{...intent.point}:{...hero};}
export function plan(R,state,hero,intents,previous='A0'){
 const result=[],dead=[...state.dead],seen=new Set();let room=state.room,pos={x:hero.x,y:hero.y},prev=previous;
 const add=p=>{if(distance(pos,p)>.01){result.push({...p});pos={x:p.x,y:p.y};}};
 const fight=id=>{if(dead.includes(id))return;add(actionPoint(R,{kind:'fight',id,room:R.foes[id].room},pos));dead.push(id);};
 const visit=(intent,depth=0)=>{if(depth>30)return;const key=intent.kind+':'+intent.id+':'+room+':'+dead.length;if(seen.has(key))return;seen.add(key);
  if(state.roomGate?.(intent.room))return;const path=pathTo(R,room,intent.room,dead,id=>!state.roomGate?.(id));if(!path)return;
  for(let i=1;i<path.length;i++){const next=path[i],guard=Object.keys(R.foes).find(id=>R.foes[id].room===room&&!dead.includes(id));if(guard&&next!==prev)fight(guard);
   const via=R.edges.find(([a,b])=>a===room&&b===next||a===next&&b===room)[2];for(const p of hop(R,room,next,dead))add(p);prev=room;room=next;
   if(via==='open'){const id=Object.keys(R.foes).find(id=>R.foes[id].room===room&&!dead.includes(id));if(id){add({x:point(R,room).x-58,y:point(R,room).y});dead.push(id);}}
  }
  if(intent.kind==='chest'){const guard=R.chests[intent.id].guard.find(id=>!dead.includes(id));if(guard){visit({kind:'fight',id:guard,room:R.foes[guard].room},depth+1);visit(intent,depth+1);return;}}
  if(intent.kind==='armor'){const guard=Object.keys(R.foes).find(id=>R.foes[id].room===room&&!dead.includes(id));if(guard)fight(guard);}
  if(intent.kind==='fight'){if(!dead.includes(intent.id))fight(intent.id);}else add(actionPoint(R,intent,pos));
 };
 for(const intent of intents)visit(intent);return result;
}
export function dots(start,legs,spacing=14){const result=[];let pos=start,total=0,next=0;for(const end of legs){const d=distance(pos,end);if(d>.001){while(next<=total+d){const u=(next-total)/d;result.push({x:pos.x+(end.x-pos.x)*u,y:pos.y+(end.y-pos.y)*u,distance:next});next+=spacing;}total+=d;}pos=end;}return{dots:result,total};}
