/**
 * Alex, original Wild Mustang art. No downloaded or generated third-party asset.
 * Smooth, deliberately authored bind-pose geometry, an 18-joint skeleton, and
 * AnimationMixer clips replace the former box mannequin without changing the
 * gameplay-owned parent transform or the legacy userData animation handles.
 */
export const ALEX_CLIP_NAMES = Object.freeze(['Idle', 'Walk', 'Run', 'Wave', 'OfferApple', 'Pet']);

export function attachAlex({ THREE, alex }) {
  if (!THREE?.SkinnedMesh || !alex?.isObject3D) throw new TypeError('attachAlex needs THREE and the Alex group');
  const root = new THREE.Group();
  root.name = 'AlexOriginalRig';
  const originalChildren = alex.children.map(child => ({ child, visible: child.visible }));
  const bones = [], byName = {}, bind = {};
  const palette = {
    skin: 0xc89271, cheek: 0xc48166, shirt: 0xddcba7, vest: 0x77503c,
    leather: 0x50382b, pants: 0x54666b, scarf: 0x984331, hair: 0x33231a,
    eye: 0x30221a, white: 0xfff4df, apple: 0xc84932, leaf: 0x759752,
  };
  function bone(name, parent, x, y, z = 0) {
    const item = new THREE.Bone(); item.name = name; item.position.set(x, y, z);
    (parent || root).add(item); byName[name] = item; bones.push(item); return item;
  }
  const origin = bone('AlexRoot', null, 0, 0);
  const hips = bone('AlexHips', origin, 0, .85);
  const spine = bone('AlexSpine', hips, 0, .24);
  const chest = bone('AlexChest', spine, 0, .275);
  const neck = bone('AlexNeck', chest, 0, .14);
  bone('AlexHead', neck, 0, .14);
  for (const [side, s] of [['Left', -1], ['Right', 1]]) {
    const shoulder = bone(`Alex${side}Arm`, chest, s * .267, .018);
    const elbow = bone(`Alex${side}Forearm`, shoulder, 0, -.252);
    bone(`Alex${side}Hand`, elbow, 0, -.22, .008);
    const leg = bone(`Alex${side}Leg`, hips, s * .125, -.02);
    const knee = bone(`Alex${side}Knee`, leg, 0, -.40);
    bone(`Alex${side}Foot`, knee, 0, -.315, .016);
  }
  root.updateMatrixWorld(true);
  bones.forEach((item, index) => {
    bind[item.name] = { index, position: item.getWorldPosition(new THREE.Vector3()) };
  });
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  const buckets = { body: [], eyes: [], apple: [] };
  const materials = {
    body: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .91, metalness: 0, skinning: true }),
    eyes: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .25, metalness: 0, skinning: true }),
    apple: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .53, metalness: 0, skinning: true }),
  };
  const v = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  function fixed(name) { return () => [[bind[name].index, 1]]; }
  function blend(a, b, lower, upper) {
    return point => {
      const weightA = THREE.MathUtils.clamp((point.y - lower) / (upper - lower), 0, 1);
      return [[bind[a].index, weightA], [bind[b].index, 1 - weightA]];
    };
  }
  const torsoWeight = point => {
    if (point.y > 1.25) return [[bind.AlexChest.index, 1]];
    if (point.y > .97) return blend('AlexChest', 'AlexSpine', 1.03, 1.27)(point);
    return blend('AlexSpine', 'AlexHips', .87, 1.04)(point);
  };

  function add(geometry, color, position, scale, weight, bucket = 'body', rotation) {
    q.setFromEuler(new THREE.Euler(...(rotation || [0, 0, 0])));
    matrix.compose(new THREE.Vector3(...position), q, new THREE.Vector3(...(scale || [1, 1, 1])));
    geometry.applyMatrix4(matrix);
    // Indexed primitive geometries have coincident vertices with distinct normals.
    // Keep them indexed until merging, so hard seams and curved normals survive.
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const indices = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    const rgb = new THREE.Color(color).convertSRGBToLinear();
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(geometry.attributes.position, i);
      const influence = weight(v);
      influence.forEach(([index, value], channel) => {
        indices[i * 4 + channel] = index; weights[i * 4 + channel] = value;
      });
      colors.set([rgb.r, rgb.g, rgb.b], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    buckets[bucket].push(geometry);
  }
  function ellipsoid(color, position, scale, weight, bucket = 'body', rotation, detail = 14) {
    add(new THREE.SphereGeometry(1, detail, 10), color, position, scale, weight, bucket, rotation);
  }
  function cylinder(color, start, end, radiusTop, radiusBottom, weight, bucket = 'body', sides = 10) {
    const from = new THREE.Vector3(...start), to = new THREE.Vector3(...end);
    const direction = to.clone().sub(from);
    const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, direction.length(), sides, 3);
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    matrix.compose(from.add(to).multiplyScalar(.5), q, one); geometry.applyMatrix4(matrix);
    add(geometry, color, [0, 0, 0], null, weight, bucket);
  }
  function cloth(sections, color, weight, startAngle = 0, arc = Math.PI * 2, offset = [0, 0, 0], fold = .035) {
    const positions = [], indices = [], creases = [], sides = 20;
    sections.forEach(([height, width, depth, shiftX = 0], row) => {
      for (let i = 0; i <= sides; i++) {
        const angle = startAngle + i / sides * arc;
        const crease = Math.sin(angle * 5 + row * .47) + .46 * Math.cos(angle * 3 - row * .55);
        const radius = 1 + crease * fold;
        positions.push(Math.sin(angle) * width * radius + offset[0] + shiftX, height + offset[1],
          Math.cos(angle) * depth * radius + offset[2]);
        creases.push(.99 + Math.min(0,crease)*fold*2.6);
      }
    });
    for (let r = 0; r < sections.length - 1; r++) {
      for (let i = 0; i < sides; i++) {
        const a = r * (sides + 1) + i, b = a + sides + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    add(geometry, color, [0, 0, 0], null, weight);
    const colors = geometry.attributes.color;
    creases.forEach((factor,i) => colors.setXYZ(i, colors.getX(i)*factor,
      colors.getY(i)*factor, colors.getZ(i)*factor));
  }
  function triangle(points, color, weight) {
    const geometry = new THREE.BufferGeometry();
    // A slim closed wedge reads as fabric without requiring a double-sided draw.
    const positions = [...points.flat(), ...points.map(([x, y, z]) => [x, y, z - .015]).flat()];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex([0, 1, 2, 5, 4, 3, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]);
    geometry.computeVertexNormals(); add(geometry, color, [0, 0, 0], null, weight);
  }

  // A fitted ivory shirt, curved open waistcoat, satchel and folded red scarf
  // retain Alex's established colours while giving him a readable silhouette.
  cloth([[.86,.17,.105],[.96,.195,.12],[1.18,.226,.133],[1.335,.252,.122],[1.40,.194,.104],[1.445,.127,.088],[1.475,.073,.073]], palette.shirt, torsoWeight);
  cloth([[.94, .205, .131], [1.00, .217, .142], [1.20, .238, .148], [1.35, .24, .139], [1.40, .153, .105]], palette.vest, torsoWeight, .36, Math.PI * 2 - .72);
  triangle([[-.083, 1.37, .135], [-.036, 1.18, .154], [-.155, 1.295, .153]], 0xa87543, torsoWeight);
  triangle([[.083, 1.37, .135], [.15, 1.295, .153], [.033, 1.18, .154]], 0xa87543, torsoWeight);
  cloth([[.749,.045,.032],[.762,.120,.076],[.786,.173,.110],[.812,.199,.129],
    [.863,.206,.134],[.918,.192,.13]], palette.pants, fixed('AlexHips'));
  for (const s of [-1,1]) {
    // Narrow welt pockets and paired fastenings follow the waistcoat.
    cylinder(palette.leather,[s*.091,1.050,.134],[s*.166,1.064,.111],.006,.008,torsoWeight,'body',6);
    for (const y of [1.032,1.126]) {
      ellipsoid(0xa38357,[s*.070,y,.143],[.009,.010,.004],torsoWeight,'body',null,8);
    }
  }
  add(new THREE.TorusGeometry(.17, .018, 6, 20), palette.leather, [0, .91, 0], [1, .75, 1], fixed('AlexHips'), 'body', [Math.PI / 2, 0, 0]);
  ellipsoid(0xcda267, [0, .91, .126], [.034, .029, .009], fixed('AlexHips'));
  cylinder(palette.skin, [0, 1.45, 0], [0, 1.61, 0], .076, .076, fixed('AlexNeck'));
  add(new THREE.TorusGeometry(.091, .024, 7, 18), palette.scarf, [0, 1.463, .015], [1.2, 1, .86], fixed('AlexNeck'), 'body', [Math.PI / 2, 0, 0]);
  ellipsoid(0xc75842, [.038, 1.435, .11], [.055, .043, .032], fixed('AlexChest'));
  triangle([[.018, 1.43, .139], [.099, 1.425, .13], [.062, 1.205, .152]], palette.scarf, torsoWeight);
  triangle([[.024, 1.422, .14], [-.064, 1.417, .141], [-.043, 1.279, .152]], 0xc4513b, torsoWeight);
  cylinder(palette.leather, [-.165, 1.39, .122], [.255, 1.00, .136], .016, .016, torsoWeight, 'body', 8);
  ellipsoid(palette.vest, [.24, .998, .048], [.112, .127, .068], fixed('AlexHips'));
  ellipsoid(0xa06c40, [.25, 1.07, .102], [.106, .072, .022], fixed('AlexHips'));
  ellipsoid(0xd4ad6e, [.25, 1.027, .127], [.012, .012, .006], fixed('AlexHips'), 'body', null, 8);

  for (const [side, s] of [['Left', -1], ['Right', 1]]) {
    const arm = `Alex${side}Arm`, forearm = `Alex${side}Forearm`, hand = `Alex${side}Hand`;
    const leg = `Alex${side}Leg`, knee = `Alex${side}Knee`, foot = `Alex${side}Foot`;
    const armSkin = blend(arm, forearm, 1.10, 1.21);
    cloth([[1.164,.066,.070],[1.181,.076,.081],[1.207,.078,.080],[1.217,.067,.075],
      [1.261,.079,.086],[1.286,.070,.084],[1.343,.088,.097],[1.376,.085,.088],
      [1.412,.064,.073],[1.430,.014,.019]], palette.shirt, armSkin,0,Math.PI*2,[s*.257,0,0],.051);
    cloth([[1.162,.067,.072],[1.171,.074,.078],[1.18,.075,.081],[1.196,.075,.082]],
      0xc6b28e,armSkin,0,Math.PI*2,[s*.259,0,0]);
    cloth([[.915,.040,.036],[.951,.044,.042],[1.025,.054,.055],[1.112,.061,.063],
      [1.181,.051,.054]],palette.skin,armSkin,0,Math.PI*2,[s*.265,0,.006],0);
    ellipsoid(palette.skin, [s * .269, .882, .014], [.062, .083, .049], fixed(hand));
    ellipsoid(palette.skin, [s * .22, .898, .037], [.023, .038, .028], fixed(hand));
    const kneeSkin = blend(leg, knee, .395, .52);
    const hipSkin = blend('AlexHips', leg, .70, .82);
    const legSkin = p => p.y > .70 ? hipSkin(p) : kneeSkin(p);
    cloth([[.18, .077, .081], [.22, .085, .086], [.245,.074,.079], [.30,.080,.082], [.40, .083, .083], [.429,.087,.095], [.464,.083,.086], [.50, .095, .096], [.65,.101,.106],[.74,.102,.104,-s*.009],[.79,.09,.093,-s*.024],[.85,.065,.074,-s*.035]], palette.pants, legSkin, 0, Math.PI * 2, [s * .125, 0, .007]);
    ellipsoid(palette.leather, [s * .125, .131, .014], [.088, .119, .101], fixed(foot));
    ellipsoid(palette.leather, [s * .125, .079, .077], [.092, .076, .158], fixed(foot));
    ellipsoid(0x423025, [s * .125, .026, .076], [.094, .027, .16], fixed(foot));
    ellipsoid(0x9b7647, [s * .125, .208, .042], [.086, .021, .092], fixed(foot));
  }

  const headWeight = fixed('AlexHead');
  // Cross-sections of the skull. The cheekbones, brow, nose and chin belong
  // to one continuous surface, so the face holds together at a grazing angle.
  const face = [
    [1.504,.057,.069,.033],[1.524,.093,.098,.031],[1.555,.123,.120,.028],
    [1.594,.147,.132,.022],[1.624,.162,.145,.018],[1.654,.169,.15,.016],
    [1.684,.175,.155,.011],[1.715,.179,.159,.008],[1.746,.181,.16,.005],
    [1.776,.18,.164,0],[1.813,.175,.162,-.005],[1.852,.163,.15,-.01],
    [1.886,.135,.128,-.014],[1.916,.069,.076,-.016],[1.925,.005,.006,-.017],
  ];
  function profileAt(y) {
    let i = 1;
    while (i < face.length-1 && face[i][0] < y) i++;
    const low = face[i-1], high = face[i], f = THREE.MathUtils.clamp((y-low[0])/(high[0]-low[0]),0,1);
    return low.map((v,j) => v+(high[j]-v)*f);
  }
  function bump(x,y,cx,cy,w,h) {
    return Math.exp(-(((x-cx)/w)**2 + ((y-cy)/h)**2));
  }
  function relief(x,y) {
    const u = Math.abs(x);
    return .034*bump(x,y,0,1.69,.027,.069) + .044*bump(x,y,0,1.651,.036,.025)
      + .019*bump(u,y,.084,1.664,.047,.038) - .015*bump(u,y,.074,1.72,.043,.023)
      + .013*bump(u,y,.074,1.754,.062,.019) + .018*bump(x,y,0,1.55,.067,.03);
  }
  function faceZ(x,y) {
    const [,rx,rz,cz]=profileAt(y), c=Math.sqrt(Math.max(0,1-(x/rx)**2));
    return cz + rz*c + relief(x,y)*c;
  }
  const skull=new THREE.BufferGeometry(), coordinates=[], triangles=[];
  const columns=56, layers=36;
  for(let i=0;i<=layers;i++) {
    const y=1.504+.421*i/layers, [,rx,rz,cz]=profileAt(y);
    for(let j=0;j<columns;j++) {
      const angle=j*Math.PI*2/columns, x=Math.sin(angle)*rx, c=Math.cos(angle);
      coordinates.push(x,y,c>0 ? faceZ(x,y) : cz+c*rz);
      if (i<layers) {
        const a=i*columns+j, b=i*columns+(j+1)%columns;
        triangles.push(a,b,a+columns,b,b+columns,a+columns);
      }
    }
  }
  skull.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3));
  skull.setIndex(triangles); skull.computeVertexNormals();
  add(skull,palette.skin,[0,0,0],null,headWeight);
  const faceColor=skull.attributes.color;
  const flush=new THREE.Color(0xbb7963).convertSRGBToLinear(), skinColor=new THREE.Color(palette.skin).convertSRGBToLinear();
  const tint=new THREE.Color();
  for(let i=0;i<faceColor.count;i++) {
    const x=coordinates[i*3],y=coordinates[i*3+1],z=coordinates[i*3+2];
    const cheeks=z>0 ? bump(Math.abs(x),y,.103,1.66,.049,.038)*.69 : 0;
    tint.copy(skinColor).lerp(flush,cheeks).multiplyScalar(.94+.06*(z/.19));
    faceColor.setXYZ(i,tint.r,tint.g,tint.b);
  }
  function ribbon(x0,x1,height,width,depth,pigment) {
    const pts=[], ids=[];
    for(let i=0;i<=12;i++) {
      const t=i/12, x=x0+(x1-x0)*t, y=height(t), r=.0004+width*Math.sin(Math.PI*t);
      for(const d of [-1,0,1]) pts.push(x,y+d*r,faceZ(x,y+d*r)+depth+(1-Math.abs(d))*.0015);
      if(i) {
        const a=i*3-3;
        for(let j=0;j<2;j++) ids.push(a+j,a+3+j,a+1+j,a+1+j,a+3+j,a+4+j);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3)); g.setIndex(ids);g.computeVertexNormals();
    add(g,pigment,[0,0,0],null,headWeight);
  }
  for(const s of [-1,1]) {
    const cx=s*.068,cy=1.713,cz=faceZ(cx,cy);
    ellipsoid(palette.skin,[s*.174,1.688,-.004],[.024,.048,.025],headWeight);
    ellipsoid(0xa06f57,[s*.187,1.686,.007],[.011,.026,.014],headWeight,'body',null,8);
    const slant=[0,s*.42,s*.04];
    ellipsoid(0x6b4938,[cx,cy+.002,cz-.001],[.037,.017,.014],headWeight,'eyes',slant);
    ellipsoid(0xdbc5ac,[cx,cy,cz+.002],[.032,.012,.014],headWeight,'eyes',slant);
    ellipsoid(0x493721,[cx+.005*s,cy+.001,cz+.015],[.012,.012,.0035],headWeight,'eyes',slant);
    ellipsoid(0x211d18,[cx+.006*s,cy+.001,cz+.017],[.0064,.008,.003],headWeight,'eyes',slant);
    ellipsoid(0xe1cfb6,[cx+.004*s,cy+.006,cz+.02],[.0028,.0028,.001],headWeight,'eyes',null,7);
    ribbon(cx-.044,cx+.044,t=>1.749+.008*Math.sin(t*Math.PI)+s*.003*(t-.5),.005,.0015,palette.hair);
    ellipsoid(0x996b55,[s*.016,1.644,faceZ(s*.016,1.644)+.001],[.006,.0027,.0023],headWeight,'body',slant,8);
  }
  ribbon(-.042,.042,t=>1.602-.004*Math.sin(t*Math.PI)+.001*Math.cos(t*4*Math.PI),.0027,.001,0x835444);
  ribbon(-.029,.029,t=>1.594-.0034*Math.sin(t*Math.PI),.0022,.001,0xc68d76);

  // Hand-blocked felt. Both faces of the upturned brim and the pinched crown
  // are a continuous closed skin. The dark band follows the same oval.
  function felt(rows,color) {
    const pts=[], ids=[], segments=40;
    rows.forEach(([height,rx,rz,curl,dent],i)=>{
      for(let j=0;j<segments;j++) {
        const a=j*2*Math.PI/segments, side=Math.sin(a), front=Math.cos(a);
        pts.push(rx*side,height+curl*side**4-.009*front-dent*front*front,rz*front-.012);
        if(i) {
          const lo=(i-1)*segments+j, next=(i-1)*segments+(j+1)%segments;
          ids.push(lo,next,lo+segments,next,next+segments,lo+segments);
        }
      }
    });
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setIndex(ids);g.computeVertexNormals();
    add(g,color,[0,0,0],null,headWeight);
  }
  // Short brown hair follows the head beneath the brim, with a scissor-cut nape.
  const hairCap=new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,1);
  const hp=hairCap.attributes.position;
  for(let i=0;i<hp.count;i++) {
    const phi=Math.atan2(hp.getZ(i),-hp.getX(i)),front=Math.sin(phi);
    const angle=Math.acos(THREE.MathUtils.clamp(hp.getY(i),-1,1))*(1.70-.53*front);
    hp.setXYZ(i,-Math.cos(phi)*Math.sin(angle),Math.cos(angle),front*Math.sin(angle));
  }
  hairCap.computeVertexNormals();
  add(hairCap,palette.hair,[0,1.752,-.011],[.186,.166,.172],headWeight);
  felt([[1.796,.177,.153,.002,0],[1.790,.222,.212,.009,0],[1.783,.316,.259,.039,0],
    [1.791,.325,.265,.044,0],[1.799,.321,.261,.042,0],[1.810,.232,.215,.012,0],
    [1.815,.188,.177,.002,0],[1.839,.181,.17,.002,0],[1.899,.17,.164,.017,.011],
    [1.935,.139,.137,.019,.015],[1.936,.103,.111,.014,.014],
    [1.918,.057,.085,.004,.011],[1.916,.001,.001,0,0]],0x947657);
  felt([[1.817,.190,.178,.002,0],[1.823,.189,.177,.002,0],[1.842,.183,.174,.002,0],
    [1.847,.181,.173,.002,0]],0x504034);
  // The apple is attached by skin weights to the palm. It only appears when
  // offered; no parented static prop floats away during arm animation.
  const appleWeight = fixed('AlexRightHand');
  ellipsoid(palette.apple, [.273, .891, .076], [.064, .065, .061], appleWeight, 'apple');
  ellipsoid(0xdc6750, [.247, .91, .122], [.016, .025, .004], appleWeight, 'apple', null, 8);
  cylinder(palette.leather, [.272, .95, .076], [.274, .976, .079], .007, .007, appleWeight, 'apple', 6);
  ellipsoid(palette.leaf, [.293, .965, .082], [.027, .007, .012], appleWeight, 'apple', [0, 0, .32], 8);

  function merge(parts) {
    const geometry = new THREE.BufferGeometry();
    const attributes = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'];
    for (const name of attributes) {
      const size = parts[0].attributes[name].itemSize;
      const length = parts.reduce((total, part) => total + part.attributes[name].array.length, 0);
      const data = name === 'skinIndex' ? new Uint16Array(length) : new Float32Array(length);
      let offset = 0;
      parts.forEach(part => { data.set(part.attributes[name].array, offset); offset += part.attributes[name].array.length; });
      geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    const indices = []; let vertices = 0;
    parts.forEach(part => {
      const source = part.index?.array || Array.from({ length: part.attributes.position.count }, (_, index) => index);
      for (const index of source) indices.push(index + vertices);
      vertices += part.attributes.position.count; part.dispose();
    });
    geometry.setIndex(indices); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    return geometry;
  }
  const meshes = {};
  for (const bucket of Object.keys(buckets)) {
    const mesh = new THREE.SkinnedMesh(merge(buckets[bucket]), materials[bucket]);
    mesh.name = `Alex_${bucket}`; mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.frustumCulled = false; root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4()); meshes[bucket] = mesh;
  }

  function clip(name, duration, sampler) {
    const times = Array.from({ length: 17 }, (_, index) => index / 16 * duration);
    const tracks = [];
    const samples = times.map(time => sampler(time / duration * Math.PI * 2));
    const names = new Set(samples.flatMap(sample => Object.keys(sample)));
    for (const boneName of names) {
      const rotations = [];
      samples.forEach(sample => {
        q.setFromEuler(new THREE.Euler(...(sample[boneName] || [0, 0, 0])));
        rotations.push(q.x, q.y, q.z, q.w);
      });
      tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, rotations));
    }
    return new THREE.AnimationClip(name, duration, tracks);
  }
  function rest(t) {
    return {
      AlexSpine: [Math.sin(t) * .012, 0, Math.cos(t)*.014], AlexChest: [Math.sin(t) * -.009, Math.sin(t)*.011, -.009*Math.cos(t)],
      AlexHead: [.018 + Math.sin(t) * .012, Math.sin(t) * .025, 0],
      AlexLeftArm: [0, 0, -.065], AlexRightArm: [0, 0, .065],
      AlexLeftForearm: [-.055, 0, 0], AlexRightForearm: [-.055, 0, 0],
      AlexLeftHand: [0, 0, 0], AlexRightHand: [0, 0, 0],
      AlexLeftLeg: [0, 0, 0], AlexRightLeg: [0, 0, 0],
      AlexLeftKnee: [0, 0, 0], AlexRightKnee: [0, 0, 0],
      AlexLeftFoot: [0, 0, 0], AlexRightFoot: [0, 0, 0],
    };
  }
  function gait(t, running) {
    const pose = rest(t); const amplitude = running ? .85 : .48;
    pose.AlexSpine = [running ? .105 : .035, 0, Math.sin(t) * .022];
    pose.AlexChest = [0, Math.sin(t) * .04, 0]; pose.AlexHead = [-.03, 0, 0];
    for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
      const swing = Math.sin(t) * sign;
      pose[`Alex${side}Leg`] = [-swing * amplitude, 0, 0];
      pose[`Alex${side}Knee`] = [Math.max(0, swing) * (running ? 1.18 : .62) + (running ? .13 : 0), 0, 0];
      pose[`Alex${side}Foot`] = [-Math.max(0, swing) * .22, 0, 0];
      pose[`Alex${side}Arm`] = [swing * (running ? .62 : .31), 0, side === 'Left' ? -.08 : .08];
      pose[`Alex${side}Forearm`] = [running ? -.65 : -.18, 0, 0];
    }
    return pose;
  }
  const clips = [
    clip('Idle', 3.4, rest), clip('Walk', 1.05, t => gait(t, false)), clip('Run', .66, t => gait(t, true)),
    clip('Wave', 2.25, t => ({ ...rest(t), AlexHead: [-.03, -.08, -.05], AlexRightArm: [-.15, 0, 2.35], AlexRightForearm: [0, 0, .4 + Math.sin(t * 2) * .32] })),
    clip('OfferApple', 3.0, t => ({ ...rest(t), AlexHead: [.025+Math.sin(t)*.029, -.10+.014*Math.cos(t), -.025], AlexRightArm: [-1.03 + Math.sin(t) * .025, 0, .14], AlexRightForearm: [-.48, -.10, 0], AlexRightHand: [.14, 0, 0] })),
    clip('Pet', 2.4, t => ({ ...rest(t), AlexHead: [-.06, -.10, -.055], AlexRightArm: [-1.18 + Math.sin(t * 2) * .065, 0, .17], AlexRightForearm: [-.56 + Math.sin(t * 2) * .08, 0, 0], AlexRightHand: [.27, 0, 0] })),
  ];
  const mixer = new THREE.AnimationMixer(root);
  const actions = Object.fromEntries(clips.map(item => [item.name, mixer.clipAction(item)]));
  let activeName = 'Idle', elapsed = 0, disposed = false;
  const retiring = [];
  actions.Idle.play(); meshes.apple.visible = false;
  const lastPosition = alex.position.clone();
  const status = Object.freeze({ ready: true, kind: 'original-skinned', license: 'original', animations: ALEX_CLIP_NAMES, drawCalls: 3, bones: bones.length });
  root.userData = { character: 'Alex', originalArt: true, clips: ALEX_CLIP_NAMES, status };
  originalChildren.forEach(({ child }) => { child.visible = false; });
  alex.add(root);

  function update(dt, state = {}) {
    if (disposed) return;
    dt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), .1); elapsed += dt;
    const measuredSpeed = dt > 0 ? alex.position.distanceTo(lastPosition) / dt : 0;
    lastPosition.copy(alex.position);
    const speed = Math.max(0, Number.isFinite(state.speed) ? state.speed : measuredSpeed);
    const gesture = String(state.gesture || '').toLowerCase();
    let desired = speed > 4.6 ? 'Run' : speed > .16 ? 'Walk' : 'Idle';
    if (['apple', 'offer', 'offerapple'].includes(gesture) || (state.phase === 'meet' && alex._offered)) desired = 'OfferApple';
    else if (gesture === 'pet') desired = 'Pet';
    else if (gesture === 'wave' || ['reunion', 'ending', 'finale'].includes(state.phase)) desired = 'Wave';
    if (desired !== activeName) {
      const previous = actions[activeName], next = actions[desired];
      previous.fadeOut(.24); retiring.push({ action: previous, deadline: elapsed + .26 });
      next.reset().setEffectiveWeight(1).fadeIn(.24).play(); activeName = desired;
    }
    for (let i = retiring.length - 1; i >= 0; i--) {
      if (elapsed >= retiring[i].deadline) {
        if (retiring[i].action !== actions[activeName]) retiring[i].action.stop();
        retiring.splice(i, 1);
      }
    }
    actions.Walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 2.4, .7, 1.8));
    actions.Run.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 6, .75, 1.6));
    meshes.apple.visible = desired === 'OfferApple';
    mixer.update(dt); root.updateMatrixWorld(true);
    root.userData.animation = activeName;
  }
  function dispose() {
    if (disposed) return; disposed = true;
    mixer.stopAllAction(); mixer.uncacheRoot(root); alex.remove(root);
    originalChildren.forEach(({ child, visible }) => { child.visible = visible; });
    Object.values(meshes).forEach(mesh => mesh.geometry.dispose());
    Object.values(materials).forEach(material => material.dispose()); skeleton.dispose?.();
  }
  return { root, status, update, dispose };
}
