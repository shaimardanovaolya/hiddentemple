/* Optional developer check: actual scene update and clock, without waiting. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/game.js','utf8').replace(/\r\n/g,'\n');
const clock={textContent:'',classList:{toggle(){}}},label={textContent:''},panel={hidden:true},retry={focus(){this.focused=true;}};
const state={screen:'lesson',task:{type:'hidden',timeLimit:60},hiddenSeconds:59.95,hiddenTimedOut:false,hiddenSelected:'rocket',cancelHiddenDrag(){},seconds:0,solved:false,running:false,dialog:{open:false},document:{hidden:false},hiddenMatched:['rocket'],$:selector=>({'#timer-state':label,'#timeout-panel':panel,'#timeout-retry':retry}[selector]||clock)};
vm.createContext(state);
vm.runInContext(source.slice(source.indexOf('function updateHiddenClock(){'),source.indexOf('function cancelHiddenDrag(){')),state);
const begin=source.indexOf('update(_time,delta){'),end=source.indexOf('\n}\nconst game',begin);
const scene=vm.runInContext('({'+source.slice(begin,end)+'})',state);
scene.update(0,100);
assert.equal(clock.textContent,'0:00');
assert.deepEqual(state.hiddenMatched,['rocket']);assert.equal(state.solved,false);
assert.equal(state.hiddenTimedOut,true);assert.equal(panel.hidden,false);assert.equal(retry.focused,true);
const stopped=state.hiddenSeconds;scene.update(0,100);assert.equal(state.hiddenSeconds,stopped);
const elapsed=state.hiddenSeconds;state.dialog.open=true;scene.update(0,100);assert.equal(state.hiddenSeconds,elapsed);
state.dialog.open=false;state.document.hidden=true;scene.update(0,100);assert.equal(state.hiddenSeconds,elapsed);
state.document.hidden=false;state.solved=true;scene.update(0,100);assert.equal(state.hiddenSeconds,elapsed);
state.solved=false;state.hiddenTimedOut=false;state.hiddenSeconds=0;state.updateHiddenClock();assert.equal(clock.textContent,'1:00');
console.log('PASS: timeout shows retry, stops search, settings/background pause, victory stop, initial clock');
