// Optional rides after the reunion. Each path has its own outbound landmarks
// and ends at the lit post. All coordinates are on the original terrain.
const home = [-5, -33];
export const ERRAND_PATHS = Object.freeze({
  shop: [[4, 12], home],
  track: [[-6, -22], [-5, -13], [-10, -5], home],
  ray: [[-20, -32], [-19, -22], [-7, -12], home],
});
const tasks = Object.keys(ERRAND_PATHS);
const completed = routes => Array.isArray(routes) && routes.length > 0 && routes.length <= 2
  && new Set(routes).size === routes.length && Array.from(routes).every(r => r === 'ford' || r === 'bank');
export function freshErrands() {
  return { active: null, step: 0, done: [] };
}
export function validateErrands(raw, completedRoutes) {
  if (!completed(completedRoutes) || !raw || !Array.isArray(raw.done)) return freshErrands();
  // Discard a broken waypoint without losing a finished ride or the story.
  const done = [...new Set(raw.done.filter(id => tasks.includes(id)))];
  const { active, step } = raw;
  if (!tasks.includes(active) || done.includes(active) || !Number.isInteger(step)
      || step < 0 || step >= ERRAND_PATHS[active].length) return { active:null, step:0, done };
  return { active, step, done };
}

const enabled = s => s?.stage === 'complete' && completed(s.completedRoutes);
function target(s) {
  if (!enabled(s) || !tasks.includes(s.errands?.active)) return null;
  const { active, step, done } = s.errands;
  if (done.includes(active) || !Number.isInteger(step)) return null;
  return ERRAND_PATHS[active][step]?.slice() || null;
}
function tracker(s) {
  if (!target(s)) return null;
  const { active, step } = s.errands;
  const returning = step === ERRAND_PATHS[active].length - 1;
  let title, subtitle;
  if (active === 'shop') {
    title = returning ? 'Посылка у тебя!' : 'Посылка для Льва';
    subtitle = returning ? 'Отвези её к фонарю у поста.' : 'Найди свёрток у мельницы. Подойди к нему.';
  } else if (active === 'track') {
    title = returning ? 'Следы ведут к воде' : 'По следам копыт · ' + step + ' из 3';
    subtitle = returning ? 'Вернись к посту и расскажи Мире.' : 'Ищи на земле золотые подковки.';
  } else {
    title = returning ? 'Берег светится!' : 'Огоньки · ' + step + ' из 3';
    subtitle = returning ? 'Возвращайся к шерифу.' : 'Пробеги сквозь кольцо, чтобы зажечь огонёк.';
  }
  return { title, subtitle, mission:3, trust:100 };
}

export function createErrands({ THREE:T, group, hAt }) {
  const root = new T.Group();
  root.name = 'BellErrands';
  root.visible = false;
  group.add(root);
  const gold = new T.MeshBasicMaterial({color:0xffcd51, toneMapped:false});
  const cream = new T.MeshBasicMaterial({color:0xfff3bd, toneMapped:false});
  const glow = new T.MeshBasicMaterial({color:0xffaa35, transparent:true, opacity:.22,
    depthWrite:false, blending:T.AdditiveBlending, toneMapped:false});
  const leather = new T.MeshLambertMaterial({color:0xa84c2b});
  const wood = new T.MeshLambertMaterial({color:0x5b2d26});
  const dark = new T.MeshLambertMaterial({color:0x4f5263});
  const box = new T.BoxGeometry(1,1,1);
  const crystal = new T.OctahedronGeometry(1);
  const arc = new T.TorusGeometry(1, .035, 6, 18, Math.PI*.36);
  const ball = new T.SphereGeometry(1, 12, 8);
  function add(parent, geometry, material, x=0,y=0,z=0, sx=1,sy=sx,sz=sx) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x,y,z);
    m.scale.set(sx,sy,sz);
    parent.add(m);
    return m;
  }
  function node(name) {
    const group = new T.Group();
    group.name = name;
    root.add(group);
    return group;
  }
  // The gate stays at the waypoint rather than following the camera. Its
  // outline breaks into four glints so a lit lantern can be seen inside it.
  const gate = node('ErrandGate');
  const ring = new T.Group();
  gate.add(ring);
  for (let i=0; i<4; i++) {
    const a = i*Math.PI/2;
    add(ring, arc, gold).rotation.z = a;
    add(ring, crystal, cream, Math.cos(a-.215), Math.sin(a-.215), 0, .069);
  }
  const north = add(gate, crystal, gold, 0,3.31,0, .26,.52,.26);
  const parcel = node('ErrandParcel');
  add(parcel, box, leather, 0,0,0, 1.76,1.16,1.28);
  add(parcel, box, wood, 0,.38,0, 1.8,.14,1.32);
  add(parcel, box, gold, 0,0,0, .17,1.21,1.34);
  add(parcel, box, gold, 0,0,0, 1.84,1.20,.17);
  for (const side of [-1,1]) {
    const loop = add(parcel, ball, gold, .23*side,.74,0, .31,.135,.14);
    loop.rotation.z = .42*side;
  }
  add(parcel, box, cream, -.42,.08,.65,.44,.31,.04).rotation.z=.22;
  const lamps = ERRAND_PATHS.ray.slice(0,-1).map(([x,z],i) => {
    const lamp = node('ErrandLantern'+i);
    lamp.position.set(x, hAt(x,z), z);
    add(lamp, box, wood, 0,.58,0, .135,1.65,.135);
    add(lamp, box, wood, 0,1.28,0, .72,.135,.72);
    add(lamp, new T.CylinderGeometry(.09,.55,.36,6), wood, 0,2.16,0);
    const glass = add(lamp, new T.CylinderGeometry(.34,.28,.71,6), dark, 0,1.66,0);
    const halo = add(lamp, ball, glow, 0,1.65,0,.85);
    return {lamp, glass, halo};
  });

  // Paired horseshoe prints follow the slope along each bend in a single
  // instanced draw. Crossing a ring reveals the next stretch of footprints.
  const marks = new T.InstancedMesh(new T.TorusGeometry(.295,.082,5,14,Math.PI*1.55), cream, 24);
  marks.name = 'ErrandHoofprints';
  marks.frustumCulled = false;
  root.add(marks);
  const stamp = new T.Object3D();
  const track = [home, ...ERRAND_PATHS.track];
  const height = (x,z) => Math.max(1.58, hAt(x,z));
  for (let i=0; i<24; i++) {
    const leg = Math.floor(i/8), a=track[leg], b=track[leg+1];
    const dx=b[0]-a[0], dz=b[1]-a[1], f=(i%8+.75)/8;
    const heading=Math.atan2(dx,dz), offset=i%2 ? .41 : -.41;
    const x=a[0]+f*dx+Math.cos(heading)*offset, z=a[1]+f*dz-Math.sin(heading)*offset;
    stamp.position.set(x,height(x,z)+.22,z);
    const normal=new T.Vector3(height(x-.2,z)-height(x+.2,z),.4,height(x,z-.2)-height(x,z+.2)).normalize();
    stamp.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),normal);
    stamp.rotateY(heading - Math.PI*.275);
    stamp.rotateX(-Math.PI/2);
    stamp.updateMatrix();
    marks.setMatrixAt(i,stamp.matrix);
  }

  let time = 0;
  function stop() { root.visible=false; }
  function render(s) {
    const goal = target(s);
    if (!goal) { stop(); return; }
    root.visible = true;
    const {active,step} = s.errands, p=s.player;
    const [x,z]=goal, ground=height(x,z);
    gate.position.set(x,ground+2.23,z);
    gate.rotation.y=Math.atan2(p.x-x,p.z-z);
    ring.rotation.z=time*.48;
    ring.scale.setScalar(2.05+.085*Math.sin(time*3));
    north.position.y=3.17+.16*Math.sin(time*3);
    north.rotation.y=time*1.8;
    // A gate behind the player should never cover the chase camera.
    const distance=Math.hypot(x-p.x,z-p.z);
    const forward=Math.sin(p.heading||0)*(x-p.x)+Math.cos(p.heading||0)*(z-p.z);
    gate.visible=distance>=12 || forward>-1;

    parcel.visible=active==='shop';
    if (parcel.visible && step===0) {
      parcel.position.set(x,ground+1.52+.19*Math.sin(time*2.7),z);
      parcel.rotation.y=time*.72;
      parcel.scale.setScalar(1);
    } else if (parcel.visible) {
      const yaw=p.heading||0;
      parcel.position.set(p.x+.88*Math.cos(yaw),hAt(p.x,p.z)+2.12,p.z-.88*Math.sin(yaw));
      parcel.rotation.y=yaw;
      parcel.scale.setScalar(.52);
    }
    lamps.forEach(({lamp,glass,halo},i) => {
      lamp.visible=active==='ray';
      glass.material=step>i ? cream : dark;
      halo.visible=step>i;
      halo.scale.setScalar(1+.15*Math.sin(time*3.8+i));
    });
    marks.visible=active==='track' && step<3;
    marks.count=marks.visible ? (step+1)*8 : 0;
  }
  function start(s,id) {
    if (!enabled(s) || !tasks.includes(id) || s.errands?.active != null) return false;
    const next = validateErrands(s.errands,s.completedRoutes);
    if (next.done.includes(id)) return false;
    next.active=id;
    s.errands=next;
    time=0;
    render(s);
    return true;
  }
  function update(s,dt) {
    const goal=target(s);
    if (!goal) { stop(); return null; }
    let result=null;
    if (Number.isFinite(dt) && dt>0) {
      time+=Math.min(dt,.1);
      const {active,step,done}=s.errands;
      const last=step===ERRAND_PATHS[active].length-1;
      const d=Math.hypot(s.player.x-goal[0],s.player.z-goal[1]);
      if (d <= (last ? 5.8 : 4.35)) {
        if (last) {
          s.errands={active:null, step:0, done:[...done,active]};
          result='finish';
        } else {
          s.errands.step++;
          result='step';
        }
      }
    }
    render(s);
    return result;
  }
  function dispose() {
    stop();
    const assets=new Set([cream,gold,glow,leather,wood,dark]);
    root.traverse(o=>{ if (o.geometry) assets.add(o.geometry); if (o.isInstancedMesh) o.dispose?.(); });
    assets.forEach(item=>item.dispose());
    group.remove(root);
  }
  return { update, target, tracker, start, stop, dispose };
}
