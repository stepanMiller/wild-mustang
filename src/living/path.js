// A* is run only on a new destination. One metre cells cover the same
// [-105,105] extent as updateWorld. Returned coordinates are world metres.
const LIMIT=105, WIDTH=LIMIT*2+1, COUNT=WIDTH*WIDTH;
const HORSE=1.1, DEEP=.60;
const index=(x,z)=>(z+LIMIT)*WIDTH+x+LIMIT;
const xAt=i=>i%WIDTH-LIMIT;
const zAt=i=>Math.floor(i/WIDTH)-LIMIT;
const inside=(x,z)=>Math.abs(x)<=LIMIT && Math.abs(z)<=LIMIT;
const steps=[-1,1,WIDTH,-WIDTH,WIDTH+1,WIDTH-1,-WIDTH+1,-WIDTH-1];

// The cost of an already queued point can decrease. Queue the better
// estimate separately. Closed nodes discard stale entries when popped.
function frontier(){
  const heap=[];
  function push(id,score){
    let k=heap.length;
    while(k){
      const parent=(k-1)>>1;
      if(heap[parent].score<=score)break;
      heap[k]=heap[parent];k=parent;
    }
    heap[k]={id,score};
  }
  function pop(){
    const first=heap[0], last=heap.pop();
    if(heap.length){
      let k=0;
      while(2*k+1<heap.length){
        let next=k*2+1;
        if(next+1<heap.length && heap[next+1].score<heap[next].score)next++;
        if(last.score<=heap[next].score)break;
        heap[k]=heap[next];k=next;
      }
      heap[k]=last;
    }
    return first?.id;
  }
  return {push,pop};
}

export function planPath({from,to,obstacles=[],hAt}){
  const [sx,sz]=from,[tx,tz]=to;
  if(!inside(sx,sz)||!inside(tx,tz)||hAt(tx,tz)<=DEEP)return [];
  const solid=obstacles.filter(o=>o.active!==false);
  if(solid.some(o=>Math.hypot(tx-o.x,tz-o.z)<o.r+HORSE))return [];

  // Keep room for steering, especially where the horse rounds a corner.
  // Retry with less padding only in a narrow alley. The physical radius
  // and deep-water limit are never reduced.
  return search(1.32) || search(.24) || [];

  function search(pad){
    const water=pad>1?1.17:.9;
    const bank=pad>1?.98:.22;
    function dry(x,z,y) {
      if(y>=2.1)return true;
      if(y<water)return false;
      return hAt(x-bank,z)>.76 && hAt(x+bank,z)>.76 &&
        hAt(x,z-bank)>.76 && hAt(x,z+bank)>.76;
    }
    function clear(ax,az,bx,bz) {
      const dx=bx-ax,dz=bz-az,len2=dx*dx+dz*dz;
      for(const o of solid){
        const px=o.x-ax,pz=o.z-az;
        const t=len2?Math.min(1,Math.max(0,(px*dx+pz*dz)/len2)):0;
        // A horse touching a wall may leave it, but never cut through it.
        const leaving=t===0 && ax===sx && az===sz;
        const arriving=t===1 && bx===tx && bz===tz;
        const r=o.r+HORSE+(leaving||arriving?0:pad);
        if((px-dx*t)**2+(pz-dz*t)**2<r*r-1e-8)return false;
      }
      const n=Math.ceil(Math.sqrt(len2)*3);
      for(let j=1;j<n;j++){
        const x=ax+dx*j/n,z=az+dz*j/n,y=hAt(x,z);
        if(dry(x,z,y))continue;
        // The rider may already be at the edge of a ford.
        if(y<=DEEP || !(ax===sx && az===sz && (x-sx)**2+(z-sz)**2<2.25))return false;
      }
      return true;
    }
    if(clear(sx,sz,tx,tz))return [[tx,tz]];

    // Rasterise the inflated obstacles once. A small extra margin allows
    // adjacent grid points to be joined by diagonals past a round post.
    const blocked=new Uint8Array(COUNT);
    for(const o of solid){
      const r=o.r+HORSE+pad+.22;
      for(let z=Math.max(-LIMIT,Math.ceil(o.z-r));z<=Math.min(LIMIT,o.z+r);z++){
        const extent=Math.sqrt(Math.max(0,r*r-(z-o.z)**2));
        const lo=Math.max(-LIMIT,Math.ceil(o.x-extent));
        const hi=Math.min(LIMIT,Math.floor(o.x+extent));
        if(hi>=lo)blocked.fill(1,index(lo,z),index(hi,z)+1);
      }
    }
    const g=new Float64Array(COUNT).fill(Infinity);
    const prev=new Int32Array(COUNT);
    const elevation=new Float32Array(COUNT);
    const queue=frontier();
    function offer(i,cost,parent){
      if(blocked[i]||cost>=g[i])return;
      const x=xAt(i),z=zAt(i);
      if(!elevation[i])elevation[i]=hAt(x,z);
      if(!Number.isFinite(g[i]) && !dry(x,z,elevation[i])){
        blocked[i]=1;
        return;
      }
      // Height samples alone can straddle the narrow channel of a creek.
      if(parent!==-1 && Math.min(elevation[i],elevation[parent])<2.1){
        const px=xAt(parent),pz=zAt(parent);
        const samples=px!==x && pz!==z?5:3;
        for(let j=1;j<samples;j++){
          const a=x+(px-x)*j/samples,b=z+(pz-z)*j/samples;
          if(!dry(a,b,hAt(a,b)))return;
        }
      }
      prev[i]=parent;
      g[i]=cost;
      queue.push(i,cost+Math.hypot(x-tx,z-tz));
    }

    // Real positions are fractional. Connect them by tested segments to
    // nearby cells instead of snapping either end into a wall or river.
    for(let x=Math.ceil(sx-3);x<=sx+3;x++){
      for(let z=Math.ceil(sz-3);z<=sz+3;z++){
        if(!inside(x,z)||blocked[index(x,z)]||!clear(sx,sz,x,z))continue;
        offer(index(x,z),Math.hypot(x-sx,z-sz),-1);
      }
    }

    for(let i=queue.pop();i!==undefined;i=queue.pop()){
      if(blocked[i])continue;
      blocked[i]=1;
      const x=xAt(i),z=zAt(i);
      if(Math.abs(tx-x)<=3 && Math.abs(tz-z)<=3 && clear(x,z,tx,tz)){
        const path=[[tx,tz]];
        for(let k=i;k!==-1;k=prev[k])path.push([xAt(k),zAt(k)]);
        // Pull the path taut with a continuous check against every circle.
        // This eliminates both grid zigzags and unnecessary steering points.
        let anchor=from;
        const result=[];
        for(let k=path.length-1;k>=0;k--){
          if(!clear(...anchor,...path[k])){
            if(!path[k+1]||!clear(...path[k+1],...path[k]))return null;
            anchor=path[k+1];
            result.push(anchor);
          }
        }
        result.push(path[0]);
        return result;
      }
      for(let j=0;j<steps.length;j++){
        const next=i+steps[j];
        if(next<0||next>=COUNT||blocked[next]||Math.abs(xAt(next)-x)>1)continue;
        offer(next,g[i]+(j<4?1:Math.SQRT2),i);
      }
    }
    return null;
  }
}
