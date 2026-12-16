// Original models for «Колокольчик у брода». The environment and Ray's
// moving parts each use a single indexed mesh. No external textures or fonts.
import { BELL_LAYOUT as L } from './bell-state.js';

const { sin, cos, hypot, PI } = Math;
const tau = PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const oak = 0x6a3940, cedar = 0xab6340, bark = 0x492b32;
const gold = 0xffba46, brass = 0xc66c27, cream = 0xffefba, silk = 0xfbf0d7;
const red = 0xe94731, indigo = 0x28536a;

// Vertex colours include a little sky fill and a warm rim. This keeps the
// face and insignia legible against backlight at sunset on either approach.
function workshop(T, paint) {
  const p = [], rgb = [], indices = [];
  const v = new T.Vector3(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  const tint = new T.Color(), matrix = new T.Matrix4();
  function add(g, color, at = [0, 0, 0], rot) {
    if (rot) g.applyMatrix4(matrix.makeRotationFromQuaternion(rot.isQuaternion ? rot : q.setFromEuler(new T.Euler(...rot))));
    if (!g.attributes.normal) g.computeVertexNormals();
    const { position, normal } = g.attributes;
    const base = p.length / 3;
    tint.setHex(color).convertSRGBToLinear();
    for (let i = 0; i < position.count; i++) {
      p.push(position.getX(i) + at[0], position.getY(i) + at[1], position.getZ(i) + at[2]);
      v.fromBufferAttribute(normal, i);
      const diffuse = Math.max(0, -.54 * v.x + .69 * v.y + .49 * v.z);
      const rim = Math.max(0, v.x * .45 + v.y * .54 - v.z * .72) ** 3;
      const l = .52 + .55 * diffuse + .23 * v.y;
      rgb.push(tint.r * (l + rim * .6), tint.g * (l + rim * .24), tint.b * (.2 + .81 * l));
    }
    for (const index of g.index.array) indices.push(index + base);
    g.dispose();
  }
  function box(c, pos, size, rot) { add(new T.BoxGeometry(...size), c, pos, rot); }
  function oval(c, pos, size, rot, n = 10) {
    add(new T.SphereGeometry(1, n, Math.max(4, Math.round(n * .64))).scale(...size), c, pos, rot);
  }
  function pole(c, a, b, r, end = r, n = 8) {
    const to = new T.Vector3(...b), from = new T.Vector3(...a);
    const axis = to.clone().sub(from);
    add(new T.CylinderGeometry(end, r, axis.length(), n), c,
      from.lerp(to, .5).toArray(), q.setFromUnitVectors(up, axis.normalize()));
  }
  function panel(c, vertices, faces = [0, 1, 2]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices.flat(), 3));
    g.setIndex(faces);
    add(g, c);
  }
  // Elliptical sections, from hem to collar. Warp a whole row for the
  // curled felt brim, or just its front for the point of Ray's kerchief.
  function rings(c, rows, deform, n = 18) {
    const vertices = [], faces = [];
    rows.forEach(([y, w, d], row) => {
      for (let i = 0; i < n; i++) {
        const x = sin(i * tau / n) * w, z = cos(i * tau / n) * d;
        vertices.push([x, y + (deform ? deform(x, z, row) : 0), z]);
        if (row) {
          const a = (row - 1) * n + i, b = (row - 1) * n + (i + 1) % n;
          faces.push(a, b, a + n, b, b + n, a + n);
        }
      }
    });
    panel(c, vertices, faces);
  }
  function badge(x, y, z, r) {
    const tip = i => {
      const a = i * tau / 10, w = i % 2 ? .48 : 1;
      return [x + r * w * sin(a), y + r * w * cos(a), z];
    };
    for (let i = 0; i < 10; i++) {
      panel(i % 2 ? cream : gold, [[x, y, z + r * .5], tip(i + 1), tip(i)]);
      if (i % 2 === 0) oval(gold, tip(i), [r * .095, r * .095, r * .095], null, 6);
    }
  }
  function mesh(name) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setIndex(indices);
    const o = new T.Mesh(g, paint);
    o.name = name;
    return o;
  }
  return { box, oval, pole, panel, rings, badge, mesh };
}

function sheriff(T, batch) {
  const ray = new T.Group(), body = batch(), face = batch(), eyes = batch(), arm = batch(), sleeve = batch();
  const skin = 0xf5b280, rose = 0xe88663, hair = 0x603429, leather = 0x753932;
  ray.name = 'SheriffRay';
  ray.scale.setScalar(1.25);
  body.rings(indigo, [[.95,.27,.19],[1,.314,.198],[1.26,.322,.21],[1.49,.35,.19],
    [1.57,.29,.15],[1.6,.14,.126]]);
  body.oval(0x364568,[0,.958,0],[.293,.164,.168]);
  body.rings(leather, [[.945,.304,.204],[1.055,.32,.212]]);
  body.box(gold,[0,1,.21],[.16,.108,.028]);
  body.box(0x85402a,[0,1,.227],[.112,.061,.015]);
  body.pole(skin,[0,1.52,0],[0,1.78,0],.13,.116);
  body.panel(silk,[[-.13,1.53,.188],[0,1.23,.221],[.13,1.53,.188]]);
  for (const side of [-1,1]) {
    const hip = [.137*side,.945,0], knee = [.155*side,.58,.04], foot = [.196*side,.11,0];
    body.pole(0x384768, hip,knee,.149,.115,12);
    body.pole(0x344061,knee,foot,.118,.082,10);
    body.oval(0x384768,knee,[.115,.10,.113]);
    body.pole(leather,foot,[side*.167,.43,.024],.11,.126,10);
    body.pole(cedar,[side*.168,.36,.019],[side*.167,.43,.024],.129,.139);
    body.oval(leather,[side*.201,.107,.077],[.12,.103,.211],[0,side*.15,0]);
    body.oval(bark,[side*.201,.047,.077],[.123,.047,.219],[0,side*.15,0]);
    body.oval(silk,[side*.325,1.454,0],[.119,.123,.137]);
    body.panel(0x44758a,[[side*.264,1.523,.128],[side*.126,1.57,.188],[side*.065,1.267,.217]]);
    body.pole(gold,[side*.22,1.145,.155],[side*.092,1.125,.204],.009);
    body.oval(cedar,[side*.266,1.008,.127],[.045,.066,.031]);
    face.oval(skin,[side*.269,-.01,.005],[.064,.085,.05]);
    face.oval(rose,[side*.29,-.012,.044],[.032,.053,.014]);
    face.oval(hair,[side*.235,.073,-.031],[.055,.145,.12]);
    face.oval(0x99665a,[side*.245,.037,.018],[.039,.09,.088]);
    face.oval(0xfa9976,[side*.166,-.06,.183],[.078,.05,.04],[0,side*.51,0]);
    const tilt = [0,side*.29,0];
    eyes.oval(0xfff3dc,[side*.104,0,.232],[.069,.065,.044],tilt);
    eyes.oval(0x53291f,[side*.099,.002,.258],[.046,.057,.033],tilt);
    eyes.oval(0x281f2d,[side*.098,.011,.277],[.036,.043,.019],tilt);
    eyes.oval(0xfff9e5,[side*.097-.012,.029,.294],[.012,.012,.008],null,7);
    face.oval(hair,[side*.116,.104,.226],[.085,.021,.024],[0,side*.34,-side*.14]);
    // Sweeping moustache, lifting at the cheeks to reveal the smile.
    face.oval(hair,[side*.081,-.108,.258],[.108,.043,.043],[0,side*.28,side*.045]);
    face.oval(hair,[side*.156,-.101,.219],[.064,.027,.031],[0,side*.5,side*.28]);
    face.oval(0x995136,[side*.083,-.092,.283],[.069,.009,.013],[0,side*.31,-side*.16]);
  }
  body.pole(silk,[-.33,1.46,0],[-.47,1.18,-.04],.112,.087);
  body.pole(skin,[-.47,1.18,-.04],[-.348,1.036,.15],.085,.064);
  body.pole(cream,[-.475,1.221,-.045],[-.466,1.148,-.024],.115,.11);
  body.oval(skin,[-.314,1.054,.15],[.076,.107,.092],[.43,0,-.36]);
  body.oval(skin,[-.267,1.108,.182],[.047,.049,.051]);
  sleeve.pole(silk,[0,0,0],[.263,-.24,.058],.114,.081);
  sleeve.pole(cream,[.201,-.184,.04],[.251,-.23,.054],.112,.112);
  arm.oval(skin,[0,0,0],[.086,.09,.085]);
  arm.pole(skin,[0,0,0],[-.042,-.31,.069],.085,.059);
  arm.oval(skin,[-.052,-.362,.085],[.074,.087,.047]);
  arm.oval(skin,[-.123,-.371,.085],[.033,.074,.034],[0,0,-.47]);
  for (let i=0;i<4;i++) arm.oval(skin,[-.104+i*.034,-.442,.085],[.02,.068-.006*i,.022],
    [0,0,(i-1.5)*.116],7);
  body.rings(red, [[1.537,.231,.211],[1.582,.215,.2],[1.655,.158,.162]],
    (_,z,row) => -.143 * Math.max(0,z/.211) ** 4 * (1 - .5 * row));
  body.oval(0xc42d22,[-.179,1.55,.092],[.075,.055,.078]);
  body.panel(red,[[-.176,1.56,.102],[-.235,1.539,.09],[-.46,1.363,-.078]]);
  body.badge(.195,1.367,.205,.104);
  for (let i=0; i<3; i++) body.oval(gold,[0,1.108+i*.071,.21],[.016,.016,.012],null,6);
  face.oval(hair,[0,.05,-.071],[.273,.258,.234],null,16);
  face.oval(skin,[0,0,0],[.272,.29,.25],null,20);
  face.oval(skin,[0,-.138,.054],[.22,.17,.194],null,14);
  face.oval(rose,[0,-.049,.266],[.061,.052,.062]);
  face.oval(0x7e3229,[0,-.148,.241],[.088,.049,.019]);
  face.oval(0xffedce,[0,-.145,.25],[.065,.022,.016]);
  const curl = (x,z) => .39*x*x + .065*z;
  face.rings(0xbe703a, [[.11,.14,.17],[.128,.567,.427],[.153,.582,.445],
    [.18,.534,.401],[.185,.07,.06]], curl, 32);
  face.rings(gold, [[.141,.584,.448],[.15,.585,.45]], curl, 32);
  face.rings(0xe7a452, [[.163,.317,.299],[.332,.299,.257],[.423,.289,.24],[.455,.255,.21],
    [.437,.18,.167],[.41,.001,.001]], (x,z,row) => row<2 ? 0 : -.06*cos(11*x)+.04*z, 24);
  face.rings(leather, [[.187,.352,.32],[.266,.336,.295]]);
  face.badge(0,.245,.317,.063);
  const torso = body.mesh('RayVest'), head = face.mesh('RayHat'), gaze = eyes.mesh('RayEyes');
  const shoulder = sleeve.mesh('RaySleeve'), wave = arm.mesh('RayWave');
  head.position.set(0,1.904,.018);
  gaze.position.y = .023;
  head.add(gaze);
  shoulder.position.set(.336,1.451,0);
  wave.position.set(.263,-.24,.058);
  shoulder.add(wave);
  ray.add(torso,head,shoulder);
  function update(dt, s, facing) {
    const t = s.elapsed, angle = facing - ray.rotation.y;
    const near = s.stage === 'greet' || s.stage === 'reunion';
    const waveTime = near ? clamp(1 - (s.stageTime - 2.45) / .7) : 0;
    ray.rotation.y += Math.atan2(sin(angle),cos(angle)) * (dt ? clamp(dt*3.4) : 1);
    head.rotation.set(-.1+.042*sin(2*t)+waveTime*.056*sin(5*t), .089*sin(t*1.37),
      .042*sin(1.6*t)+waveTime*.11);
    gaze.scale.y = 1 - .95 * clamp(1 - 11 * Math.abs(t % 4.1 - 3.65));
    torso.scale.y = 1 + .004 * sin(t*2.37);
    shoulder.rotation.z = -.34 + .038*sin(t*2.4) + waveTime*1.28;
    shoulder.rotation.x = -.2;
    wave.rotation.set(-.22 + waveTime*.28, .2*waveTime, .36+waveTime*(1.79+.24*sin(6*t)));
  }
  return { ray, update };
}

function outpost(T, batch, hAt) {
  const [x,z] = L.post, y = hAt(x,z);
  const frame = batch(), glass = batch();
  const post = new T.Group();
  post.position.set(x,y,z);
  post.rotation.y = 2.66;
  frame.pole(oak,[0,-.4,0],[0,5.3,0],.231,.175);
  frame.pole(cedar,[-2.09,4.8,0],[.52,4.8,0],.142,.178);
  frame.pole(cedar,[0,3.48,0],[-1.13,4.78,0],.093);
  for (let i=0;i<5;i++) {
    const y = 4.55+i*.099;
    frame.pole(i%2 ? brass : gold,[0,y,0],[0,y+.087,0],.227);
  }
  frame.box(bark,[0,2.45,.18],[1.53,1.19,.21]);
  for (let i=0;i<4;i++) frame.box(i%2 ? cedar : 0xbe7549,[0,2.034+i*.277,.294],[1.45,.265,.06]);
  frame.badge(0,2.48,.358,.547);
  // A split-rail hitching post connects the hanging lantern to its paddock.
  for (let i=0; i<2; i++) {
    const x2 = 2.65 * (i+1);
    const floor = hAt(x + cos(post.rotation.y)*x2, z - sin(post.rotation.y)*x2) - y;
    const floor1 = hAt(x + cos(post.rotation.y)*(x2-2.65), z - sin(post.rotation.y)*(x2-2.65)) - y;
    frame.pole(oak,[x2,floor-.35,0],[x2,floor+1.48,0],.157,.132);
    frame.pole(cedar,[x2,floor+1.35,0],[x2,floor+1.51,0],.156);
    for (const level of [.47,1.03]) frame.pole(cedar,[x2-2.65,floor1+level,.038],[x2,floor+level,.038],.108,.092);
  }
  const cx = -1.79, cy = 3.72;
  const pin = (c,a,b,r,end) => frame.pole(c,[cx,cy+a,0],[cx,cy+b,0],r,end);
  pin(bark,.55,1,.047);
  pin(brass,.374,.68,.476,.107);
  pin(bark,-.52,-.36,.315,.454);
  pin(gold,-.396,-.36,.464,.465);
  pin(0x364659,-.36,.386,.33);
  for (let i = 0; i < 6; i++) {
    const a = i*tau/6, u = cx+.377*cos(a), v=.377*sin(a);
    frame.pole(oak,[u,cy-.39,v],[u,cy+.411,v],.038);
  }
  glass.pole(cream,[cx,cy-.366,0],[cx,cy+.383,0],.376,.37,12);
  const light = glass.mesh('RayLanternLight');
  post.add(frame.mesh('RayOutpost'),light);
  const lamp = new T.Vector3(cx,cy,0).applyQuaternion(post.quaternion).add(post.position);
  return {post,light,lamp};
}

function windmill(T, batch, hAt) {
  const [x,z] = L.mill;
  const mill = new T.Group(), shell = batch(), rotor = batch();
  mill.position.set(x,hAt(x,z),z);
  mill.rotation.y = 2.86;
  const course = (c,a,b,r,rt=r) => shell.pole(c,[0,a,0],[0,b,0],r,rt,16);
  course(0x7d5350,-2,.51,2.38,2.24);
  course(0xffd59b,.45,6.48,2.22,1.48);
  course(0xb13326,6.39,8.62,2.04,.14);
  course(bark,6.26,6.45,1.87,2.09);
  course(0xfb7942,6.41,6.54,2.07,1.95);
  course(0x7f3727,7.02,7.09,1.537,1.469);
  course(0x7f3727,7.74,7.81,.924,.856);
  course(cedar,3.51,3.79,1.99,1.92);
  course(oak,8.46,9.95,.077);
  shell.panel(red,[[0,9.94,0],[-2.23,9.73,.14],[0,9.11,0]]);
  // Painted brickwork at the foot of the tower, below the cream stucco.
  for(let i=0;i<16;i++) {
    const a = (i+.5)*tau/16;
    for(let j=0;j<3;j++) {
      const y = .317 - j*.455, r = 2.226 + .027*j;
      shell.box((i+j)%3 ? 0x946057 : 0xac7357,[r*sin(a),y,r*cos(a)],[.84,.401,.12],[0,a,0]);
    }
  }
  shell.box(bark,[0,1.39,2.182],[1.25,2.34,.136]);
  for(let i=0;i<6;i++) shell.box(i%2 ? cedar : oak,[(i-2.5)*.18,1.39,2.26],[.177,2.2,.06]);
  for (const y of [.71,1.96]) shell.box(bark,[0,y,2.31],[1.16,.12,.055]);
  shell.box(cedar,[0,2.61,2.14],[1.74,.16,.67],[.14,0,0]);
  shell.oval(gold,[.38,1.32,2.326],[.066,.066,.071]);
  for(const side of [-1,1]) {
    shell.box(bark,[1.83*side,4.475,0],[.144,1.133,.989]);
    shell.box(gold,[1.916*side,4.475,0],[.067,.948,.784]);
    shell.box(oak,[1.96*side,4.476,0],[.073,.964,.09]);
    shell.box(oak,[1.96*side,4.476,0],[.073,.085,.807]);
  }
  shell.pole(oak,[0,5.88,1.13],[0,5.88,2.81],.33,.245);
  for (let i=0;i<4;i++) {
    const a = i * PI/2, at = (r,w,d=0) => [r*cos(a)-w*sin(a),r*sin(a)+w*cos(a),d];
    rotor.pole(oak,at(.16,0),at(5.14,0),.117,.07);
    rotor.pole(cedar,at(1.54,.585,.137),at(5,1.16,.137),.055);
    for (let j=0;j<5;j++) {
      const r = 1.54 + j*.687, w = .585 + j*.115;
      rotor.panel(j===4 ? red : silk,[at(r,0),at(r+.665,0),at(r+.665,w+.112,.137),at(r,w,.137)],[0,1,2,0,2,3]);
      rotor.pole(cedar,at(r,0,.02),at(r,w+.07,.14),.034);
    }
    rotor.pole(cedar,at(5,0),at(5,1.23,.17),.053);
  }
  rotor.pole(0x924c31,[0,0,-.12],[0,0,.285],.497,.401,12);
  rotor.pole(gold,[0,0,.282],[0,0,.38],.32,.257,10);
  const sails = rotor.mesh('MillSails');
  sails.position.set(0,5.88,2.78);
  mill.add(shell.mesh('CreekMill'),sails);
  return { mill, sails };
}

function cattails(batch, hAt) {
  const [x,z] = L.reeds;
  return [[-2.28,1.62],[1.99,1.36],[-3.12,-1.38],[.98,2.69]].map(([dx,dz], j) => {
    const b=batch(), ox=x+dx, oz=z+dz, oy=hAt(ox,oz);
    for(let i=0;i<19;i++) {
      const angle = i*2.4+j*7, u=.87*cos(angle), v=.93*sin(3.7*angle);
      const y=hAt(ox+u,oz+v)-oy-.183, size=1.32+.63*sin(8*angle)+.55;
      const bottom=[u,y,v], sx=.29*cos(angle), sz=.32*sin(angle);
      if(i%3 === 0) {
        const tip=[u+sx,y+size,v+sz];
        b.pole(0x97a452,bottom,tip,.037,.025,5);
        b.pole(0xba6133,tip,[tip[0]+sx*.25,tip[1]+.51,tip[2]+sz*.25],.105,.079,7);
      }
      for(const sign of [-1,1]) {
        const mx=u+sign*sx, mz=v+sign*sz, tip=[u+sign*sx*3,y+size*.84,v+sign*sz*3];
        b.panel(sign>0 ? 0xbba65c : 0x627c58,
          [bottom,[mx-sz*.41,y+size*.58,mz+sx*.41],tip,[mx+sz*.41,y+size*.58,mz-sx*.41]],[0,1,2,0,2,3]);
      }
    }
    const tuft=b.mesh('BellReeds'+j);
    tuft.position.set(ox,oy,oz);
    return tuft;
  });
}

function bronzeBell(b) {
  b.rings(gold,[[-.46,.44,.44],[-.38,.43,.43],[-.23,.307,.307],[.064,.267,.267],
    [.156,.199,.199],[.223,.06,.06],[.226,.001,.001]]);
  b.rings(cream,[[-.441,.451,.451],[-.392,.446,.446]]);
  b.rings(brass,[[-.227,.321,.321],[-.19,.309,.309]]);
  b.pole(oak,[0,-.454,0],[0,-.45,0],.426,.43,12);
  b.oval(gold,[0,-.514,0],[.122,.122,.122]);
  b.oval(cream,[0,.247,0],[.105,.109,.067]);
}

// The collar follows the actual animated neck. The model loader can swap
// the procedural foal out while the player is already following the sound.
function collar(batch) {
  const band = batch(), clasp = batch();
  band.rings(red,[[-.072,.374,.468],[.078,.353,.451]]);
  band.rings(cream,[[.05,.362,.465],[.075,.357,.459]]);
  bronzeBell(clasp);
  const strap=band.mesh('FoalCollar'), bell=clasp.mesh('FoalBell');
  bell.scale.setScalar(.415);
  strap.add(bell);
  function update(foal,t) {
    if (!foal) return;
    const bone = foal.userData.riggedVisual?.getObjectByName('Neck2');
    const anchor = bone || foal.userData.neck || foal;
    if (strap.parent !== anchor) {
      anchor.add(strap);
      strap.position.set(0,bone ? .195 : anchor === foal ? 2.601 : .603,
        bone ? .125 : anchor === foal ? 1.631 : .23);
      strap.scale.setScalar(bone ? 1 : 1.43);
      bell.position.set(0,-.089,bone ? -.521 : .521);
    }
    bell.rotation.set((bone ? .76 : -.4) + .14*sin(t*5),0,.25*sin(t*8),'XZY');
    strap.visible=true;
  }
  return {update,strap};
}

// One radial texture for all the drifting lights and the lantern's halo.
function lights(T) {
  const size=48, pixels = new Uint8Array(size*size*4);
  for (let i=0;i<size*size;i++) {
    const d = hypot(i%size-23.5,Math.floor(i/size)-23.5)/24;
    pixels.set([255,255,255,255*clamp((clamp(1-d)**3 + clamp(1-6*d)))],i*4);
  }
  const map = new T.DataTexture(pixels,size,size,T.RGBAFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const halo = new T.Sprite(new T.SpriteMaterial({map,transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,toneMapped:false,color:0xff8b30}));
  halo.name='LanternHalo';
  const g = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(256*3),3);
  const colors = new T.BufferAttribute(new Float32Array(256*3),3);
  g.setAttribute('position',positions);g.setAttribute('color',colors);
  const dust = new T.Points(g,new T.PointsMaterial({map,size:.97,transparent:true,vertexColors:true,
    depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  dust.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>',
      'gl_PointSize = min(gl_PointSize, 34.0) * smoothstep(1.0, 5.0, -mvPosition.z);\n#include <fog_vertex>');
  };
  dust.name='BellLights';
  dust.frustumCulled=false;
  let n=0;
  function dot(x,y,z,e,water=false) {
    positions.setXYZ(n,x,y,z);
    if(water) colors.setXYZ(n,.19*e,.92*e,e);
    else colors.setXYZ(n,e,.54*e,.087*e);
    n++;
  }
  function finish() {
    g.setDrawRange(0,n);
    positions.needsUpdate = colors.needsUpdate = true;
    n=0;
  }
  return {halo,dust,map,dot,finish};
}

// A single draw call for soft grounding under the post and the cast.
// Each quad follows the local slope, including the approach to the ford.
function grounding(T, map, hAt) {
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(7*4*3),3);
  const faces = [], uv = [];
  for (let i=0;i<7;i++) {
    const j=i*4;
    faces.push(j,j+1,j+2,j+2,j+3,j);
    uv.push(0,0,0,1,1,1,1,0);
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  const shade=new T.Mesh(geometry,new T.MeshBasicMaterial({map,transparent:true,opacity:.82,
    color:0x130f24,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  shade.name='CreekShadows';
  shade.frustumCulled=false;
  shade.renderOrder=2;
  function update(ray,post,mill,actors) {
    let n=0;
    function cast(o,w,d) {
      if (!o.visible) return;
      const {x,z}=o.position;
      const heading=o.userData.travelHeading??o.rotation.y, c=cos(heading), s=sin(heading);
      for(let i=0;i<4;i++) {
        const a=i>=2?w:-w, b=i===1||i===2?d:-d;
        const u=x+c*a+s*b,v=z+c*b-s*a;
        positions.setXYZ(n++,u,hAt(u,v)+.097,v);
      }
    }
    cast(ray,1.58,1.1);
    cast(post,1.26,1.26);
    cast(mill,5.8,5.8);
    actors?.forEach((o,i)=>cast(o,i?2.39:1.42,i?3.68:2.24));
    positions.needsUpdate=true;
    geometry.setDrawRange(0,n/4*6);
  }
  return {shade,update};
}

export function createBellArt(T, parent, hAt) {
  const root = new T.Group();
  root.name='BellCrossing';
  root.visible=false;
  parent.add(root);
  const paint = new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,toneMapped:false});
  const batch=()=>workshop(T,paint);
  const sheriffArt = sheriff(T,batch);
  const { ray }=sheriffArt;
  const [rx,rz]=L.ray;
  ray.position.set(rx,hAt(rx,rz)-.012,rz);
  const { post,light,lamp }=outpost(T,batch,hAt);
  const { mill,sails }=windmill(T,batch,hAt);
  const reeds = cattails(batch,hAt);
  const pendant = collar(batch);
  const {halo,dust,map,dot,finish}=lights(T);
  const shadows=grounding(T,map,hAt);
  halo.position.copy(lamp);
  const glyph=batch();
  bronzeBell(glyph);
  for (const side of [-1,1]) {
    for (const r of [.594,.818]) {
      const at = a => [side*r*cos(a),r*sin(a)-.13,0];
      for(let i=-3;i<3;i++) glyph.pole(cream,at(i*.167),at((i+1)*.167),.038,.038,5);
    }
  }
  const icon=glyph.mesh('BellEcho');
  // When the route reverses, the next cue can lie between the follow
  // camera and the rider. Keep the trail, but never cover the horse with
  // the marker. Eye-space depth also handles a manually rotated camera.
  const eye = new T.Vector3();
  icon.onBeforeRender = (_renderer, _scene, camera) => {
    const depth = -eye.setFromMatrixPosition(icon.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
    icon.geometry.setDrawRange(0,depth < 9 ? 0 : Infinity);
  };
  for(const tuft of reeds)tuft.onBeforeRender=(_renderer,_scene,camera)=>{
    const depth=-eye.setFromMatrixPosition(tuft.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
    tuft.geometry.setDrawRange(0,depth<5.8?0:Infinity);
  };
  root.add(ray,post,halo,mill,...reeds,icon,dust,shadows.shade);
  const obstruction=([x,z],r,h)=>({x,z,r,top:hAt(x,z)+h,active:false});
  const obstacles = [obstruction(L.mill,2.45,9),obstruction(L.post,.36,5.4),obstruction(L.ray,.46,3.05)];
  const cameraObstacles = obstacles.slice(0,2);
  for(let i=1;i<=5;i++) {
    const u=i*1.06;
    obstacles.push(obstruction([post.position.x+u*cos(post.rotation.y),post.position.z-u*sin(post.rotation.y)],.25,1.46));
  }
  const bursts=[];
  function reset(active) {
    root.visible=active;
    obstacles.forEach(o=>{o.active=active;});
    bursts.length=0;
    finish();
  }
  function signal(cue,x,z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    if (bursts.length>=3) bursts.shift();
    bursts.push({x,z,y:hAt(x,z)+(cue==='rustle'?1.47:2.62),age:0});
  }
  function update(dt,s,actors,target) {
    const t=s.elapsed, p=s.player, distance=([x,z])=>hypot(x-p.x,z-p.z);
    const facing = Math.atan2(p.x-rx,p.z-rz);
    ray.visible=distance(L.ray)<51;
    if (ray.visible) sheriffArt.update(dt,s,facing);
    light.visible=halo.visible=!!s.lantern;
    if (s.lantern) {
      halo.scale.setScalar(5.4+.29*sin(5*t)+.16*sin(9*t));
      for(let i=0;i<17;i++) {
        const a=i*2.4+t*.57, f=(i/17+t*.28)%1, r=.66+f*f*2;
        dot(lamp.x+r*cos(a),lamp.y-.6+2.7*f,lamp.z+r*sin(a),sin(PI*f));
      }
    }
    sails.rotation.z=.62-.49*t-.036*sin(t);
    reeds.forEach((o,i)=>{
      o.rotation.z=.086*sin(t*2.51+i*.7)+.029*sin(5*t+i);
      o.rotation.x=.058*sin(t*1.72+i*.4);
    });
    pendant.update(actors?.[0],t);
    shadows.update(ray,post,mill,actors);
    icon.visible=false;
    if (target && s.stage!=='complete' && s.stage!=='reunion') {
      const [x,z]=target, y=hAt(x,z), d=distance(target);
      const ford=s.stage==='escort' && s.route==='ford' && s.step===0 && !s.waiting;
      const ringing=s.stage==='reeds'||s.stage==='guide'||s.waiting;
      if (ringing && d>3) {
        icon.visible=true;
        icon.position.set(x,y+3.62+.18*sin(t*3.5),z);
        icon.rotation.set(0,Math.atan2(p.x-x,p.z-z),.245*sin(t*5),'YXZ');
        icon.scale.setScalar((.64+Math.min(1,d/28))*clamp((d-3)/3));
      }
      // Animated ripples fill in gold while both horses stand in the ford.
      if (ford) {
        for (let i=0;i<72;i++) {
          const a=tau*i/72, r=2.59+.12*sin(t*4+a*2);
          const u=x+cos(a)*r, v=z+sin(a)*r;
          dot(u,Math.max(1.63,hAt(u,v)+.14),v,1.39,i/72>=s.wait);
        }
      } else if (d>4) {
        for(let i=0;i<42;i++) {
          const a=i*2.4+t, f=(i/42+t*.29)%1, r=.63+(1-f)*1.33;
          dot(x+r*cos(a),y+.45+f*2.61,z+r*sin(a),sin(PI*f)*1.22,ringing);
        }
      }
      // Little travelling lights remain legible in fog or with sound off.
      if (d>6) {
        for(let i=0;i<55;i++) {
          const f=(i/55+t*.29)%1, a=2.43*i+t*1.17;
          const u=p.x+(x-p.x)*f+.54*cos(a), v=p.z+(z-p.z)*f+.57*sin(a);
          dot(u,Math.max(1.56,hAt(u,v))+.8+.55*f+.36*sin(a),v,.39+f*.63,ringing);
        }
      }
    }
    for(let j=bursts.length-1;j>=0;j--) {
      const b=bursts[j];
      b.age+=dt;
      const f=b.age/1.41;
      if(f>=1) { bursts.splice(j,1); continue; }
      for(let i=0;i<20;i++) {
        const a=tau*i/20, r=.42+f*2.62;
        dot(b.x+r*cos(a),b.y+2.44*f*(1-f)+.34*sin(a*3),b.z+r*sin(a),1.23*(1-f));
      }
    }
    finish();
  }
  return {reset,signal,update,obstacles,cameraObstacles,
    dispose() {
      reset(false);
      const strap=pendant.strap;
      strap.parent?.remove(strap);
      strap.traverse(o=>o.geometry?.dispose());
      root.traverse(o=>{if(!o.isSprite) o.geometry?.dispose();});
      paint.dispose(); halo.material.dispose(); dust.material.dispose(); shadows.shade.material.dispose(); map.dispose();
      parent.remove(root);
    }
  };
}
