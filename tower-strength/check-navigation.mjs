import assert from 'node:assert/strict';
import fs from 'node:fs';
import './rules.js';
import {hop,arrival,plan,dots,clampToFloor,project,floors,distance} from './navigation.mjs';
const R=globalThis.TowerRules,source=fs.readFileSync(new URL('./game.js',import.meta.url),'utf8');
function method(name){const a=source.indexOf(' '+name+'('),n=source.slice(a+1).search(/\n [A-Za-z]\w*\(/);return new Function('R','roomPoint','routeHop','routeArrival','return function '+source.slice(a+1,a+1+n))(R,id=>({x:R.rooms[id][0],y:R.rooms[id][1]}),hop,arrival);}
for(let i=0;i<80;i++){const p=clampToFloor(R,{x:i*37-200,y:i*89%1300-100});assert.ok(floors(R).some(l=>distance(p,project(p,l))<.001));}
for(const intent of [{kind:'chest',id:'T0',room:'A0'},{kind:'fight',id:'E2',room:'A2'},{kind:'chest',id:'T2',room:'BT'},{kind:'armor',id:'armor',room:'D1'},{kind:'fight',id:'BOSS',room:'F'}]){
 const state=new R.State();state.power=3000;state.captureTrioDone=true;if(['armor','BOSS'].includes(intent.id)){state.open=['T2'];state.god=true;}const s={state,previous:'A0',hero:{root:{x:202,y:965}},walks:[],clock:0,anim(){},sfx(){},toast(){},available:()=>true,enemyPoint(id){const f=R.foes[id];return{x:R.rooms[f.room][0]+(f.offsetX??20),y:R.rooms[f.room][1]};},walk(p,done){if(distance(this.hero.root,p)>.01)this.walks.push({x:p.x,y:p.y});this.hero.root.x=p.x;this.hero.root.y=p.y;done();},refresh(){this.targets=[];const f=this.state.enemy(this.state.room);if(f)this.targets.push({id:f,kind:'fight',room:this.state.room});for(const[id,c]of Object.entries(R.chests))if(c.room===this.state.room)this.targets.push({id,kind:'chest',room:c.room,x:R.rooms[c.room][0]+(id==='T0'?25:-25)});if(this.state.room===R.armor.room)this.targets.push({id:'armor',kind:'armor',room:R.armor.room,x:R.rooms.D1[0]+R.armor.offsetX});for(const[a,b,via]of R.edges){const room=a===this.state.room?b:b===this.state.room?a:null;if(room)this.targets.push({id:'go:'+room,kind:'move',room,via});}},finish(){this.busy=false;this.refresh();},battle(id){this.state.fight(id);this.finish();},openChest(id){this.state.collect(id);this.finish();},takeArmor(){this.state.claimArmor();this.finish();}};
 for(const name of ['pathTo','executeIntent','choose','moveRoom','arrival'])s[name]=method(name);s.refresh();
 const expected=plan(R,state,s.hero.root,[intent],s.previous),sample=dots({...s.hero.root},expected);
 s.executeIntent(intent);for(let i=0;i<30&&s.travelIntent;i++){const next=s.travelIntent;s.travelIntent=null;s.executeIntent(next);}
 assert.deepEqual(s.walks,expected.map(p=>({x:p.x,y:p.y})),intent.id+' preview must match actual movement');assert.ok(sample.dots.length>0);assert.ok(sample.dots.every((p,i)=>!i||p.distance>sample.dots[i-1].distance));
}
const arrows={state:{armor:true,open:Object.keys(R.chests),dead:Object.keys(R.foes),rescued:true},targets:[{id:'go:D1',kind:'move',room:'D1',x:865,y:741,w:95,h:90,priority:4}],zoom:.7};assert.equal(method('targetAt').call(arrows,{x:865,y:741}).room,'D1');
console.log('PASS: 80 floor/ladder clamps, route dots and actual controller walks match for chest, guarded rooms, armor and final boss.');
