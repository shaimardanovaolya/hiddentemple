/* Optional developer check: actual scene update and clock, without waiting. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/game.js','utf8').replace(/\r\n/g,'\n');
const clock={textContent:'',classList:{toggle(){}}},label={textContent:''},panel={hidden:true},retry={focus(){this.focused=true;}},start={hidden:true},count={textContent:''};
const state={screen:'lesson',task:{type:'hidden',timeLimit:60},hiddenStartRemaining:0,hiddenSeconds:59.95,hiddenTimedOut:false,hiddenSelected:'rocket',cancelHiddenDrag(){},seconds:0,solved:false,running:false,dialog:{open:false},document:{hidden:false},hiddenMatched:['rocket'],$:selector=>({'#search-start-title':{textContent:''},'#search-start-duration':{textContent:''},'#search-start':start,'#search-count':count,'#timer-state':label,'#timeout-panel':panel,'#timeout-retry':retry}[selector]||clock)};
vm.createContext(state);
vm.runInContext(source.slice(source.indexOf('function updateSearchStart(){'),source.indexOf('function cancelHiddenDrag(){')),state);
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
state.hiddenStartRemaining=4;state.updateSearchStart();assert.equal(count.textContent,'3');
for(const expected of ['2','1','Старт!']){for(let i=0;i<10;i++)scene.update(0,100);assert.equal(count.textContent,expected);assert.equal(state.hiddenSeconds,0);}
state.dialog.open=true;const frozen=state.hiddenStartRemaining;scene.update(0,100);assert.equal(state.hiddenStartRemaining,frozen);state.dialog.open=false;
for(let i=0;i<11;i++)scene.update(0,100);assert.equal(start.hidden,true);
scene.update(0,100);assert(state.hiddenSeconds>0);
// The harbor and space card tasks use the same countdown, pause and timeout rules.
state.task={type:'pairs',timeLimit:30};state.hiddenSeconds=0;state.hiddenStartRemaining=4;state.hiddenTimedOut=false;state.solved=false;
state.pairState={matched:['shell'],selected:2};state.updateHiddenClock();assert.equal(clock.textContent,'0:30');
state.updateSearchStart();assert.equal(start.hidden,false);assert.equal(count.textContent,'3');
state.dialog.open=true;scene.update(0,100);assert.equal(state.hiddenStartRemaining,4);state.dialog.open=false;
for(let i=0;i<41;i++)scene.update(0,100);assert.equal(start.hidden,true);assert(state.hiddenSeconds>0);
state.hiddenSeconds=29.95;scene.update(0,100);assert.equal(state.hiddenTimedOut,true);assert.equal(clock.textContent,'0:00');assert.deepEqual(state.pairState.matched,['shell']);
state.hiddenSeconds=10;state.hiddenTimedOut=false;state.solved=true;scene.update(0,100);assert.equal(state.hiddenSeconds,10);
console.log('PASS: hidden objects and timed pairs: countdown, pause, timeout, retry clock and victory stop');
