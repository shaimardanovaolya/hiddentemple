const fs=require('node:fs'),assert=require('node:assert/strict'),{gsap}=require('gsap');
const source=fs.readFileSync(require('node:path').join(__dirname,'game.js'),'utf8');
const begin=source.indexOf(' run('),end=source.indexOf('\n walk(',begin);
const run=new Function('gsap','return function '+source.slice(begin+1,end))(gsap);
let completed=0,nested=0,last=0;const scene={run};
scene.run(1000,t=>last=t,()=>{completed++;scene.run(200,()=>{},()=>nested++);});
const task=scene.task;task.tween.time(.5,false);assert.equal(last,.5);assert.equal(completed,0);
task.tween.time(1,false);assert.equal(completed,1);assert.notEqual(scene.task,task);scene.task.tween.time(.2,false);assert.equal(nested,1);assert.equal(scene.task,null);
scene.run(1000,()=>{},()=>completed++);const cancelled=scene.task;scene.run(100,()=>{},()=>nested++);cancelled.tween.time(1,false);assert.equal(completed,1);scene.task.tween.time(.1,false);assert.equal(nested,2);

// Fractional durations must complete even when GSAP rounds its seconds value.
const frameBlock=source.match(/if\(this.task\)\{const task=this.task;task.time\+=dt;[^\n]+/)[0];
const frame=new Function('dt',frameBlock);
let diagonalDone=0;
scene.run(Math.hypot(50,195)*3,()=>{},()=>diagonalDone++);
frame.call(scene,1000);assert.equal(diagonalDone,1);assert.equal(scene.task,null);
scene.run(Math.hypot(95,195)*3,()=>{},()=>diagonalDone++);
frame.call(scene,1000);assert.equal(diagonalDone,2);assert.equal(scene.task,null);
console.log('PASS: diagonal stairs and bridge complete with fractional durations.');

gsap.globalTimeline.clear();
console.log('PASS: real GSAP timeline preserves progress, nested state transitions, single completion and cancellation.');
