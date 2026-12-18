import { daylightMap, prairieMap, DAYLIGHT_DOME } from '../prairie-maps.js';
// Local weather for Living World. The sky is baked only on first entry.
// All colours in the sky shader are display colours, scene lights stay linear.
const { sin, cos, PI, max, min } = Math;
const TAU = PI*2;

function skyMaterial(T, direction) {
  return new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{
      clouds:{value:daylightMap(T)}, turbulence:{value:prairieMap(T,'cloud-field')}, lightDir:{value:direction}, drift:{value:0},
      midday:{value:0}, rain:{value:0}, evening:{value:0}, bow:{value:0}
    },
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D clouds, turbulence;
      ${DAYLIGHT_DOME}
      uniform vec3 lightDir;
      uniform float drift, midday, rain, evening, bow;

      void main() {
        vec3 d = normalize(ray);
        float y = max(0.,d.y);
        float dist = length(d-lightDir);
        float glow = 1. - smoothstep(0.,.65,dist);
        vec3 plate = daylightDome(clouds, d, drift*.14);
        float horizon = exp(-y*8.);
        vec3 sky = plate * mix(vec3(1.08,.99,.87),vec3(.99,1.,1.045),midday);
        sky = mix(sky,vec3(.96,.81,.66),horizon*.20*(1.-midday));
        sky = mix(sky,sky*vec3(1.16,.81,.80)+vec3(.035,.013,.035),evening);
        sky += vec3(.20,.11,.042)*glow*glow*(1.-rain);
        sky += vec3(.23,.16,.081)*exp(-dist*35.)*(1.-rain);
        sky = mix(sky,vec3(1.,.976,.867),(1.-smoothstep(.010,.0135,dist))*(1.-rain));
        if (rain > .0) {
          vec2 sheet = d.xz / max(.08,y+.18) * .21;
          float cloud = texture2D(turbulence,sheet+vec2(drift*.8,0.)).r;
          float shadow = dot(plate,vec3(.26,.55,.19));
          vec3 storm = mix(vec3(.24,.29,.34),vec3(.72,.76,.76),shadow*.62+cloud*.42);
          sky = mix(sky,storm,rain*.91);
        }
        if (bow > 0.) {
          // A faint arc over the ridge opposite the sun.
          float r = (length(d+lightDir)-.71)*24.;
          vec3 bands = max(vec3(0.),1.-abs(r-vec3(.5,0.,-.5)));
          sky += bands*bow*.23*smoothstep(.02,.19,y);
        }
        gl_FragColor = vec4(sky,1.);
      }`
  });
}

function dynamic(T, count) {
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage));
  return geo;
}

// The flock shares a single mesh. The inner wing bends at the elbow while
// the tip lags behind, with short beats interspersed with long glides.
function flight(T) {
  const flock=new T.Mesh(dynamic(T,7*12),new T.MeshBasicMaterial({color:0x332e39,side:T.DoubleSide,toneMapped:false}));
  flock.name='prairie-swifts';
  const pos=flock.geometry.attributes.position;
  function update(t,p) {
    let k=0;
    for(let i=0;i<7;i++){
      const a=t*.115+.48+i*.067, radius=64+i*1.7;
      const dx=sin(a), dz=cos(a);
      const x=p.x+dx*radius-38+i*1.55, z=p.z+dz*radius+12;
      const y=p.y+15+i*.92+1.6*sin(a*4+i*1.9);
      const beat=max(0,sin(t*1.57+i)), flap=t*9+i*3;
      const elbow=.14+beat*.27*sin(flap), tip=.22+beat*.71*sin(flap-.54);
      for(let j=-1;j<=1;j+=2){
        const wx=j*.51*dx, wz=j*.51*dz;
        pos.setXYZ(k++,x+dz*.36,y,z-dx*.36);
        pos.setXYZ(k++,x+wx,y+elbow,z+wz);
        pos.setXYZ(k++,x-dz*.39,y,z+dx*.39);
        pos.setXYZ(k++,x+wx,y+elbow,z+wz);
        pos.setXYZ(k++,x+wx*2-dz*.46,y+tip,z+wz*2+dx*.46);
        pos.setXYZ(k++,x-dz*.39,y,z+dx*.39);
      }
    }
    pos.needsUpdate=true;
  }
  return {flock,update};
}

function shower(T) {
  const count=275;
  const drops=new T.LineSegments(dynamic(T,count*2),
    new T.LineBasicMaterial({color:0xe5efff,transparent:true,opacity:.44,depthWrite:false}));
  drops.name='summer-shower';
  const pos=drops.geometry.attributes.position;
  function update(t,camera) {
    for(let j=0;j<count;j++){
      const y=(j*7.19-(t*15)%18+18)%18;
      const x=(j*23.42)%29-14.5-y*.16;
      const z=(j*17.38)%32-16;
      pos.setXYZ(j*2,x,y-5,z);
      pos.setXYZ(j*2+1,x-.06,y-4.64,z);
    }
    pos.needsUpdate=true;
    drops.position.copy(camera.position);
  }
  return {drops,update};
}

function sprites(T,hAt,riverX,riverWidth) {
  // World-space hoof puffs, pollen and paper-lantern glows share one draw.
  const size=32, grains=58, bulbs=54;
  const geo=dynamic(T,size+grains+bulbs), pos=geo.attributes.position;
  const style=new T.BufferAttribute(new Float32Array(pos.count*3),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('style',style);
  const motes = new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      attribute vec3 style;
      varying vec2 v;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(style.x/max(1.,-p.z),1.,84.);
        v=style.yz;
      }`,
    fragmentShader:`
      varying vec2 v;
      void main(){
        vec2 p = gl_PointCoord*2.-1.;
        float r = max(0.,1.-dot(p,p));
        vec3 col = mix(vec3(1.,.83,.57),vec3(.84,.96,1.),step(.5,v.y));
        float a=r*r;
        if (v.y>1.5) {
          col=mix(vec3(1.,.50,.10),vec3(1.,1.,.80),smoothstep(.71,.97,r));
          a=min(1.,a*a*.56+smoothstep(.82,.93,r));
        }
        gl_FragColor=vec4(col,a*v.x);
      }`
  }));
  motes.name='trail-dust-and-fireflies';
  const life=new Float32Array(size), water=new Uint8Array(size);
  let next=0,travel=0;
  function reset(){
    life.fill(0); style.array.fill(0); travel=0; next=0;
  }
  function update(t,dt,p,rain,festival) {
    const sp=max(0,Math.abs(p.speed));
    if(p.grounded && sp>1.8 && dt>0) {
      travel+=sp*min(dt,.1);
      if(travel>.6){
        travel%=.6;
        const i=next++%size, dx=sin(p.heading), dz=cos(p.heading), side=(next%2?-.39:.39);
        const x=p.x-dx*1.15+side*dz,z=p.z-dz*1.15-side*dx;
        const ground=hAt(x,z);
        const wet=rain|| (Math.abs(riverX(z)-x)<riverWidth(z) && ground<1.23);
        water[i]=wet?1:0;
        life[i]=1;
        pos.setXYZ(i,x,wet?max(1.15,ground)+.1:ground+.12,z);
      }
    }
    for(let i=0;i<size;i++){
      if(life[i]<=0) continue;
      const wet=water[i], f=life[i]=max(0,life[i]-dt*(wet?2.1:.91));
      pos.setXYZ(i,pos.getX(i)+dt*(.38+.2*sin(i)),pos.getY(i)+dt*(wet?2.6*f-.82:.60),pos.getZ(i)+dt*cos(i)*.21);
      style.setXYZ(i,(wet?160:480)*(1.25-f),f*(wet?.54:.26),wet);
    }
    for(let j=0;j<grains;j++){
      const a=j*2.4,r=5+(j*13)%25;
      const x=p.x+cos(a)*r+sin(t*.54+j),z=p.z+sin(a)*r+cos(t*.35+j);
      pos.setXYZ(size+j,x,p.y+2.3+sin(t*.64+j*6.93)*2,z);
      style.setXYZ(size+j,festival?164:65,rain?0:.48+.36*sin(t*1.61+j),festival?2:0);
    }
    if(festival){
      for(let j=0;j<bulbs;j++){
        const i=j+size+grains;
        const r=22+j%9*2.6, a=j*2.4;
        pos.setXYZ(i,p.x+sin(a)*r,p.y+6+(j*7.1+t*.75)%24,p.z+cos(a)*r);
        style.setXYZ(i,480,.73+.26*sin(t*2+j),2);
      }
    }
    pos.needsUpdate=style.needsUpdate=true;
    geo.setDrawRange(0,size+grains+(festival?bulbs:0));
  }
  return {motes,update,reset};
}

export function createWeather({THREE:T,scene,hAt,riverX,riverWidth,hemi,sun,camera,skyUniforms}) {
  const group=new T.Group();
  group.name='living-weather';
  group.visible=false;
  const direction=skyUniforms.sunDir.value;
  const original=scene.children.find(obj=>obj.material?.uniforms===skyUniforms);
  const sky=new T.Mesh(new T.SphereGeometry(1,32,16),skyMaterial(T,direction));
  const u=sky.material.uniforms;
  sky.name='prairie-sky';
  sky.renderOrder=4;
  const birds=flight(T), rain=shower(T), dust=sprites(T,hAt,riverX,riverWidth);
  for(const obj of [sky,birds.flock,rain.drops,dust.motes]) {
    obj.frustumCulled=false;
    group.add(obj);
  }
  let prior=null;
  const tint=new T.Color(), gold=new T.Color(0xffdeb0).convertSRGBToLinear();
  const daylight=new T.Color(0xffedd1).convertSRGBToLinear();

  function start(){
    prior={
      sky:original?.visible,dir:direction.clone(),position:sun.position.clone(),
      sun:sun.color.clone(),power:sun.intensity,
      fill:hemi.color.clone(),ground:hemi.groundColor.clone(),ambient:hemi.intensity,
      fog:scene.fog.color.clone(),density:scene.fog.density
    };
    if(original) original.visible=false;
    group.visible=true;
  }

  function update(t,dt,p,state) {
    if(!prior) start();
    const chapter=state.chapter;
    const storm=chapter===7, dawn=chapter===8, festival=chapter===10||!!state.ending;
    const phase=t*.012+(chapter-1)*.94;
    const day=storm||dawn||festival?0:.5-.5*cos(phase);
    const glow=festival?.91:dawn?.21:.04;
    u.midday.value=day;
    u.rain.value=storm?1:0;
    u.bow.value=dawn?1:0;
    u.evening.value=glow;
    u.drift.value=(t*.00055)%1;
    sun.position.set(28-64*day+20*sin(phase), (dawn?12:festival?10:34)+42*day, 100);
    direction.copy(sun.position).normalize();
    sun.color.copy(gold).lerp(daylight,day);
    if(storm) sun.color.setHex(0xc8dfef).convertSRGBToLinear();
    sun.intensity=storm?.57:festival?.96:1.39+day*.13;
    hemi.color.setHex(storm?0xc3d5e8:festival?0xb1bbee:0xc5d4dc).convertSRGBToLinear();
    hemi.groundColor.setHex(festival?0x836255:0x735e48).convertSRGBToLinear();
    hemi.intensity=storm?.99:festival?.83:.93-day*.11;
    const fog=scene.fog;
    fog.color.setHex(storm?0xa4adb0:festival?0xc49686:0xc5b5a0).convertSRGBToLinear();
    fog.color.lerp(tint.setHex(0xc2dce6).convertSRGBToLinear(),day);
    fog.density=storm?.009:festival?.00465:.0037-day*.0007;
    rain.drops.visible=storm;
    birds.flock.visible=!storm;
    if(storm) rain.update(t,camera);
    else birds.update(t,p);
    dust.update(t,dt,p,storm,festival);
  }

  function stop() {
    if(!prior) return;
    if(original) original.visible=prior.sky;
    direction.copy(prior.dir);
    sun.position.copy(prior.position);
    sun.color.copy(prior.sun);
    sun.intensity=prior.power;
    hemi.color.copy(prior.fill);
    hemi.groundColor.copy(prior.ground);
    hemi.intensity=prior.ambient;
    scene.fog.color.copy(prior.fog);
    scene.fog.density=prior.density;
    group.visible=false;
    dust.reset();
    prior=null;
  }

  return {group,update,stop};
}
