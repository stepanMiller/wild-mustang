import { TRAILS_LAYOUT as L } from './trails-state.js';

const tau = Math.PI * 2;
const { sin, cos } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const honey = 0xffc15d, cream = 0xfff1af;

// Paint the facets directly. Each independently moving piece has a single
// colour buffer and a single draw call, including all the lanterns together.
function brush(T, material) {
  const pos = [], rgb = [], tint = new T.Color();
  function vertex(p, colour) {
    pos.push(...p);
    tint.setHex(colour).convertSRGBToLinear();
    rgb.push(tint.r, tint.g, tint.b);
  }
  function face(a, b, c, base, mid = base, tip = mid) {
    vertex(a, base); vertex(b, mid); vertex(c, tip);
  }
  function rod(a, b, r, end, dark, light) {
    const dir = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
    const point = (p, angle, radius) => new T.Vector3(radius * cos(angle), 0, radius * sin(angle))
      .applyQuaternion(q).add(new T.Vector3().fromArray(p)).toArray();
    for (let j = 0; j < 8; j++) {
      const t = tau * j / 8, u = t + tau / 8;
      const p = point(a, t, r), m = point(a, u, r), n = point(b, t, end), l = point(b, u, end);
      const colour = (p[1] + m[1]) / 2 > a[1] || j === 0 ? light : dark;
      face(p, m, n, colour); face(n, m, l, colour);
      face(a, p, m, dark); face(b, n, l, light);
    }
  }
  function gem(x, y, z, r, h, dark, light) {
    const rim = i => [x + cos(i * tau / 7) * r, y, z + sin(i * tau / 7) * r];
    for (let i = 0; i < 7; i++) {
      face(rim(i), rim(i + 1), [x, y + h, z], i % 2 ? light : dark, light, cream);
      face(rim(i), rim(i + 1), [x, y - h, z], light, i % 2 ? light : dark, dark);
    }
  }
  function mesh(name) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    const obj = new T.Mesh(g, material);
    obj.name = name;
    return obj;
  }
  return { face, rod, gem, mesh };
}

function spoor(b, hAt, from, to, index) {
  const dx = to[0] - from[0], dz = to[1] - from[1], length = Math.hypot(dx, dz);
  for (let step = 0; step < 6; step++) {
    const v = (step + .7) / 6, side = step % 2 ? -.74 : .74;
    const point = (a, r) => {
      const u = side + r * cos(a), w = r * 1.2 * sin(a);
      const x = from[0] + v * dx + (u * dz + w * dx) / length;
      const z = from[1] + v * dz + (w * dz - u * dx) / length;
      return [x, hAt(x, z) + .123, z];
    };
    for (let i = 0; i < 16; i++) {
      const a = i * .286 - .72, c = a + .286;
      b.face(point(a, .44), point(a, .23), point(c, .44), honey, cream, honey);
      b.face(point(c, .44), point(a, .23), point(c, .23), honey, cream);
    }
  }
  return b.mesh('Hoofprints' + index);
}

function moonflower(batch, hAt, [x, z], index) {
  const stem = batch(), petals = batch(), core = batch();
  const y = hAt(x, z);
  stem.rod([x, y - .2, z], [x, y + 2.45, z], .13, .065, 0x355263, 0x8db484);
  const [base, bright] = [[0x982e6d, 0xff939e], [0x5265a7, 0x98eee6], [0xab4326, 0xffc451]][index];
  for (let i = 0; i < 12; i++) {
    const a = tau * i / 12;
    const blade = (point, b, edge, tip) => {
      const start = point(0, 0, 0), ridge = point(.72, .5, 0), end = point(1.38, 1.25, 0);
      for (const sign of [-1, 1]) {
        const rim = point(.94, .46, .38 * sign);
        b.face(start, ridge, rim, edge, tip, edge);
        b.face(ridge, end, rim, tip, cream, edge);
      }
    };
    if (i % 2) blade((r, h, w) => [x + cos(a) * r - sin(a) * w, y + .42 + h, z + sin(a) * r + cos(a) * w],
      stem, 0x355452, 0x89b66d);
    const layer = i % 2 ? 1 : .68;
    blade((r, h, w) => [layer * (cos(a) * r - sin(a) * w), h * (1.55 - layer),
      layer * (sin(a) * r + cos(a) * w)], petals, base, bright);
    core.gem(.32 * sin(a), .56 + .09 * cos(a * 3), .32 * cos(a), .09, .18, honey, cream);
  }
  core.gem(0, .35, 0, .46, .45, honey, cream);
  const bloom = petals.mesh('NightPetals' + index), centre = core.mesh('Pollen' + index);
  bloom.position.set(x, y + 2.42, z);
  centre.position.copy(bloom.position);
  return { stem: stem.mesh('NightStem' + index), bloom, centre };
}

function fallenBough(b, hAt) {
  const [x, z] = L.branch;
  const path = [[-4.9, .18], [-3.1, -.28], [-.8, .05], [1.35, -.29], [3, .11], [4.8, .12]];
  const wood = 0x552d39, rim = 0xcb7f4e;
  let previous;
  path.forEach(([u, w], i) => {
    const r = .52 - i * .071;
    const p = [u, hAt(x + u, z + w) - hAt(x, z) + r, w];
    if (previous) {
      b.rod(previous, p, r + .09, r, wood, 0x9b5438);
      // Strips of peeling bark follow the taper, broken at each knot.
      for (let j = 0; j < 9; j++) {
        const a = j * tau / 9, inset = j % 3 * .12;
        const line = (f, t) => [mix(previous[0], p[0], f),
          mix(previous[1], p[1], f) + (r + .09 * (1 - f)) * cos(t),
          mix(previous[2], p[2], f) + (r + .09 * (1 - f)) * sin(t)];
        b.face(line(inset, a), line(.82 - inset, a + .09), line(inset, a + .17),
          j % 2 ? 0xc98a4e : 0x5a2930, j % 2 ? 0x8c4c3b : 0x6b3932);
      }
    }
    else b.rod([p[0] - .04, p[1], w], p, .42, .42, rim, honey);
    if (i > 0) {
      const knot = [u + .33, p[1] + .58, w + sin(i) * .64], tip = [u + 1.32, p[1] + .97, w + .45];
      b.rod(p, knot, .22, .126, wood, rim);
      b.rod(knot, tip, .135, .048, wood, rim);
      for (let j = 0; j < 5; j++) {
        const a = j * 2.4;
        const leaf = [tip[0] + .68 * cos(a), tip[1] + .57 * sin(a), tip[2] + .49 * cos(a * 2)];
        const mid = tip.map((v, k) => mix(v, leaf[k], .54));
        for (const sign of [-1, 1]) {
          b.face(tip, leaf, [mid[0] - sign * .17 * sin(a), mid[1] + sign * .17 * cos(a), mid[2] - .07],
            0xbd4d2d, honey, sign === 1 ? 0xff9242 : 0xcd5f23);
        }
      }
    }
    previous = p;
  });
  return b.mesh('FallenBough');
}

function butterfly(T, batch) {
  const root = new T.Group(), body = batch(), navy = 0x142351;
  root.name = 'BlueButterfly';
  body.rod([0, 0, -.54], [0, .05, .43], .05, .11, navy, 0x3e5791);
  body.gem(0, .07, .42, .126, .12, navy, 0x65b3e4);
  const wings = [-1, 1].map(side => {
    body.rod([0, .1, .42], [side * .23, .31, .75], .024, .012, navy, navy);
    const wing = batch();
    // Two separate lobes on each side, dark veins framing translucent blues.
    for (const [front, edge] of [
      [true, [[0, .33], [.59, .92], [1.27, 1.15], [1.47, 1.08], [1.4, .67], [1.2, .14], [.83, -.07], [.1, -.1]]],
      [false, [[.05, -.06], [1.11, .03], [1.17, -.28], [.95, -.67], [.75, -.69], [.6, -.98], [.46, -.69], [.09, -.38]]],
    ]) {
      const mid = [side * .12, .02, front ? .08 : -.14];
      const at = ([u, v], r) => [mix(mid[0], u * side, r), .12 * u * r, mix(mid[2], v, r)];
      for (let j = 1; j < edge.length; j++) {
        const a = edge[j - 1], b = edge[j], p = at(a, .87), q = at(b, .87);
        const vein = p.map((c, i) => mix(c, q[i], .073));
        wing.face(mid, vein, q, 0x293aa4, j % 2 ? 0x66efff : 0x2cacf4, 0xc3ffff);
        wing.face(p, q, at(a, 1), navy); wing.face(q, at(b, 1), at(a, 1), navy);
        wing.face(mid, p, vein, navy);
        if (j > 1 && j < 6) wing.gem(...at(a.map((c, i) => mix(c, b[i], .5)), .935), .043, .055, 0x58def8, 0xf8ffea);
      }
    }
    const mesh = wing.mesh('Wing');
    root.add(mesh);
    return mesh;
  });
  root.add(body.mesh('ButterflyBody'));
  return { root, wings };
}

function lanterns(batch, hAt) {
  const poles = batch(), glass = batch(), star = batch();
  for (let i = 0; i < 22; i++) {
    const a = i * tau / 22;
    // Keep both portrait sightlines and all three family routes clear.
    if (cos(a) > .84 || i === 8 || i === 9 || i >= 18) continue;
    const r = i >= 14 ? 14.5 : 9.5;
    const x = L.home[0] + sin(a) * r, z = L.home[1] + cos(a) * r;
    const y = hAt(x, z), high = y + 1.45 + .62 * (1 + cos(a));
    poles.rod([x, y - .2, z], [x, high, z], .096, .055, 0x552f32, 0xae663a);
    for (const sign of [-1, 1]) {
      const h = high + sign * .43;
      poles.rod([x, h - .11, z], [x, h + .11, z], .36, .19, 0x894435, 0xf19a49);
    }
    glass.gem(x, high, z, .45, .68, 0xf48b30, cream);
  }
  const point = i => {
    const a = Math.PI / 2 + i * tau / 10, r = i % 2 === 0 ? 1.62 : .78;
    return [r * cos(a), r * sin(a), 0];
  };
  for (let i = 0; i < 10; i++) {
    star.face([0, 0, .58], point(i), point(i + 1), 0xffffe2, i % 2 ? honey : 0xfff984, i % 2 ? 0xf89531 : cream);
  }
  return { poles: poles.mesh('StarCircle'), glass: glass.mesh('Firelight'), star: star.mesh('HerdStar') };
}

// One small luminous brush serves the wandering lights, the butterfly's
// wake and the bursts of pollen. It works offline and needs no canvas.
function fireflies(T) {
  const size = 32, pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const r = Math.hypot(i / 4 % size - 15.5, Math.floor(i / 128) - 15.5) / 16;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
    pixels[i + 3] = 255 * Math.min(1, Math.max(0, 1 - r) ** 3 + Math.max(0, 1 - r * 5));
  }
  const map = new T.DataTexture(pixels, size, size, T.RGBAFormat);
  map.needsUpdate = true;
  map.magFilter = map.minFilter = T.LinearFilter;
  const g = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(256 * 3), 3);
  const rgb = new T.BufferAttribute(new Float32Array(256 * 3), 3);
  g.setAttribute('position', pos); g.setAttribute('color', rgb);
  const material = new T.PointsMaterial({ size: .93, vertexColors: true, transparent: true,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, map });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>',
      'gl_PointSize = min(32., gl_PointSize);\n#include <fog_vertex>');
  };
  const points = new T.Points(g, material);
  points.name = 'TrailFireflies';
  points.frustumCulled = false;
  let n = 0;
  function dot(x, y, z, energy, blue = false) {
    pos.setXYZ(n, x, y, z);
    if (blue) rgb.setXYZ(n, .08 * energy, .84 * energy, energy);
    else rgb.setXYZ(n, energy, energy * .53, energy * .078);
    n++;
  }
  function finish() {
    pos.needsUpdate = rgb.needsUpdate = true;
    g.setDrawRange(0, n);
    n = 0;
  }
  return { points, dot, finish };
}

export function createTrailsArt(T, parent, hAt) {
  const paint = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, toneMapped: false });
  const batch = () => brush(T, paint);
  const root = new T.Group();
  root.name = 'StarTrail';
  parent.add(root);
  const tracks = L.prints.map((to, i) => spoor(batch(), hAt, L.prints[i - 1] || L.spawn, to, i));
  const flowers = L.flowers.map((p, i) => moonflower(batch, hAt, p, i));
  const branch = fallenBough(batch(), hAt), blue = butterfly(T, batch);
  const { poles, glass, star } = lanterns(batch, hAt);
  // Match the resting angle to the slope on the other side of the trail.
  const [x0, z0] = L.branch;
  const slope = (x, z, a) => Math.atan2(hAt(x + cos(a) * 4.8, z - sin(a) * 4.8)
    - hAt(x - cos(a) * 4.8, z + sin(a) * 4.8), 9.6);
  const tilt = slope(x0 + 7.4, z0 + 1.7, 1.37) - slope(x0, z0, 0);
  const { points, dot, finish } = fireflies(T);
  root.add(...tracks, branch, blue.root, poles, glass, star, points);
  flowers.forEach(f => root.add(f.stem, f.bloom, f.centre));

  const bursts = [];
  function reset(active) {
    root.visible = active;
    bursts.length = 0;
    finish();
  }
  function signal(cue, x, z, note = 0) {
    if (bursts.length === 4) bursts.shift();
    const high = cue === 'bell' || cue === 'call' || cue === 'herd';
    bursts.push({ x, z, y: hAt(x, z) + (high ? 3.2 : 1.65), age: 0, note });
  }
  function update(dt, s, actors, target) {
    const p = s.player, t = s.elapsed, family = s.stage === 'reunion' || s.stage === 'complete';
    const close = ([x, z], d) => Math.hypot(x - p.x, z - p.z) < d;
    tracks.forEach((o, i) => {
      o.visible = s.stage === 'tracks' && i <= s.trackIndex && i >= s.trackIndex - 1;
    });
    flowers.forEach(({ stem, bloom, centre }, i) => {
      const current = s.stage === 'flowers' && i === s.flowerIndex;
      stem.visible = bloom.visible = current || close(L.flowers[i], 57);
      const open = i >= s.flowerIndex ? 0 : i === s.flowerIndex - 1 ? ease(s.bloom) : 1;
      centre.visible = stem.visible && open > 0;
      if (!stem.visible) return;
      const r = .39 + open * .89 + (current ? .047 * sin(t * 3) : 0);
      bloom.scale.set(r, 1.21 - open * .56, r);
      bloom.rotation.z = .08 * sin(t * 1.6 + i);
      bloom.rotation.y = .3 * i + open * .35;
      centre.scale.setScalar(open);
    });

    const roll = s.choice === 'push' ? (s.stage === 'butterfly' ? ease(Math.min(1, s.stageTime / .93)) : 1) : 0;
    const bx = L.branch[0] + roll * 7.4, bz = L.branch[1] + roll * 1.7;
    branch.visible = s.stage === 'branch' || close(L.branch, 56);
    branch.position.set(bx, hAt(bx, bz) + sin(roll * Math.PI) * .27, bz);
    branch.rotation.set(0, roll * 1.37, tilt * roll * roll);
    const [hx, hz] = L.home, floor = hAt(hx, hz);
    const flying = s.stage === 'butterfly';
    blue.root.visible = flying || s.stage === 'beacon' || (s.stage === 'reunion' && s.stageTime < 3);
    if (blue.root.visible) {
      // The guide leaves the last bend, circles the rising star and flies
      // towards the herd. Everything is time-based, including after reload.
      const orbit = flying ? 0 : family ? 1 : ease(Math.min(1, s.stageTime / 2.1));
      const depart = family ? ease(s.stageTime / 3) : 0;
      const angle = 1.36 * t;
      const x = mix(s.butterfly.x, hx + 4.1 * sin(angle), orbit) - 8 * depart;
      const z = mix(s.butterfly.z, hz + 4.1 * cos(angle), orbit) + 15 * depart;
      const turn = 1.36 * (family ? t : t - s.stageTime) + Math.PI / 2 - s.butterfly.heading;
      const heading = family ? angle + Math.PI / 2 : s.butterfly.heading
        + (Math.atan2(sin(turn), cos(turn)) + s.stageTime * 1.36) * orbit;
      const height = hAt(x, z) + 4.65 + sin(t * 3.9) * .33 + s.charge * 1.6 + depart * 7;
      blue.root.scale.setScalar((1 - orbit * .39) * (1 - depart));
      blue.root.position.set(x + sin(t * 2.4) * .61, height, z + cos(t * 2.4) * .61);
      blue.root.rotation.set(-.70 + .14 * sin(t * 3), heading + .26 * sin(t * 2.5), 0, 'YXZ');
      blue.wings.forEach((wing, i) => { wing.rotation.z = (i ? 1 : -1) * (.44 + .91 * sin(t * 21)); });
      for (let i = 0; i < 38; i++) {
        const f = (i / 38 + t * .88) % 1;
        dot(x - f * 5 * sin(heading) + .62 * cos(i * 3.8 + t),
          height - f * 1.57 + .39 * sin(i * 2.2 + t), z - f * 5 * cos(heading) + sin(i) * .46, 1 - f, true);
      }
    }

    poles.visible = glass.visible = family || s.stage === 'beacon' || (flying && s.guideIndex === 2);
    star.visible = s.charge > 0;
    if (star.visible) {
      const lift = family ? (s.stage === 'complete' ? 1 : ease(Math.min(1, s.stageTime / 3))) : 0;
      star.position.set(hx, floor + 4.23 + s.charge * 1.8 + lift * 4 + .16 * sin(t * 2.7), hz);
      star.rotation.set(0, Math.atan2(p.x - hx, p.z - hz), .12 * sin(t * 2.1), 'YXZ');
      star.scale.setScalar((.19 + .81 * s.charge) * (1 + .055 * sin(t * 4.2)));
      for (let i = 0; i < 48; i++) {
        const f = (t * .43 + i / 48) % 1, a = i * 2.4 + t;
        const radius = (1 - f) * (family ? 13 : 7);
        dot(hx + radius * cos(a), mix(floor + .7, star.position.y, f), hz + radius * sin(a), .5 + f);
      }
    }

    // The destination is readable above the horse's ears even when the
    // terrain drops away behind a ridge. Blue is reserved for the guide.
    if (!family) {
      const [x, z] = s.stage === 'listen' ? L.prints[0] : target || L.home;
      const y = hAt(x, z), d = Math.hypot(p.x - x, p.z - z);
      const high = s.stage === 'flowers' ? 4.34 : flying ? 4.85 : 2.8;
      if (d > 6) {
        for (let i = 0; i < 48; i++) {
          const u = (i / 48 + t * .24) % 1, a = i * 3.78 + t * 1.4;
          const px = mix(p.x, x, u) + .73 * cos(a), pz = mix(p.z, z, u) + .73 * sin(a);
          dot(px, hAt(px, pz) + .72 + u * high * .7 + .55 * sin(a), pz, .48 + .46 * u, flying);
        }
      }
      if (!flying && !star.visible) {
        for (let i = 0; i < 66; i++) {
          const a = i * 2.4 + t * .64, f = (i / 66 + t * .27) % 1, r = .5 + 2.5 * (1 - f);
          dot(x + cos(a) * r, y + .7 + high * f + .31 * sin(t + i), z + sin(a) * r, .7 + .38 * sin(i + t * 3));
        }
      }
    }
    for (let j = bursts.length - 1; j >= 0; j--) {
      const e = bursts[j];
      e.age += dt;
      const f = e.age / 1.55;
      if (f >= 1) { bursts.splice(j, 1); continue; }
      for (let i = 0; i < 24; i++) {
        const a = tau * i / 24 + e.note * .48, r = .4 + f * (3 + sin(i * 2.4));
        dot(e.x + cos(a) * r, e.y + 3.1 * f * (1 - f) + f * cos(3 * a), e.z + sin(a) * r, 1.3 * (1 - f));
      }
    }
    finish();
  }
  return {
    update, signal, reset,
    dispose() {
      root.traverse(o => o.geometry?.dispose());
      paint.dispose(); points.material.map.dispose(); points.material.dispose();
      parent.remove(root);
    },
  };
}
