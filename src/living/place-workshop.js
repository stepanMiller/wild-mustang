// A small kit of reusable primitives. Each district is baked into a single
// indexed surface with warm directional light, cool shadows and a sunlit edge.
export function workshop(T, group) {
  const shapes=new Map(), colors=new Map();
  const paint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  const stamp=(key,make)=>{
    if(!shapes.has(key))shapes.set(key,make());
    return shapes.get(key);
  };
  const labelVertices=[],labelUV=[],labelIndices=[],names=[];
  const vector=new T.Vector3(),normal=new T.Vector3(),q=new T.Quaternion(),up=new T.Vector3(0,1,0);
  const matrix=new T.Matrix4(),frame=new T.Matrix4(),scale=new T.Vector3(),eu=new T.Euler();
  const light=new T.Vector3(-.59,.64,.51),sun=new T.Vector3(.57,.59,-.56);
  const nm=new T.Matrix3();
  let pos=[],rgb=[],idx=[];
  function color(c){
    if(!colors.has(c))colors.set(c,new T.Color(c).convertSRGBToLinear());
    return colors.get(c);
  }
  function at(x=0,y=0,z=0,yaw=0){
    frame.makeRotationY(yaw).setPosition(x,y,z);
    return kit;
  }
  function point(x,y,z){return vector.set(x,y,z).applyMatrix4(frame).toArray()}
  function bake(g,c,x,y,z,w,h,d,rotation,lit=false){
    if(rotation?.isQuaternion)q.copy(rotation);
    else q.setFromEuler(eu.set(rotation?.[0]||0,rotation?.[1]||0,rotation?.[2]||0));
    matrix.compose(vector.set(x,y,z),q,scale.set(w,h,d)).premultiply(frame);
    nm.getNormalMatrix(matrix);
    const base=pos.length/3, tint=color(c);
    const p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){
      vector.fromBufferAttribute(p,i).applyMatrix4(matrix);
      pos.push(vector.x,vector.y,vector.z);
      normal.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();
      const key=Math.max(0,normal.dot(light)), rim=Math.max(0,normal.dot(sun))**3;
      const v=lit?1:Math.max(.22,.63+.2*normal.y+.52*key+.36*rim);
      rgb.push(tint.r*(lit?1.55:v)+rim*.065,tint.g*(lit?1.27:v*.89),tint.b*(lit?1:.21+v*.74)+.012*(1-key));
    }
    if(g.index){for(const i of g.index.array)idx.push(i+base);}
    else for(let i=0;i<p.count;i++)idx.push(base+i);
  }
  const cube=stamp('box',()=>new T.BoxGeometry());
  const pebble=stamp('rock',()=>new T.DodecahedronGeometry(1,0));
  function box(c,x,y,z,w,h,d,rotation,lit){bake(cube,c,x,y,z,w,h,d,rotation,lit)}
  function rock(c,x,y,z,w,h,d,rotation){bake(pebble,c,x,y,z,w,h,d,rotation)}
  function pole(c,a,b,r,end=r,n=7,lit=false) {
    const g=stamp('pole'+n+':'+(end/r).toFixed(2),()=>new T.CylinderGeometry(end/r,1,1,n));
    vector.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=vector.length();
    q.setFromUnitVectors(up,vector.normalize());
    bake(g,c,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,length,r,q,lit);
  }
  function polygon(c,points){
    const start=pos.length/3,t=color(c);
    for(const p of points){pos.push(...point(...p));rgb.push(t.r,t.g*.93,t.b*.97)}
    for(let i=2;i<points.length;i++)idx.push(start,start+i-1,start+i);
  }
  function label(text,x,y,z,width,height,back=false) {
    if(typeof document==='undefined')return;
    if(!names.includes(text))names.push(text);
    const base=labelVertices.length/3,k=names.indexOf(text);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      labelVertices.push(...point(x+(u-.5)*width*(back?-1:1),y+(v-.5)*height,back?-z:z));
      labelUV.push(u, k+1-v);
    }
    labelIndices.push(base,base+1,base+2,base,base+2,base+3);
  }
  function flush(name){
    if(!idx.length)throw Error(name);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setIndex(idx);
    const mesh=new T.Mesh(geo,paint);mesh.name=name;group.add(mesh);
    pos=[];rgb=[];idx=[];at();
    return mesh;
  }
  function finish(){
    for(const geo of shapes.values())geo.dispose();
    if(!names.length)return;
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=2**Math.ceil(Math.log2(112*names.length));
    const row=canvas.height/names.length,ctx=canvas.getContext('2d');
    ctx.textBaseline='middle';ctx.textAlign='center';
    names.forEach((name,i)=>{
      ctx.save();ctx.translate(256,(i+.51)*row);ctx.scale(1,row/108);
      ctx.font='bold 79px Georgia, serif';
      ctx.shadowColor='#402332';ctx.shadowOffsetY=5;ctx.lineWidth=5;
      ctx.strokeStyle='#602f2b';ctx.strokeText(name,0,0,465);
      ctx.fillStyle='#fff0ab';ctx.fillText(name,0,0,465);ctx.restore();
    });
    const map=new T.CanvasTexture(canvas);map.encoding=T.sRGBEncoding;
    const geo=new T.BufferGeometry();geo.setIndex(labelIndices);
    geo.setAttribute('position',new T.Float32BufferAttribute(labelVertices,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(labelUV.map((v,i)=>i%2?1-v/names.length:v),2));
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false,alphaTest:.045}));
    mesh.name='LivingSignPaint';group.add(mesh);
  }
  const kit={at,point,box,pole,rock,polygon,label,flush,finish,indexCount:()=>idx.length};
  return kit;
}
