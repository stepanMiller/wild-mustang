// The siding is graded between sleepers. A stopped locomotive keeps steam
// up. Its bright lamp and red buffers face the public crossing.
const iron=0x29354a,dark=0x212132,steel=0x728092,red=0xcb3c2f;
const gold=0xf4b64b,brass=0xbd762e,cream=0xffeba6,teal=0x176971,pine=0x956043;
const {PI,sin,cos}=Math;
export function rail(b){
  const {T,at,box,pole,rock,polygon,label,hAt,group,block,flush}=b;
  const x=44,z=37;
  // Shallow trackbed. The sleepers narrow towards the far end in the hills.
  for(let k=21;k<99;k++){
    const y=hAt(x,k),next=hAt(x,k+1);
    at(x,y,k);
    box(pine,0,.052,0,3.34,.134,.38);
    for(const side of [-1,1]){
      box(steel,side*1.13,.196+(next-y)*.5,.5,.145,.18,1.035,[-Math.atan(next-y),0,0]);
      if(k%6===0){
        const c=side===1?1.5:-1.5;box(iron,c,.14,0,.19,.068,.15);
      }
    }
  }
  for(const k of [25,49,69,87]){
    at(50,hAt(50,k),k);
    pole(pine,[0,-.42,0],[0,6.95,0],.145,.121);
    for(let i=0;i<2;i++)box(pine,0,6.29+i*.56,0,2.27,.175,.165);
    for(const j of [-1,1])pole(cream,[j*.83,6.89,0],[j*.83,7.17,0],.1);
  }
  // Stop block at the end of the short siding.
  at(x,hAt(x,21),21);
  box(red,0,.64,0,3,.85,.33);
  for(const j of [-1,1])pole(cream,[j*.57,.69,.15],[j*.57,.69,.3],.24);
  const y=hAt(x,z)+.287;
  at(x,y,z);
  function wheels(d,r){
    pole(dark,[-1.42,r,d],[1.42,r,d],.15);
    for(const s of [-1,1]){
      const center=[1.33*s,r,d];
      pole(dark,[1.02*s,r,d],[1.29*s,r,d],r,r,18);
      pole(red,[1.29*s,r,d],center,r*.83,r*.83,16);
      for(let j=0;j<8;j++){
        const a=j*PI/4;
        pole(gold,center,[1.34*s,r+r*.78*sin(a),d+r*.78*cos(a)],.038,.044,5);
      }
      pole(brass,center,[1.44*s,r,d],r*.19,r*.22);
    }
  }
  for(const k of [-3.01,-1.15,.71])wheels(k,.89);
  wheels(2.32,.51);wheels(3.51,.51);
  box(red,0,1.41,.14,2.37,.81,8.84);
  box(iron,0,1.82,-.12,3.19,.21,8.89);
  for(const s of [-1,1]){
    const side=s*1.41;
    pole(steel,[side,.87,-3],[side,.87,.76],.074);
    pole(steel,[side,.87,-1.22],[side,1.45,2.45],.07);
    pole(iron,[side,1.36,1.96],[side,1.36,2.86],.29,.29,9);
    pole(brass,[side,1.36,2.8],[side,1.36,2.89],.3);
    pole(brass,[side,2.27,-1.7],[side,2.27,3.51],.043);
    for(let k=0;k<4;k++)pole(iron,[side,1.92,k*1.58-1.4],[side,2.3,k*1.58-1.4],.038);
  }
  // Copper-bound boiler, domes and flared funnel.
  pole(iron,[0,2.91,-1.98],[0,2.91,3.79],1.18,1.18,20);
  for(const d of [-1.64,-.36,.9,2.14,3.58]){
    pole(d===3.58?gold:brass,[0,2.91,d],[0,2.91,d+.092],1.201,1.201,20);
  }
  pole(steel,[0,2.91,3.79],[0,2.91,3.91],1.14,1.14,20);
  pole(dark,[0,2.91,3.9],[0,2.91,4.01],1,1,20);
  for(let i=0;i<12;i++){
    const a=i*PI/6;
    rock(gold,.89*cos(a),2.91+.89*sin(a),4,.055,.055,.07);
  }
  pole(brass,[0,2.91,4],[0,2.91,4.084],.5,.5,14);
  pole(red,[0,2.91,4.084],[0,2.91,4.11],.414,.414,14);
  label('7',0,2.91,4.119,2,.69);
  for(const d of [-.81,1.09]){
    pole(d===1.09?red:brass,[0,3.77,d],[0,4.49,d],.48,.43,12);
    pole(gold,[0,4.48,d],[0,4.61,d],.43,.31,12);
    pole(brass,[0,4.6,d],[0,4.65,d],.3,.08,12);
  }
  pole(iron,[0,3.79,2.81],[0,5.78,2.81],.4,.51,12);
  pole(dark,[0,5.02,2.81],[0,5.86,2.81],.47,.81,14);
  pole(gold,[0,5.84,2.81],[0,6,2.81],.84,.84,14);
  pole(iron,[0,5.99,2.81],[0,6.12,2.81],.81,.81,14);
  box(iron,0,4.31,3.59,.87,.86,.95);
  pole(gold,[0,4.38,4.05],[0,4.38,4.12],.4,.38,14);
  pole(cream,[0,4.38,4.11],[0,4.38,4.19],.31,.31,14,true);
  // Cowcatcher bars and runboard.
  box(red,0,1.23,4.51,3.3,.41,.21);
  for(let i=-6;i<=6;i++){
    const w=i*.239;
    pole(red,[w,1.16,4.54],[w,.35,5.38-Math.abs(w)*.4],.069,.085,5);
  }
  for(const s of [-1,1]){
    pole(iron,[0,.35,5.38],[1.5*s,.35,4.78],.098);
    pole(dark,[.95*s,1.22,4.44],[.95*s,1.22,4.85],.18,.25,10);
  }
  // Cab, windows and roof.
  box(teal,0,3.24,-3,2.83,2.76,2.51);
  for(const s of [-1,1]){
    box(cream,s*.91,4.13,-1.74,.69,.89,.04,null,true);
    for(let k=0;k<2;k++){
      box(pine,s*1.427,3.92,-3.51+k*1.06,.036,1.37,.98);
      box(cream,s*1.46,3.92,-3.51+k*1.06,.036,1.15,.8,null,true);
    }
    box(brass,1.437*s,3.18,-3,.105,.1,2.42);
    box(iron,.83*s,4.92,-3,1.87,.24,3.43,[0,0,-s*.17]);
    box(brass,1.69*s,4.74,-3,.124,.13,3.39);
  }
  for(const d of [-3.28,-1.17,.94,3.51])block(x,z+d,1.43,5.74);
  // Tender and a pile of coal.
  at(x,hAt(x,30)+.286,30);
  for(const k of [-1.27,1.27])wheels(k,.63);
  box(red,0,1,0,2.61,.49,4.03);
  box(teal,0,1.89,0,2.82,1.66,3.88);
  box(brass,0,2.71,0,2.9,.134,4.04);
  for(let k=0;k<9;k++)rock(k%2?dark:iron,(k%3-1)*.71,2.68+sin(k*8)*.12,(Math.floor(k/3)-1)*1.19,.68,.47,.71,[0,k*.67,.33]);
  for(const s of [-1,1])block(x,30+s*1.11,1.37,3.13);
  // Signal on the station side.
  at(40,hAt(40,51.5),51.5);
  pole(iron,[0,-.56,0],[0,5.4,0],.13);
  box(red,-.78,4.89,0,2.36,.415,.19,[0,0,-.33]);
  pole(cream,[0,4.58,-.3],[0,4.58,.29],.27,.27,9,true);
  flush('Railway');
  const smoke=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
    new T.MeshBasicMaterial({color:0xf8e3cd,transparent:true,opacity:.37,depthWrite:false,toneMapped:false}),9);
  smoke.name='Steam';
  group.add(smoke);smoke.frustumCulled=false;
  const matrix=new T.Matrix4();
  return (t,p)=>{
    smoke.visible=Math.hypot(x-p.x,z-p.z)<104;
    if(!smoke.visible)return;
    for(let i=0;i<smoke.count;i++){
      const f=(t*.245+i/smoke.count)%1;
      const r=(.69+f*1.27)*Math.sin(PI*Math.min(1,.08+f*.92))**.55;
      matrix.makeScale(r,r*.82,r);
      matrix.setPosition(x+4.65*f*f+.21*sin(8*f+t),y+6.1+8.38*f,z+2.81-1.48*f+.27*sin(9*f+t*.38));
      smoke.setMatrixAt(i,matrix);
    }
    smoke.instanceMatrix.needsUpdate=true;
  };
}
