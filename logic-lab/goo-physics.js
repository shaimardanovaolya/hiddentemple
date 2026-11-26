/* Small position-based spring simulation in a fixed logical 1000×600 world.
   No dependencies. Fixed supports, gravity, ground collision and wind are real
   inputs to the result; touching the goal with a pointer never completes it. */
(function(root){
  function create(task){
    const nodes=task.anchors.map(([x,y])=>({x,y,px:x,py:y,fixed:true}));
    const state={nodes,links:[],used:0,stable:0,time:0};
    // Build and settle the supplied bridge just like a player's construction.
    for(const [x,y] of task.initialBalls||[]){
      add(state,{x,y},{...task,supply:Infinity});
      for(let i=0;i<120;i++)step(state,task,1/60);
    }
    state.used=0;state.stable=0;state.time=0;
    return state;
  }
  function candidates(state,point,task){
    const near=state.nodes.map((n,i)=>({i,d:Math.hypot(n.x-point.x,n.y-point.y)})).filter(v=>v.d<=task.link&&v.d>=26).sort((a,b)=>a.d-b.d);
    if(task.docking){
      const left=reachable(state,task.docking[0]),right=reachable(state,task.docking[1]);
      if(!task.docking[1].some(i=>left.has(i))){const a=near.find(v=>left.has(v.i)),b=near.find(v=>right.has(v.i));if(a&&b)return [a,b];}
    }
    return near.slice(0,2);
  }
  function reachable(state,roots){const seen=new Set(roots),queue=[...roots];for(let k=0;k<queue.length;k++)for(const l of state.links){const next=l.a===queue[k]?l.b:l.b===queue[k]?l.a:-1;if(next>=0&&!seen.has(next)){seen.add(next);queue.push(next);}}return seen;}
  function dockingPath(state,task){
    if(!task.docking)return [];
    const queue=[...task.docking[0]],parents=new Map(queue.map(i=>[i,null]));
    for(let k=0;k<queue.length;k++){const current=queue[k];if(task.docking[1].includes(current)){const path=[];for(let i=current;i!==null;i=parents.get(i))path.push(i);return path;}
      for(const l of state.links){const next=l.a===current?l.b:l.b===current?l.a:-1;if(next>=0&&!parents.has(next)){parents.set(next,current);queue.push(next);}}
    }return [];
  }
  function add(state,point,task){
    if(state.used>=task.supply)return {ok:false,reason:'empty'};
    if(point.x<25||point.x>975||point.y<35||point.y>495)return {ok:false,reason:'outside'};
    if(state.nodes.some(n=>Math.hypot(n.x-point.x,n.y-point.y)<26))return {ok:false,reason:'near'};
    const near=candidates(state,point,task);if(!near.length)return {ok:false,reason:'far'};
    const i=state.nodes.length;state.nodes.push({x:point.x,y:point.y,px:point.x,py:point.y,fixed:false});
    near.forEach(v=>state.links.push({a:v.i,b:i,length:v.d}));state.used++;state.stable=0;
    return {ok:true,connections:near.length};
  }
  function undo(state){if(!state.used)return false;const last=state.nodes.length-1;state.links=state.links.filter(l=>l.a!==last&&l.b!==last);state.nodes.pop();state.used--;state.stable=0;return true;}
  function windAt(task,time){return task.wind*(.15+1.2*(.5+.5*Math.sin(time*1.7)));}
  function step(state,task,delta){
    const dt=Math.min(delta,1/30);state.time+=dt;
    for(const n of state.nodes){if(n.fixed)continue;const vx=(n.x-n.px)*.975,vy=(n.y-n.py)*.975;n.px=n.x;n.py=n.y;n.x+=vx+windAt(task,state.time)*dt*dt;n.y+=vy+340*dt*dt;}
    // Softer constraints in the windy task let gusts deform the bridge.
    for(let pass=0;pass<(task.wind?4:16);pass++){
      for(const l of state.links){const a=state.nodes[l.a],b=state.nodes[l.b],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,weight=(a.fixed?0:1)+(b.fixed?0:1);if(!weight)continue;const k=(d-l.length)/d*(task.wind ? .18 : .78)/weight;
        if(!a.fixed){a.x+=dx*k;a.y+=dy*k;}if(!b.fixed){b.x-=dx*k;b.y-=dy*k;}
      }
      for(const n of state.nodes){if(n.fixed)continue;const onGround=task.platforms.some(([a,b])=>n.x>=a&&n.x<=b);const floor=onGround?480:650;if(n.y>floor-12){n.y=floor-12;n.py=n.y;}n.x=Math.max(12,Math.min(988,n.x));}
    }
    const path=task.docking?dockingPath(state,task):[];
    const touching=task.docking?path.length>0&&path.every(i=>{const n=state.nodes[i];return n.fixed||(n.y<480&&Math.hypot(n.x-n.px,n.y-n.py)/dt<55);}):state.nodes.some(n=>!n.fixed&&Math.hypot(n.x-task.goal[0],n.y-task.goal[1])<48&&Math.hypot(n.x-n.px,n.y-n.py)/dt<55);
    state.stable=touching?state.stable+dt:0;return state.stable>=1.2;
  }
  const api={create,candidates,add,undo,step,windAt,dockingPath};root.GooPhysics=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
