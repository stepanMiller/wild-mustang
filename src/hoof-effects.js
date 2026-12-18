// Two fixed-size draws for the rider's trail. A landing in shallow water
// leaves spreading rings. On dry ground the hind feet lift a little grit.
export function createHoofEffects(T,scene) {
  const slots=48, clock={value:0};
  const stampGeo=new T.PlaneGeometry(1,1);
  stampGeo.rotateX(-Math.PI/2);
  const stampState=new T.InstancedBufferAttribute(new Float32Array(slots*2),2);
  stampGeo.setAttribute('stamp',stampState);
  const stampMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3,
    uniforms:{clock},
    vertexShader:`
      attribute vec2 stamp;
      uniform float clock;
      varying vec2 hoofUV;
      varying float age,wet;
      void main(){
        age=clock-stamp.x; wet=stamp.y; hoofUV=uv*2.-1.;
        vec3 p=position; p.xz*=wet>.5?1.+age*2.9:1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 hoofUV; varying float age,wet;
      void main(){
        float r=length(hoofUV),a;
        if(wet>.5){
          a=(1.-smoothstep(.035,.12,abs(r-.79)))*max(0.,1.-age/.84);
          gl_FragColor=vec4(.72,.79,.72,.34*a);
        }else{
          // Unshod hoof, curved toe wall and a softer central impression.
          float heel=smoothstep(-.92,-.40,hoofUV.y);
          a=(1.-smoothstep(.72,.97,r))*(.36+.56*smoothstep(.52,.76,r)*heel);
          gl_FragColor=vec4(.075,.053,.034,a*.56*(1.-smoothstep(5.,9.,age)));
        }
      }`
  });
  const stamps=new T.InstancedMesh(stampGeo,stampMat,slots);
  stamps.frustumCulled=false;stamps.renderOrder=3;stamps.count=0;
  const gritGeo=new T.BufferGeometry(), xyz=new T.Float32BufferAttribute(new Float32Array(slots*3),3);
  const flight=new T.Float32BufferAttribute(new Float32Array(slots*4),4);
  gritGeo.setAttribute('position',xyz);gritGeo.setAttribute('flight',flight);
  gritGeo.setDrawRange(0,0);
  const grit=new T.Points(gritGeo,new T.ShaderMaterial({
    uniforms:{clock,pixels:{value:640}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,pixels;
      attribute vec4 flight;
      varying float age,wet;
      void main(){
        age=clock-flight.w;wet=step(0.,flight.z);
        float t=clamp(age,0.,1.);
        vec3 p=position;
        p.xz+=flight.xy*t;
        p.y+=wet>.5 ? abs(flight.z)*t-4.2*t*t : .24*t+.35*t*t;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float size=wet>.5?.048:(.15+.85*t);
        gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]/max(1.,-eye.z),1.,64.);
      }`,
    fragmentShader:`
      varying float age,wet;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float disc=1.-smoothstep(.08,1.,dot(q,q));
        float fade=wet>.5?.65*(1.-smoothstep(.12,.47,age)):.16*(1.-smoothstep(.1,.87,age));
        gl_FragColor=vec4(mix(vec3(.61,.48,.31),vec3(.72,.81,.83),wet),disc*fade);
      }`
  }));
  grit.frustumCulled=false;grit.renderOrder=4;
  grit.onBeforeRender=renderer=>{grit.material.uniforms.pixels.value=renderer.domElement.height*.5;};
  scene.add(stamps,grit);
  const pose=new T.Object3D(),up=new T.Vector3(0,1,0);
  let nextMark=0,nextGrain=0,lastMark=-100;
  function strike(x,y,z,normal,heading,speed,water){
    const i=nextMark++%slots;
    lastMark=clock.value;
    pose.position.set(x,y+.055,z);
    pose.quaternion.setFromUnitVectors(up,water?up:normal);pose.rotateY(heading);
    pose.scale.set(water?.50:.30,1,water?.50:.40);pose.updateMatrix();
    stamps.setMatrixAt(i,pose.matrix);
    stampState.setXY(i,clock.value,water?1:0);
    stamps.count=Math.min(slots,nextMark);
    stampState.needsUpdate=stamps.instanceMatrix.needsUpdate=true;
    if(speed<4.5&&!water)return;
    for(let j=0;j<(water?4:2);j++){
      const k=nextGrain++%slots,spread=(Math.random()-.5)*(water?1.5:.6);
      const kick=.15+Math.random()*Math.min(1.3,speed*.14);
      xyz.setXYZ(k,x,y+.035,z);
      flight.setXYZW(k,spread*Math.cos(heading)-kick*Math.sin(heading),
        -spread*Math.sin(heading)-kick*Math.cos(heading),water?.65+Math.random()*1.05:-1,clock.value);
    }
    gritGeo.setDrawRange(0,Math.min(slots,nextGrain));
    xyz.needsUpdate=flight.needsUpdate=true;
  }
  return {
    strike,
    update(dt){
      clock.value+=dt;stamps.visible=clock.value-lastMark<9;grit.visible=clock.value-lastMark<1;
    },
    clear(){
      nextMark=nextGrain=stamps.count=0;gritGeo.setDrawRange(0,0);lastMark=-100;
    }
  };
}
