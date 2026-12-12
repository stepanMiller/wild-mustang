// Evening meadow. The map is painted once in terrain coordinates. The two
// verges share the same spline as the worn trail, even at the sharp turns.
import * as T from 'three';
const tau = Math.PI * 2;


function brushMap(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'),size);
  const map = new T.CanvasTexture(canvas);
  map.encoding = T.sRGBEncoding;
  return map;
}

function prairieFloor(size, trail, rand, actors) {
  const map = brushMap(1536,(c,pixels) => {
    c.translate(pixels/2,pixels/2);
    c.scale(pixels/size,pixels/size);
    c.fillStyle = '#4b465d'; c.fillRect(-size/2,-size/2,size,size);
    const stroke = (x,z,w,h,colour,angle) => {
      c.fillStyle=colour; c.beginPath();
      c.ellipse(x,z,w,h,angle,0,tau);c.fill();
    };
    const pick = colours => colours[Math.floor(rand()*colours.length)];
    // Broken patches of slate shadow, warm wheat and dusty rose.
    const shade = ['#303953','#354053','#555061','#343e4f','#514756','#59555a'];
    const light = ['#9c6954','#855457','#d49159','#bb7752','#876155','#815859'];
    const lit = (x,z) => Math.sin(.24*z+.135*x+1.4*Math.cos(x*.22))+.6*Math.cos(.31*x-.17*z);
    for (let k=0;k<3;k++){
      c.globalAlpha = [.65,.44,.28][k];
      for(let i=0;i<[2900,11500,23000][k];i++){
        const x=(rand()-.5)*[440,275,218][k],z=(rand()-.5)*[440,275,218][k];
        const w=(.3+rand())*[13,4.1,1.5][k];
        const sun=lit(x,z)+rand()*1.5>1.33;
        stroke(x,z,w,w*(.09+.31*rand()),pick(sun?light:shade),-.38+.42*Math.sin(x*.2+z*.23)+rand()*.4);
      }
    }
    const points=trail.getSpacedPoints(265);
    c.lineJoin=c.lineCap='round';
    for(const [w,colour,alpha] of [[9,'#945a48',.23],[6.8,'#cf774b',.25],[5.2,'#e89653',.39],[4.3,'#ca7d50',.87],[3,'#f09857',.5]]){
      c.lineWidth=w;c.strokeStyle=colour;c.globalAlpha=alpha;c.beginPath();
      points.forEach(p=>c.lineTo(p.x+(rand()-.5)*.44,p.z+(rand()-.5)*.44));c.stroke();
    }
    const dirt=['#ffd47e','#ffc679','#f8ac64','#985051','#b7684a','#864550','#793d4c','#ab5850'];
    for(let i=0;i<6900;i++){
      const p=points[Math.floor(rand()*points.length)], a=rand()*tau,d=rand()*4.8;
      const x=p.x+Math.cos(a)*d,z=p.z+Math.sin(a)*d;
      c.globalAlpha=.22+rand()*.54;
      stroke(x,z,.09+rand()**2*.91,.04+rand()*.29,pick(d>2.7 && rand()<.48 ? shade : dirt),-.88+rand()*.84);
    }
  });
  const detail = brushMap(256,(c,n) => {
    c.fillStyle='#ded4ce';c.fillRect(0,0,n,n);
    for(let i=0;i<4600;i++){
      c.fillStyle=rand()<.56?'#fdf6d7':'#926578';c.globalAlpha=.08+.53*rand();
      c.beginPath(); c.ellipse(rand()*n,rand()*n,.4+rand()**3*6,.4+rand()*1.2,-.7+.9*rand(),0,tau);c.fill();
    }
  });
  detail.wrapS=detail.wrapT=T.RepeatWrapping;
  const ground = new T.MeshBasicMaterial({map,toneMapped:false});
  const hooves={value:actors.map(a=>a.position)};
  ground.userData.hooves=hooves;
  ground.onBeforeCompile = shader=>{
    shader.uniforms.stipple={value:detail};
    shader.uniforms.hooves=hooves;
    shader.fragmentShader='uniform sampler2D stipple; uniform vec3 hooves[5];\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 ground = (vUv-.5)*vec2(${size.toFixed(1)},-${size.toFixed(1)});
      float shade = 0.;
      for(int i=0;i<5;i++){
        float scale = i==1 ? .56 : 1.;
        vec2 p = (ground - hooves[i].xz) / scale;
        vec2 q = vec2(dot(p,vec2(.81,.58)),dot(p,vec2(-.58,.81)));
        vec2 projected = vec2(q.x/1.24,(q.y-1.99)/3.25);
        shade = max(shade, max(.56*(1.-smoothstep(.3,1.25,dot(projected,projected))),
                                .74*(1.-smoothstep(0.,4.,dot(p,p)))));
      }
      diffuseColor.rgb *= mix(vec3(1.),vec3(.11,.16,.44),shade);
      vec3 marks = texture2D(stipple,vUv * 53.).rgb;
      diffuseColor.rgb *= vec3(1.0, 1.01, 1.08) * (marks*marks*1.64);
    `);
  };
  return ground;
}

// Small brush illustrations for one batched cutout material. A blade uses
// two bowed strokes and a flower has several overlapping sunlit petals.
function plantAtlas(rand) {
  return brushMap(1024,(c,n)=>{
    const dot=(x,y,w,h,a,colour)=>{
      c.fillStyle=colour;c.beginPath();c.ellipse(x,y,w,h,a,0,tau);c.fill();
    };
    const gradient=(a,b,y)=>{const g=c.createLinearGradient(0,247,0,y);g.addColorStop(0,a);g.addColorStop(1,b);return g;};
    const blade=(x,y,lean,width,colour)=>{
      c.fillStyle=colour;c.beginPath();c.moveTo(x-width,253);
      c.quadraticCurveTo(x, .45*y+136,x+lean,y);
      c.quadraticCurveTo(x+width,.48*y+130,x+width,253);c.fill();
    };
    for(let k=0;k<8;k++){
      c.save();c.translate(k%4*256,Math.floor(k/4)*256);
      c.beginPath();c.rect(2,2,252,252);c.clip();
      const tip=['#faad59','#ffd56c','#b88260','#e28549','#d7a463','#ecb057','#978496','#ffdb7d'][k];
      for(let i=0;i<35;i++){
        const x=45+rand()*166, y=34+rand()*181, lean=(x-125)*.62+(rand()-.44)*76;
        blade(x,y,lean,3+rand()*9,gradient('#222d45',rand()<.53?tip:'#746353',y));
        if(i<6 && k<4){
          const end=x+lean;
          dot(end,y,3+rand()*3,16,lean*.005,tip);
          dot(end+1,y-10,2,9,lean*.005,'#ffdd91');
        }
      }
      if(k>=4){
        for(let i=0;i<(k===7?1:4);i++){
          const x=k===7?127:36+rand()*174, y=34+rand()*94, r=k===7?43:16+rand()*11;
          blade(x, y, 2, 3, '#726d52');
          const violet=k===6, gold=k===5;
          dot(x,y+8,r*.8,r*.54,0,violet?'#73458f':gold?'#da5b17':'#b52d22');
          for(let j=-1;j<=1;j++){
            const px=x+j*r*.55,py=y+rand()*6;
            dot(px,py,r*.54,r*.67,j*.69,violet?'#b478dd':gold?'#ffb024':j===0?'#ff9325':'#f95916');
            dot(px+j*2,py-r*.51,r*.42,r*.14,j*.5,violet?'#ecbcfb':'#ffd76b');
          }
          dot(x+1,y+3,r*.29,r*.16,0,'#ffde53');
        }
      }
      c.restore();
    }
    for(let k=0;k<2;k++){
      c.save();c.translate(256+k*512,512);
      c.fillStyle='#372c45'; c.fillRect(-6,48,12,460);
      for(let i=0;i<68;i++){
        const frac=1-i/68,y=50+372*frac,side=i%2?1:-1;
        const w=side*(9+Math.pow(frac,.76)*177)*(.54+rand()*.58);
        const col=k?['#46344b','#534054','#293147','#37344b']:['#26283d','#33314c','#353453','#21263a'];
        c.fillStyle=col[i%4];
        c.beginPath();c.moveTo(0,y-33);
        for(let j=1;j<=12;j++)c.lineTo(w*j/12,y-30+62*j/12-24*rand());
        for(let j=12;j>0;j--)c.lineTo(w*j/12,y+29*j/12+21*rand());
        c.lineTo(0,y+12);c.fill();
        if(side>0 && i%5===0)dot(w*.73,y-8,Math.abs(w)*.28,2,.55,'#955859');
      }
      c.restore();
    }
  });
}

export function makeValleyMeadow({parent,route,hAt,size,random,clock,actors}) {
  const start=route[0],end=route[route.length-1];
  const trail=new T.CatmullRomCurve3([[start[0]-15,start[1]+13],...route,[end[0]-12,end[1]-17]].map(([x,z])=>new T.Vector3(x,0,z)));
  const material=prairieFloor(size,trail,random,actors);
  const atlas=plantAtlas(random);
  const positions=[], colours=[], uv=[], bends=[], indices=[];
  const paint=new T.Color();
  function plant(x,z,w,h,k,light){
    const b=positions.length/3, y=hAt(x,z);
    if(y<1 || Math.abs(x)>188 || Math.abs(z)>188)return;
    const tree=k>=8, cell=tree ? .5 : .25;
    const u=tree?(k-8)*.5:(k%4)*.25,v=tree?0:.75-Math.floor(k/4)*.25;
    paint.setRGB(light,light,light+(1-light)*.44);
    for(let i=0;i<4;i++){
      const top=i>=2;
      positions.push(x,y-(tree ? .64 : Math.min(.19,h*.19))+(top?h:0),z);
      colours.push(paint.r,paint.g,paint.b);
      bends.push((i%2-.5)*w,tree?0:top?h:0);
      uv.push(u+.002+(i%2)*(cell-.004),v+.002+(top?cell-.004:0));
    }
    indices.push(b,b+1,b+2,b+1,b+3,b+2);
  }
  const pick=(x,z)=>Math.sin(.13*x+.32*z)+Math.cos(.78*x-.35*z);
  const tangent=new T.Vector3(),point=new T.Vector3();
  // Loose ranks of flowers and sunlit ears alternate with sheltered hollows.
  for(let i=0;i<8100;i++){
    const t=random(), side=random()<.5?-1:1;
    trail.getPointAt(t,point);trail.getTangentAt(t,tangent);
    const d=side*(1.89+random()**1.35*(i<4800?5.1:20.3));
    const x=point.x-tangent.z*d, z=point.z+tangent.x*d;
    const patch=pick(x,z), glow=.54+random()*.72+patch*.12;
    let k=(patch>.22?0:2)+(random()<.5?0:1);
    const flower= Math.abs(d)<7 && random()<(patch>.3?.32:.06);
    if(flower)k=random()<.55?4:random()<.37?7:random()<.42?6:5;
    const h=(.26+random()*.56)*(flower?1.14:1)*(Math.abs(d)<2.6?.6:1);
    plant(x,z,h*(.96+random()*.74),h,k,glow);
  }
  const verge=trail.getSpacedPoints(150);
  const nearTrail=(x,z)=>verge.some(p=>Math.abs(p.x-x)<3.7 && Math.abs(p.z-z)<3.7);
  for(let i=0;i<5400;i++){
    const x=120-random()*175,z=115-random()*215;
    if (nearTrail(x,z)) continue;
    const h=.45+random()*.94;
    plant(x,z,h*2.14,h,pick(x,z)>0?0:2,.52+random()*.62);
  }
  // Forest silhouettes stay beyond the rideable edge.
  for(let j=0;j<65;j++){
    const angle=tau*(j+random())/65, r=124+random()*47;
    for(let i=0;i<16;i++){
      const x=Math.cos(angle)*r+(random()-.5)*24,z=Math.sin(angle)*r+(random()-.5)*24;
      if(Math.max(Math.abs(x),Math.abs(z))<119) continue;
      const h=3.7+random()**1.6*8.3;
      plant(x,z,h*(.45+random()*.42),h,8+(j%2),.51+random()*.84);
    }
  }
  const geo=new T.BufferGeometry();
  for(const [key,arr,n] of [['position',positions,3],['color',colours,3],['uv',uv,2],['lean',bends,2]])
    geo.setAttribute(key,new T.Float32BufferAttribute(arr,n));
  geo.setIndex(indices);
  const leaves=new T.MeshBasicMaterial({map:atlas,alphaTest:.43,vertexColors:true,toneMapped:false});
  leaves.onBeforeCompile=shader=>{
    shader.uniforms.time=clock;
    // Fade irregular tips at the root and clamp mip bleed at cell borders.
    shader.fragmentShader='varying float rise;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>', `
      diffuseColor.a *= smoothstep(0.,.22,rise);
      #include <alphatest_fragment>
    `);
    shader.vertexShader='attribute vec2 lean; uniform float time; varying float rise;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      rise=lean.y>0. ? 1. : (uv.y<.5 ? 1. : 0.);
      vec2 right = normalize(vec2(viewMatrix[0].x,viewMatrix[2].x));
      float wind=sin(position.x*.85+position.z*.43+time*1.75)+.47*sin(time*2.8+position.z*.68);
      transformed.xz += right*lean.x + vec2(.115,.034)*wind*lean.y;
    `);
  };
  const field=new T.Mesh(geo,leaves);
  field.name='Evening meadow';parent.add(field);
  material.userData.setCast=(cast,night)=>{
    material.userData.hooves.value=cast.map(a=>a.position);
    material.color.setRGB(...(night?[.53,.65,.95]:[1,1,1]));
    leaves.color.setRGB(...(night?[.55,.65,.92]:[1,1,1]));
  };
  return material;
}
