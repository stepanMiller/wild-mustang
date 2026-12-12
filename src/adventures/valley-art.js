import { VALLEY_LAYOUT as L } from './valley-state.js';

const TAU = Math.PI * 2;
const amber = 0xffba57, cream = 0xffedac, coral = 0xe47850, bark = 0x62382b;
const tones = [0xffae4e, 0x6aeee1, 0xff8a82];
const mix = (a, b, t) => a + (b - a) * t;


// Combine the authored low-poly pieces into one vertex-coloured mesh per
// moving part. No canvas textures, external assets or per-lantern lights.
function batchBuilder(T, assets) {
  const crystal = new T.OctahedronGeometry(1),
    stem = new T.CylinderGeometry(1, 1, 1, 9), cone = new T.CylinderGeometry(.56, 1, 1, 10),
    orb = new T.IcosahedronGeometry(1, 0);
  [crystal, stem, cone, orb].forEach(g => assets.add(g));
  const lit = new T.MeshLambertMaterial({ vertexColors: true });
  const bright = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  assets.add(lit); assets.add(bright);
  const matrix = new T.Matrix4(), orientation = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  const vector = new T.Vector3(), color = new T.Color(), euler = new T.Euler();
  return () => {
    const xyz = [], rgb = [], normals = [], indices = [];
    function part(shape, tint, centre, scale, angle) {
      if (angle && angle.isQuaternion) orientation.copy(angle);
      else orientation.setFromEuler(euler.set(0, 0, angle || 0));
      matrix.compose(vector.fromArray(centre), orientation, new T.Vector3(...scale));
      const data = shape.attributes, offset = xyz.length / 3;
      const normalMatrix = new T.Matrix3().getNormalMatrix(matrix);
      color.setHex(tint).convertSRGBToLinear();
      for (let i = 0; i < data.position.count; i++) {
        vector.fromBufferAttribute(data.position, i).applyMatrix4(matrix);
        xyz.push(vector.x, vector.y, vector.z);
        vector.fromBufferAttribute(data.normal, i).applyNormalMatrix(normalMatrix);
        normals.push(vector.x, vector.y, vector.z);
        rgb.push(color.r, color.g, color.b);
      }
      if (shape.index) for (const index of shape.index.array) indices.push(index + offset);
      else for (let i = 0; i < data.position.count; i++) indices.push(i + offset);
    }
    function link(tint, a, b, radius) {
      const dir = new T.Vector3().fromArray(b).sub(vector.fromArray(a)), length = dir.length();
      const centre = a.map((n, i) => (n + b[i]) / 2);
      part(stem, tint, centre, [radius, length + .025, radius], orientation.setFromUnitVectors(up, dir.normalize()));
    }
    function mesh(name, luminous = false) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
      g.setIndex(indices);
      assets.add(g);
      const object = new T.Mesh(g, luminous ? bright : lit);
      object.name = name;
      return object;
    }
    return { part, link, mesh, crystal, stem, cone, orb };
  };
}

function arch(T, batch, hAt, index, obstacles) {
  const root = new T.Group(), [x, z] = L.bells[index], y = hAt(x, z);
  const prev = L.route[index + 1], next = L.route[index + 3];
  const angle = Math.atan2(next[0] - prev[0], next[1] - prev[1]);
  root.rotation.y = angle;
  root.position.set(x, y, z);
  root.name = 'ValleyArch' + index;
  const wood = batch(), thread = batch(), chimes = batch();
  const pole = 6.4;
  for (const side of [-1, 1]) {
    const u = side * pole, wx = x + Math.cos(angle) * u, wz = z - Math.sin(angle) * u;
    const floor = hAt(wx, wz) - y;
    obstacles.push({ x: wx, z: wz, r: .65, top: y + 10, active: false });
    // Rough cedar uprights with exposed roots, branch stubs and lashings.
    const trunk = [[u, floor - .7, 0], [u + .08, 2.4, .1], [u - .17, 5.2, -.09],
      [u + .03, 7.35, 0], [u + side * .14, 9.1, 0], [u + side * .34, 10.36, .12]];
    for (let k = 1; k < trunk.length; k++) {
      const r = .55 - k * .055;
      wood.link(k % 2 ? 0x7f4b39 : 0x754533, trunk[k - 1], trunk[k], r);
      wood.part(wood.orb, bark, trunk[k], [r * 1.17, .45, r * 1.12]);
      wood.link(0x9d5a39, trunk[k - 1].map((c, i) => i === 2 ? c - r + .02 : c),
        trunk[k].map((c, i) => i === 2 ? c - r + .02 : c), .033);
    }
    wood.link(bark, [u, 5.95, 0], [side * 5.54, 7.74, -.12], .24);
    wood.link(0x95513a, [side * 5.54, 7.74, -.12], [side * 4.12, 9.71, 0], .2);
    wood.link(bark, [u, 7.4, 0], [side * 7.39, 8.53, -.36], .16);
    wood.link(bark, [side * 5.6, 7.7, 0], [side * 4.98, 7.97, -.5], .105);
    const top = [[0, 10.86, 0], [side * 2.7, 10.5, .15], [side * 5.7, 9.31, .06], [side * 8.38, 8.47, -.04]];
    for (let k = 0; k < 3; k++) {
      wood.link(k === 1 ? 0x8c543c : 0x733d30, top[k], top[k + 1], .37 - k * .04);
      wood.part(wood.orb, 0x84543c, top[k], [.45, .41, .42]);
    }
    for (let k = 0; k < 4; k++) {
      wood.part(wood.stem, 0xb78247, [u + side * .12, 8.83 + k * .14, 0], [.45, .108, .43], side * .07);
      wood.link(bark, [u, floor + 1.2, 0], [u + side * Math.sin(k * 2.4) * 1.2, floor - .18, Math.cos(k * 2.4)], .18);
    }
    // Wild poppies and worn stones around each foot of the arch.
    for (let k = 0; k < 21; k++) {
      const px = u + side * (.4 + Math.sin(k * 2.4) * 2.45), pz = Math.cos(k * 1.7) * 1.8;
      const py = hAt(x + Math.cos(angle) * px + Math.sin(angle) * pz, z - Math.sin(angle) * px + Math.cos(angle) * pz) - y;
      if (k % 4 === 0) {
        wood.part(wood.orb, k % 8 ? 0x947466 : 0x614d51, [px, py, pz], [1, .7, .85], .14 * k);
      } else {
        const height = .55 + .38 * Math.sin(k * 4.9);
        wood.link(0x718642, [px, py - .1, pz], [px - .15, py + height, pz], .025);
        wood.part(wood.cone, k % 2 ? coral : 0xf18a36, [px - .15, py + height, pz], [.19, .23, .19], 2.9);
      }
    }
  }
  chimes.link(0xbe7938, [-2.7, -.94, 0], [2.7, -.94, 0], .1);
  for (let k = -1; k <= 1; k++) {
    const px = k * 1.93, bottom = k ? -4.18 : -4.95;
    chimes.link(0x75412b, [px, -.35, 0], [px, bottom - 1.26, 0], .054);
    const top = -1.42;
    chimes.link(0xe4a04a, [px, top, 0], [px, bottom, 0], .36);
    chimes.link(0xffc767, [px + .14, top, -.31], [px + .14, bottom, -.31], .055);
    for (const yy of [top, top - .24, bottom, bottom + .24]) {
      chimes.part(chimes.stem, 0x693b29, [px, yy, 0], [.38, .13, .38]);
      thread.part(thread.stem, amber, [px, 10.8 + yy + .068, 0], [.386, .045, .386]);
    }
    chimes.part(chimes.crystal, 0xffc465, [px, bottom - 1.3, 0], [.42, .62, .32]);
    chimes.part(chimes.orb, cream, [px, bottom - .76, 0], [.13, .13, .13]);
  }
  const bells = chimes.mesh('ValleyBells');
  bells.position.y = 10.8;
  const glint = thread.mesh('BellRims', true);
  glint.position.y = -10.8;
  bells.add(glint);
  root.add(wood.mesh('Cedar'), bells);
  return { root, bells, swing: 0 };
}

function meadow(batch, hAt) {
  const lights = batch(), stems = batch();
  for (let i = 0; i < 21; i++) {
    if (i >= 9 && i <= 15) continue; // Leave an open approach for the family.
    const a = TAU * i / 21, r = 11 + 1.3 * Math.cos(a * 5);
    const x = L.home[0] + r * Math.sin(a), z = L.home[1] + r * Math.cos(a), y = hAt(x, z);
    const high = 1.2 + 1.1 * (1 - Math.cos(a));
    stems.link(0x927c42, [x, y - .3, z], [x, y + high, z], .055);
    const radius = .32 + .16 * (1 - Math.cos(a));
    lights.part(lights.orb, i % 2 ? cream : amber, [x, y + high, z], [radius, radius * 1.35, radius]);
    for (const sign of [-1, 1]) {
      stems.part(stems.cone, 0x974332, [x, y + high + sign * radius, z], [radius * .82, .25, radius * .82]);
      stems.part(stems.orb, 0x759355, [x + sign * .3, y + .56, z], [.25, .6, .22], sign * -.9);
    }
  }
  return [stems.mesh('ValleyMeadow'), lights.mesh('ValleyLanterns', true)];
}

function dust(T, size, assets) {
  const geometry = new T.BufferGeometry(), rgb = [], positions = new Float32Array(3 * size);
  for (let i = 0; i < size; i++) rgb.push(1, i % 2 ? .6 : .37, i % 2 ? .08 : .016);
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  const pixels = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const u = (i / 4 % 32 - 15.5) / 16, v = (Math.floor(i / 128) - 15.5) / 16;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
    pixels[i + 3] = 255 * Math.max(0, 1 - Math.hypot(u, v)) ** 3;
  }
  const map = new T.DataTexture(pixels, 32, 32, T.RGBAFormat);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const material = new T.PointsMaterial({ size: .62, map, vertexColors: true,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  // A bug passing directly in front of the lens should still look like a
  // pinpoint of light. Cap the projected diameter after depth attenuation.
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>',
      'gl_PointSize = min(gl_PointSize, 25.);\n#include <fog_vertex>');
  };
  assets.add(geometry); assets.add(map); assets.add(material);
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  points.name = 'ValleyFireflies';
  return points;
}

export function createValleyArt(T, parent, hAt) {
  const assets = new Set(), batch = batchBuilder(T, assets), obstacles = [];
  const arches = L.bells.map((_, i) => arch(T, batch, hAt, i, obstacles));
  const field = meadow(batch, hAt), sparks = dust(T, 120, assets);
  const notes = tones.map((tone, i) => {
    const b = batch();
    b.part(b.orb, tone, [-.35, -.55, 0], [.57, .41, .32], .34);
    b.link(cream, [0, -.54, 0], [0, 1.16, 0], .112);
    b.part(b.orb, tone, [.34, .84, 0], [.21, .66, .16], .92);
    const obj = b.mesh('ValleyNote' + i, true);
    parent.add(obj);
    return obj;
  });
  const ring = new T.RingGeometry(.946, 1, 48);
  ring.rotateX(-Math.PI / 2);
  assets.add(ring);
  const waves = Array.from({ length: 4 }, () => {
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false, transparent: true, depthWrite: false });
    const circle = new T.Mesh(ring, material);
    circle.name = 'ValleyEcho';
    assets.add(material);
    parent.add(circle);
    return circle;
  });
  const shadowGeo = new T.CircleGeometry(1, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new T.MeshBasicMaterial({ color: 0x291e33, transparent: true, opacity: .21, depthWrite: false });
  assets.add(shadowGeo); assets.add(shadowMat);
  const shadows = Array.from({ length: 4 }, (_, i) => {
    const shadow = new T.Mesh(shadowGeo, shadowMat);
    shadow.scale.set(i ? 1.07 : .62, 1, i ? 2 : 1.2);
    parent.add(shadow);
    return shadow;
  });
  parent.add(...arches.map(a => a.root), ...field, sparks);
  let cursor = 0;
  function reset(active) {
    obstacles.forEach(o => { o.active = active; });
    waves.forEach(w => { w.visible = false; });
    arches.forEach(a => { a.swing = 0; });
  }
  function signal(cue, x, z, note) {
    const wave = waves[cursor++ % waves.length];
    wave.visible = true;
    const high = cue === 'bell' || (cue === 'echo' && x === L.bells[note][0] && z === L.bells[note][1]);
    if (high) arches[note].swing = 2.6;
    wave.material.color.setHex(cue === 'call' ? cream : tones[note]).convertSRGBToLinear();
    wave.position.set(x, hAt(x, z) + (high ? 6.1 : cue === 'foal' || cue === 'echo' ? 2.65 : 3.5), z);
    wave.userData.age = 0;
    wave.scale.setScalar(.2);
  }
  function update(dt, s, actors) {
    const t = s.elapsed, finish = s.stage === 'reunion' || s.stage === 'complete';
    const close = (s.stage === 'trust' && s.calm > 0 && Math.hypot(s.player.x - s.foal.x, s.player.z - s.foal.z) < 8) || finish;
    const singing = s.stage === 'song', travelling = s.stage === 'bells';
    const current = travelling ? s.bellIndex : -1;
    arches.forEach((a, i) => {
      a.root.visible = i === current || Math.hypot(s.player.x - a.root.position.x, s.player.z - a.root.position.z) < 82;
      a.swing = Math.max(0, a.swing - dt);
      a.bells.rotation.z = .035 * Math.sin(t * 2 + i) + .09 * a.swing * Math.sin(a.swing * 8);
    });
    field.forEach(obj => { obj.visible = singing || finish || current >= 2; });
    waves.forEach(w => {
      if (!w.visible) return;
      const age = w.userData.age += dt;
      w.scale.setScalar(.4 + age * 4.3);
      w.material.opacity = Math.max(0, 1 - age / 1.65);
      w.visible = age < 1.65;
    });
    shadows.forEach((shadow, i) => {
      const actor = actors[i];
      shadow.visible = actor.visible;
      if (!shadow.visible) return;
      shadow.position.copy(actor.position);
      shadow.position.y += .085;
      shadow.quaternion.copy(actor.quaternion);
    });
    notes.forEach((obj, i) => {
      obj.visible = singing ? (i < s.noteIndex || i === s.noteIndex && s.listening)
        : current === i || (i === 0 && s.stage === 'trust' && !close);
      if (!obj.visible) return;
      let size = .9;
      if (singing) {
        // Set the notes across the camera-facing side of the foal so
        // two tones never overlap when arriving from another direction.
        const yaw = Math.atan2(s.player.x - s.foal.x, s.player.z - s.foal.z);
        obj.position.set(s.foal.x + Math.cos(yaw) * (i - 1) * 1.65,
          actors[0].position.y + 4.45 + .22 * i, s.foal.z - Math.sin(yaw) * (i - 1) * 1.65);
        size = i === s.noteIndex ? .86 : .62;
      } else if (travelling) {
        obj.position.copy(arches[i].root.position);
        obj.position.y += 12.35;
        size = 1.18;
      } else {
        obj.position.copy(actors[0].position);
        obj.position.y += 3.9;
        size = .7 + .25 * s.calm;
      }
      obj.position.y += .21 * Math.sin(t * 2.2 + i);
      obj.rotation.y = Math.atan2(s.player.x - obj.position.x, s.player.z - obj.position.z);
      obj.scale.setScalar(size * (1 + .08 * Math.sin(t * 4)));
    });
    const pos = sparks.geometry.attributes.position;
    const end = travelling ? L.bells[current] || L.home : [s.foal.x, s.foal.z];
    const start = [s.player.x, s.player.z];
    const goalY = hAt(...end), baseY = hAt(...start);
    const count = close && !finish ? 48 : s.stage === 'echo' ? 64 : pos.count;
    sparks.material.size = close ? .45 : .66;
    sparks.geometry.setDrawRange(0, count);
    for (let i = 0; i < count; i++) {
      const k = i / count, phase = i * 2.398 + t * .44, u = (k * 3.17 + t * .23) % 1;
      if (!close && !singing && i < 60 && s.stage !== 'echo') {
        const x = mix(start[0], end[0], u), z = mix(start[1], end[1], u);
        const side = Math.sin(phase) * .8;
        pos.setXYZ(i, x + side, mix(baseY, goalY, u) + 1.1 + .65 * Math.cos(phase) + Math.sin(u * Math.PI) * .7, z + Math.cos(phase));
      } else {
        const radius = finish ? 4 + 12 * k : close || singing ? 2.5 + k * 6 : 1 + k * 3.65;
        const lift = finish ? 1 + u * 10 : close ? .8 + .6 * u : travelling ? 1 + 6 * u : .5 + 2.8 * u;
        pos.setXYZ(i, end[0] + radius * Math.cos(phase), goalY + lift + .45 * Math.sin(t + i), end[1] + radius * Math.sin(phase));
      }
    }
    pos.needsUpdate = true;
  }
  return { obstacles, cameraObstacles: obstacles, signal, reset, update, dispose: () => assets.forEach(asset => asset.dispose()) };
}
