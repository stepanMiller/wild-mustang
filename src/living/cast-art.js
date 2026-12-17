// Outfit colours in sRGB. Each character is a single indexed skin, including
// clothing and props. Only the existing Alex model needs a separate rig.
import {horseMaterial} from '../characters/horse-shading.js';

// stature, face, hair, shirt, waistcoat, hat, neckerchief
const outfits={
  ray: [1.26,0xf7b27c,0x603429,0xffefc6,0x28536a,0xe7a452,0xe94731],
  mira:[1.18,0xd88954,0x75301e,0x93dbc4,0x145457,0x288379,0xffb33e],
  lev: [1.22,0xf0a973,0x773c2a,0xffdfa4,0x43724c,0x65364a,0xda532d],
  captain:[1.35,0xab654b,0xe5c192,0x365f91,0x214074,0x233959,0xffc54b],
  dan: [1.22,0xfcbd82,0xbb5526,0x486da1,0x325179,0xc39659,0xfbd064],
  joe: [1.25,0x9c593e,0x30202a,0x355d86,0x2f4269,0x284462,0xd68139],
  rose:[1.17,0xf5b586,0x562823,0xf9c8ad,0x9d3042,0xbd4748,0xfbd56d],
  ben: [1.34,0xad6045,0x3d2828,0xd48253,0x603027,0x694942,0x70bdb2],
  nell:[1.15,0xd98456,0x391d26,0xffede1,0x534168,0x52446f,0xe67160],
  tom: [1.24,0xf3b78e,0xdad5c2,0x93becb,0x345774,0x365573,0xcc4433],
  june:[1.27,0x965541,0x2f2026,0xe5f8de,0x387c83,0xece2bb,0x76caad],
  sam: [1.26,0xda9060,0x452527,0xffe4ba,0x7a2e3a,0x493348,0x52bdc3],
  may: [1.14,0xf7b684,0xaaa493,0xffda93,0x527b3b,0xeec369,0x984286],
  eli: [1.29,0xc47b4e,0x492737,0x96bba9,0x53493e,0x926948,0xed733d],
};
const leather=0x5b3026,brass=0xffc047,ivory=0xfff2d2,ink=0x28192a;

// Primitives are authored in bind coordinates. Join them here, rather than
// updating many separate matrices or issuing a draw for every button.
function skinBuilder(T,actor) {
  const vertices=[],normals=[],rgb=[],indices=[],far=[],joints=[],weights=[],bones=[];
  const color=new T.Color();
  function bone(name,parent,x,y,z) {
    const b=new T.Bone();
    b.name=name;
    b.position.set(x,y,z);
    (parent||actor).add(b);
    bones.push(b);
    return b;
  }
  function add(b,col,g,x=0,y=0,z=0,sx=1,sy=1,sz=1,a=0) {
    const base=vertices.length/3, index=bones.indexOf(b);
    const {position:p,normal:n}=g.attributes;
    const c=Math.cos(a),s=Math.sin(a);
    color.setHex(col).convertSRGBToLinear();
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)*sx,v=p.getY(i)*sy;
      vertices.push(x+u*c-v*s,y+u*s+v*c,z+p.getZ(i)*sz);
      const nx=n.getX(i)/sx,ny=n.getY(i)/sy,nz=n.getZ(i)/sz;
      const l=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
      normals.push((nx*c-ny*s)*l,(nx*s+ny*c)*l,nz*l);
      rgb.push(color.r,color.g,color.b);
      joints.push(index,0,0,0);
      weights.push(1,0,0,0);
    }
    for(const j of g.index.array)indices.push(base+j);
    // Reuse alternate rings at distance. Both ranges reference exactly
    // the same skin, so they stay in step even in the middle of a wave.
    if(g.type==='SphereGeometry'){
      const {widthSegments:w,heightSegments:h}=g.parameters;
      for(let row=0;row<h;row+=2)for(let col=0;col<w;col+=2){
        const end=Math.min(h,row+2),span=Math.min(2,w-col);
        const j=base+row*(w+1)+col,k=base+end*(w+1)+col;
        if(row>0)far.push(j+span,j,k+span);
        if(end!==h)far.push(j,k,k+span);
      }
    }else for(const j of g.index.array)far.push(base+j);
  }
  function finish(){
    const g=new T.BufferGeometry();
    const attr=(name,data,n)=>g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    attr('position',vertices,3);
    attr('normal',normals,3);
    attr('color',rgb,3);
    attr('skinWeight',weights,4);
    attr('motion',new Float32Array(weights.length),4);
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    const nearCount=indices.length,farCount=far.length;
    g.setIndex(indices.concat(far));
    g.setDrawRange(0,nearCount);
    for(const buffer of [vertices,normals,rgb,joints,weights,indices,far])buffer.length=0;
    g.boundingSphere=new T.Sphere(new T.Vector3(0,1.25,0),1.85);
    actor.updateMatrixWorld(true);
    const mesh=new T.SkinnedMesh(g,horseMaterial(T)),skeleton=new T.Skeleton(bones);
    mesh.name='ResidentSkin';
    const center=new T.Vector3(),eye=new T.Vector3();
    mesh.onBeforeRender=(_renderer,_scene,camera)=>{
      center.set(0,1.4,0).applyMatrix4(mesh.matrixWorld);
      eye.setFromMatrixPosition(camera.matrixWorld);
      if(eye.distanceToSquared(center)>19*19)g.setDrawRange(nearCount,farCount);
      else g.setDrawRange(0,nearCount);
    };
    mesh.bind(skeleton,new T.Matrix4());
    actor.add(mesh);
    return ()=>{g.dispose();mesh.material.dispose();skeleton.dispose?.();};
  }
  return {bone,add,finish};
}

export function dress(T,actor,id,offset) {
  const [size,skin,hair,shirt,vest,hat,scarf]=outfits[id]||outfits.eli;
  const {bone,add,finish}=skinBuilder(T,actor);
  const hips=bone('Hips',null,0,.88,0), chest=bone('Chest',hips,0,.16,0);
  const head=bone('Head',chest,0,.61,0),eyes=bone('Eyes',head,0,.26,0);
  const bead=new T.SphereGeometry(1,7,5),egg=new T.SphereGeometry(1,12,8),cube=new T.BoxGeometry(1,1,1);
  function oval(b,c,x,y,z,w,h,d,a=0){
    const small=Math.max(w,h,d)<.115;
    add(b,c,small?bead:egg,x,y,z,w,h,d,a);
  }
  function box(b,c,x,y,z,w,h,d,a=0){
    add(b,c,cube,x,y,z,w,h,d,a);
  }
  function cylinder(b,c,x,y,z,r,base,h,d=1,a=0){
    add(b,c,new T.CylinderGeometry(r,base,h,12),x,y,z,1,1,d,a);
  }
  const soldier=['captain','dan','joe'].includes(id);
  const beard=['ray','lev','tom','captain','ben'].includes(id);
  const glasses=['lev','nell','may'].includes(id);
  const longHair=['mira','june','rose','nell','may'].includes(id);
  const pants=soldier?0x233960:longHair?0x4a3647:0x384768;
  const limbs=[];
  for(const s of [-1,1]){
    const x=s*.148, side=s===1?'Left':'Right';
    const thigh=bone(side+'Hip',hips,x,0,0),shin=bone(side+'Knee',thigh,0,-.41,0);
    const arm=bone(side+'Arm',chest,s*.324,.42,0),fore=bone(side+'Elbow',arm,0,-.31,0);
    limbs.push({s,thigh,shin,arm,fore});
    cylinder(thigh,pants,x,.69,0,.139,.109,.48,.98);
    oval(shin,pants,x,.46,0,.111,.115,.109);
    cylinder(shin,leather,x,.265,0,.111,.092,.37);
    cylinder(shin,0x97502e,x,.395,0,.12,.118,.064);
    oval(shin,leather,x,.097,.062,.115,.103,.195);
    oval(shin,ink,x,.042,.057,.116,.041,.198);
    if(soldier)box(thigh,brass,x+s*.12,.73,0,.019,.36,.045);
    const a=s*.324;
    oval(arm,shirt,a,1.43,0,.122,.136,.132);
    cylinder(arm,shirt,a,1.29,0,.113,.094,.30);
    oval(fore,shirt,a,1.15,0,.102,.099,.1);
    cylinder(fore,shirt,a,1.04,0,.098,.076,.23);
    cylinder(fore,soldier?brass:ivory,a,.96,0,.095,.093,.071);
    oval(fore,skin,a,.85,.017,.087,.11,.089);
    oval(fore,skin,a-s*.05,.872,.067,.042,.064,.043);
    if(soldier)oval(arm,brass,a,1.55,0,.115,.035,.083);
    if(id==='ben'&&s>0){
      box(fore,0xb87643,a,.85,.08,.055,.05,.5);
      box(fore,0x566173,a,.85,.31,.143,.25,.12);
    }
  }
  oval(hips,pants,0,.91,0,.29,.18,.196);
  cylinder(chest,vest,0,1.22,0,.33,.28,.58,.68);
  oval(chest,vest,0,1.48,0,.325,.114,.208);
  cylinder(chest,skin,0,1.602,0,.108,.119,.195);
  cylinder(hips,leather,0,.954,0,.296,.297,.093,.706);
  box(hips,brass,0,.955,.209,.135,.084,.025);
  for(let i=0;i<3;i++)oval(chest,brass,0,1.103+i*.106,.21+i*.004,.019,.021,.014);
  for(const s of [-1,1])box(chest,shirt,s*.078,1.432,.209,.071,.24,.041,-s*.51);
  cylinder(chest,scarf,0,1.555,0,.166,.232,.107,.98);
  oval(chest,scarf,-.019,1.466,.219,.115,.108,.042,.38);
  oval(chest,scarf,.15,1.529,.154,.088,.05,.04,.21);
  if(id==='ray'){
    for(const [y,z,x,r] of [[1.366,.229,.183,.093],[2.224,.311,0,.073]]){
      const p=[],idx=[];
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5,l=i%2?r*.48:r;
        p.push(x+Math.sin(a)*l,y+Math.cos(a)*l,z);
        idx.push(10,(i+1)%10,i);
      }
      p.push(x,y,z+.028);
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setIndex(idx);g.computeVertexNormals();
      add(y<2?chest:head,brass,g);
    }
  }
  if(id==='mira'||id==='eli'){
    for(const s of [-1,1]){
      box(chest,leather,s*.091,1.387,.232,.03,.33,.029,-s*.33);
      cylinder(chest,0x283646,s*.071,1.212,.276,.048,.069,.212,1,-s*.099);
      cylinder(chest,brass,s*.071,1.146,.276,.07,.071,.038);
    }
  }
  if(id==='lev'||id==='eli'){
    box(chest,0x984927,0,1.273,-.285,.556,.543,.239);
    for(const s of [-1,1])box(chest,leather,s*.162,1.279,-.401,.055,.53,.05);
    cylinder(chest,ivory,0,1.574,-.295,.077,.078,.714,1,Math.PI/2);
    box(chest,leather,0,1.568,-.295,.068,.168,.161);
  }
  if(['june','rose','lev'].includes(id)){
    const bag=id==='june'?0x9d4435:leather;
    box(chest,leather,-.018,1.263,.231,.047,.743,.04,-.59);
    box(hips,bag,-.224,.903,.221,.332,.272,.135);
    box(hips,0xbb713f,-.224,.975,.289,.34,.132,.032);
    if(id==='rose')box(hips,ivory,-.238,1.052,.221,.195,.149,.022,.32);
    oval(hips,brass,-.224,.912,.31,.029,.032,.015);
  }
  if(id==='ben'){
    box(hips,leather,0,.796,.206,.51,.36,.056);
    box(hips,0x915132,0,.804,.237,.232,.105,.031);
  }
  if(id==='june'){
    // Two mint leaves on the doctor's satchel.
    for(const s of [-1,1])oval(hips,0x85e4bc,-.224+s*.048,.846,.292,.054,.021,.01,s*.41);
  }
  if(id==='sam'){
    oval(chest,0xb15c2e,.111,1.171,.285,.22,.22,.073);
    oval(chest,0xffd786,.111,1.171,.31,.187,.19,.064);
    oval(chest,leather,-.008,1.233,.368,.05,.05,.01);
    box(chest,leather,-.245,1.326,.352,.5,.065,.039,-.379);
    box(chest,brass,-.479,1.42,.352,.142,.088,.048,-.379);
  }
  // Portrait, including eyelids, asymmetric locks and a curved smile.
  oval(head,hair,0,1.965,-.05,.306,.312,.272);
  oval(head,skin,0,1.901,.031,.282,.302,.25);
  if(beard&&id!=='ray')oval(head,hair,0,1.718,.072,.237,.159,.189);
  oval(head,skin,0,1.79,.114,.22,.156,.158);
  for(const s of [-1,1]){
    oval(head,skin,s*.273,1.869,.02,.056,.084,.048);
    oval(head,hair,s*.249,1.993,.092,.043,.136,.085,s*.19);
    oval(head,0xd97055,s*.169,1.831,.221,.057,.028,.015);
    oval(eyes,ivory,s*.106,1.913,.26,.064,.066,.024);
    oval(eyes,id==='mira'?0x126560:0x673521,s*.1,1.915,.278,.04,.054,.018);
    oval(eyes,ink,s*.099,1.92,.288,.029,.042,.016);
    oval(eyes,0xffffff,s*.099-.012,1.943,.305,.014,.016,.009);
    oval(head,hair,s*.106,2.006,.256,.069,.016,.014,s*-.071);
    if(glasses)add(head,brass,new T.TorusGeometry(.088,.009,5,16).translate(s*.111,1.908,.297));
    oval(head,0x832e24,s*.035,1.739,.27,.043,.013,.012,s*.367);
    if(beard)oval(head,hair,s*.071,1.795,.268,.096,.037,.034,s*.213);
  }
  if(glasses)box(head,brass,0,1.913,.291,.055,.017,.025);
  oval(head,skin,0,1.843,.274,.051,.054,.057);
  oval(head,hair,-.115,2.097,.187,.16,.07,.087,.334);
  if(id==='mira'||id==='rose'){
    for(let i=0;i<6;i++)oval(head,hair,.179+(i%2)*.062,1.832-i*.078,-.165-.034*i,.093-i*.005,.106,.088);
    oval(head,scarf,.207,1.395,-.342,.084,.049,.075);
  }else if(longHair)oval(head,hair,0,1.928,-.287,.193,.18,.193);
  if(id==='nell'){
    add(head,brass,new T.TorusGeometry(.308,.019,6,16,Math.PI).translate(0,1.918,0));
    for(const s of [-1,1])oval(head,leather,s*.317,1.894,0,.055,.111,.11);
  }else if(id==='ben'){
    for(let i=0;i<5;i++)oval(head,hair,(i-2)*.099,2.171,.063,.115,.149,.143,-.16*i);
  }else{
    const cap=['tom','rose'].includes(id),round=['lev','june','may'].includes(id);
    const brim=new T.CylinderGeometry(1,1,.038,24).scale(cap?.29:round?.405:.48,1,.422);
    const p=brim.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+(cap?0:.38)*p.getX(i)**2);
    brim.computeVertexNormals();
    add(head,hat,brim.translate(0,2.119,cap?.075:0));
    if(round)oval(head,hat,0,2.16,0,.326,.264,.303);
    else cylinder(head,hat,0,2.244,0,cap?.329:.264,.327,cap?.189:.256,.923);
    cylinder(head,soldier?brass:leather,0,2.19,0,.319,.329,.067,.943);
    if(id==='may'||id==='mira'){
      for(let i=0;i<5;i++)oval(head,ivory,.214+.046*Math.cos(i*1.257),2.203+.046*Math.sin(i*1.257),.234,.031,.033,.023);
      oval(head,brass,.214,2.203,.256,.029,.028,.019);
    }
  }
  const dispose=finish();
  actor.scale.set(size*(id==='ben'||id==='lev'?1.105:1),size,size);
  let phase=offset,gesture=0,watch=0;
  function update(dt,{speed,wave,clock,attention}){
    const t=clock+offset,pace=Math.min(1,speed/1.5),stride=Math.min(.75,speed*.205);
    phase+=dt*Math.min(13,speed*3.29/size);
    gesture+=((wave?1:0)-gesture)*Math.min(1,dt*6.5);
    const survey=(id==='mira'||id==='eli'||id==='captain')&&Math.sin(.62*t)>.6;
    watch+=((survey&&!attention&&speed<.2?1:0)-watch)*Math.min(1,dt*4);
    hips.position.y=.88-.034*pace+.036*pace*Math.cos(phase*2);
    chest.rotation.set(.051*pace+Math.sin(t*2)*.014,Math.sin(phase)*pace*.101,.028*Math.sin(t));
    const nod=(id==='lev'||id==='ray')?.153*gesture*Math.sin(t*5.6):0;
    head.rotation.set(.045*Math.cos(2*t)-(attention?.119:0)+nod,
      (.101+watch*.27)*Math.sin(t),.084*gesture);
    eyes.scale.y=1-.962*Math.max(0,Math.sin(t*1.667))**250;
    for(const {s,thigh,shin,arm,fore} of limbs){
      const swing=Math.sin(phase)*s*stride,flex=Math.max(0,s*Math.cos(phase))*stride;
      thigh.rotation.x=-swing-.493*flex;
      shin.rotation.x=1.169*flex;
      const greet=s<0?gesture:0, strum=id==='sam'?(1-gesture)*(1-pace):0;
      const salute=s<0?Math.max(watch,soldier?greet:0):0;
      const wallet=(id==='rose'||id==='lev'||id==='june')&&s<0?(1-gesture)*(1-pace):0;
      const raise=Math.max(salute,greet);
      arm.rotation.set(swing*(1-raise)-.219*raise-.492*strum-.76*salute,0,
        s*(.105+1.48*raise+.38*salute));
      fore.rotation.set(-.17-.32*pace-.28*greet-.94*strum-.88*wallet-.23*salute,0,
        s*(.048+raise*(1.427+.324*Math.sin(t*9)*(1-salute))+.65*salute
          -strum*(.529+.23*Math.sin(t*7))-.44*wallet));
    }
  }
  return {update,dispose};
}
