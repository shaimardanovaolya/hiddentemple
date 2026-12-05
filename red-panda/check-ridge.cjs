// Development check: real Matter simulation, no dependencies beyond this project.
const assert=require('node:assert/strict');
const {R,create,settle,walk}=require('./check-physics.cjs');
const offsets=[-6,-3,0,3,6];
for(const left of offsets)for(const right of offsets){
  const scene=create(9);
  scene.level.cuts.forEach((cut,index)=>{
    const adjusted=cut.map((point,end)=>({...point,y:point.y+(index===0?(end?right:left):0)}));
    assert(scene.performCut(...adjusted),'first bridge must accept a slightly uneven cut');
    settle(scene);
  });
  assert.equal(walk(scene),'win',`first cut offsets ${left}, ${right}`);
}
for(let index=0;index<R.LEVELS.length;index++){
  const scene=create(index);
  for(const cut of scene.level.cuts){assert(scene.performCut(...cut));settle(scene);}
  assert.equal(walk(scene),'win',`level ${index+1}`);
}
console.log('Ridge: all 25 first-cut variations passed; all 11 levels passed at 5.0 H/s.');
