/* Optional developer check: actual scene update and clock, without waiting. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/game.js','utf8').replace(/\r\n/g,'\n');
const clock={textContent:'',classList:{toggle(){}}},label={textContent:''};
const state={screen:'lesson',task:{type:'hidden',timeLimit:60},hiddenSeconds:59.95,seconds:0,solved:false,running:false,dialog:{open:false},document:{hidden:false},hiddenMatched:['rocket'],$:selector=>selector==='#timer-state'?label:clock};
vm.createContext(state);
vm.runInContext(source.slice(source.indexOf('function updateHiddenClock(){'),source.indexOf('function cancelHiddenDrag(){')),state);
const begin=source.indexOf('update(_time,delta){'),end=source.indexOf('\n}\nconst game',begin);
const scene=vm.runInContext('({'+source.slice(begin,end)+'})',state);
scene.update(0,100);
assert.equal(clock.textContent,'0:00');
assert.deepEqual(state.hiddenMatched,['rocket']);assert.equal(state.solved,false);
const elapsed=state.hiddenSeconds;state.dialog.open=true;scene.update(0,100);assert.equal(state.hiddenSeconds,elapsed);
state.dialog.open=false;state.document.hidden=true;scene.update(0,100);assert.equal(state.hiddenSeconds,elapsed);
state.document.hidden=false;state.solved=true;scene.update(0,100);assert.equal(state.hiddenSeconds,elapsed);
state.solved=false;state.hiddenSeconds=0;state.updateHiddenClock();assert.equal(clock.textContent,'1:00');
console.log('PASS: timer expiry retains finds, settings/background pause, victory stop, initial clock');
