// Development only: varied contours must remain safe for arbitrary straight swipes.
const assert=require('node:assert/strict');
const {R,create}=require('./check-physics.cjs');
let checked=0;
for(let index=0;index<R.LEVELS.length;index++){
  const s=create(index);
  for(const panel of s.level.panels){
    const left=Math.min(...panel.map(v=>v.x))-20,right=Math.max(...panel.map(v=>v.x))+20,center=(left+right)/2;
    for(const slope of [-1,-.5,-.2,0,.2,.5,1])for(let y=145;y<340;y+=7){
      const pieces=R.split(panel,{x:left,y:y+slope*(left-center)},{x:right,y:y+slope*(right-center)});
      if(!pieces)continue;
      // Clipping merges vertices closer than 0.001 world pixels; allow its sub-pixel area error.
      assert(Math.abs(pieces.reduce((n,p)=>n+Math.abs(R.area(p)),0)-Math.abs(R.area(panel)))<.1,'cut must preserve area');
      for(const piece of pieces){
        const body=s.bodyFor(piece);assert(Number.isFinite(body.mass)&&body.mass>0);assert(Number.isFinite(body.position.x)&&Number.isFinite(body.position.y));checked++;
      }
    }
  }
}
console.log(`PASS: ${checked} rounded, stepped, wedge and toothed cut fragments produce valid physical bodies.`);
