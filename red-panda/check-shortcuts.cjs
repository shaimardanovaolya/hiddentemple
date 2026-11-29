// Checks actual physical routes, independently of the exact-cut victory requirement.
const assert=require('node:assert/strict');
const {R,create,settle,walk}=require('./check-physics.cjs');
let checked=0;
for(let index=0;index<R.LEVELS.length;index++){
  const level=R.LEVELS[index];let cases=0;
  for(let mask=0;mask<(1<<level.cuts.length)-1;mask++){
    const s=create(index),finish=s.finish.bind(s);let physicallyReached=false,valid=true;
    s.finish=(win,reason)=>{if(win)physicallyReached=true;finish(win,reason);};
    for(let k=0;k<level.cuts.length;k++)if(mask&(1<<k)){
      if(!s.performCut(...level.cuts[k])){valid=false;break;}
      settle(s);
    }
    if(valid){walk(s);assert.equal(physicallyReached,false,`Physical shortcut: level ${index+1}, mask ${mask}`);assert.notEqual(s.outcome,'win');}
    cases++;checked++;
  }
  console.log(`Level ${index+1}: ${cases} shorter subsets checked.`);
}
console.log(`PASS: ${checked} shorter authored-cut subsets cannot reach the goal.`);
