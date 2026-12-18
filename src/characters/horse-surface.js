// The two index ranges share the same skin, animation and normals. On distant
// animals the renderer can skip fine silhouette loops and individual flyaways.
export function horseSurface(T, skeleton, role, coat) {
  const pos = [], color = [], joints = [], weights = [], motion = [], near = [], far = [];
  const bones = Object.fromEntries(skeleton.bones.map((bone, index) => [bone.name, index]));
  const rgb = hex => new T.Color(hex).convertSRGBToLinear();
  function point(p, c, influences, effect = [0, 0, 0, 0]) {
    const id = pos.length / 3;
    pos.push(p.x, p.y, p.z);
    color.push(c.r, c.g, c.b);
    motion.push(...effect);
    for (let k = 0; k < 4; k++) {
      joints.push(influences[k]?.[0] ?? 0);
      weights.push(influences[k]?.[1] ?? 0);
    }
    return id;
  }
  function bridge(a, b, indices = near) {
    for (let i = 0; i < a.length; i++) {
      const k = (i + 1) % a.length;
      indices.push(a[i], a[k], b[i], b[i], a[k], b[k]);
    }
  }
  function join(rings, step = 2, sides = 2) {
    for (let i = 1; i < rings.length; i++) bridge(rings[i - 1], rings[i]);
    if (!step) return;
    let last;
    for (let i = 0; i < rings.length; i++) {
      if (i % step && i !== rings.length - 1) continue;
      const row = rings[i].filter((_, j) => j % sides === 0);
      if (last) bridge(last, row, far);
      last = row;
    }
  }
  function finish() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    g.setAttribute('motion', new T.Float32BufferAttribute(motion, 4));
    // Compute normals on the detailed surface alone. Including the lower
    // resolution range would bias the lighting at every shared vertex.
    g.setIndex(near);
    g.computeVertexNormals();
    g.setIndex(near.concat(far));
    g.userData.nearCount = near.length;
    g.userData.farCount = far.length;
    g.setDrawRange(0, near.length);
    return g;
  }
  return { T, bones, rgb, point, near, far, join, bridge, finish, main: rgb(coat),
    hero: role === 'hero', foal: role === 'foal' };
}

export const clamp = t => Math.max(0, Math.min(1, t));
export const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));

// Adjacent knots of the same chain, expressed in bind space.
export function between(chain, t) {
  const f = clamp(t / (chain.length - 1)) * (chain.length - 1);
  const a = Math.min(chain.length - 2, Math.floor(f));
  return [[chain[a], 1 - (f - a)], [chain[a + 1], f - a]];
}

function averageWeights(a, b, fraction = .5) {
  const sum = new Map();
  for (const [weights, factor] of [[a, 1 - fraction], [b, fraction]]) {
    for (const [joint, weight] of weights) sum.set(joint, (sum.get(joint) || 0) + factor * weight);
  }
  const out = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = out.reduce((s, entry) => s + entry[1], 0);
  for (const entry of out) entry[1] /= total;
  return out;
}

// Weld the CC0 limbs and barrel across the flat-shaded source triangles. Keep
// the hoof break hard, extend the open crest under the mane and seal the dock.
export function buildBody(surface, parts) {
  const { T, point, bones, far, near, main, hero, foal, rgb } = surface;
  const vertices = [], faces = [], welded = new Map();
  const vertex = (p, skin, hoof = false) => {
    const index = vertices.length;
    vertices.push({ p, skin, hoof, neighbours: [] });
    return index;
  };
  for (const part of parts) {
    if (!['Main', 'Hooves'].includes(part.material.name)) continue;
    const { index, attributes: a } = part.geometry;
    const hoof = part.material.name === 'Hooves';
    for (let i = 0; i < index.count; i += 3) {
      const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (ids.some(j => a.position.getZ(j) > 2.4)) continue;
      faces.push(ids.map(j => {
        const p = new T.Vector3().fromBufferAttribute(a.position, j);
        const key = [hoof, Math.round(p.x * 1e4), Math.round(p.y * 1e4), Math.round(p.z * 1e4)].join('/');
        if (!welded.has(key)) {
          const skin = [];
          for (let k = j * 4; k < j * 4 + 4; k++) {
            if (a.skinWeight.array[k]) skin.push([a.skinIndex.array[k], a.skinWeight.array[k]]);
          }
          welded.set(key, vertex(p, skin, hoof));
        }
        return welded.get(key);
      }));
    }
  }
  // The cut follows complete native loops. The raised poll sits within the
  // new cheek volume even at the full extension of the grazing clip.
  const dock = vertex(new T.Vector3(0, 3.23, -1.78), [[bones.Tail1, .6], [bones.Back, .4]]);
  const throat = vertex(new T.Vector3(0, 4.045, 2.605), [[bones.Neck3, .32], [bones.Head, .68]]);
  for (const side of [-1, 1]) {
    const select = filter => vertices.map((v, i) => filter(v.p) ? i : -1).filter(i => i >= 0);
    const crest = select(p => p.z < 2.25 && side * p.x > .17 && p.x * side < .23 && p.y > 3.6 && p.z > 1.28);
    crest.sort((a, b) => vertices[a].p.z - vertices[b].p.z);
    let last = select(p => Math.abs(p.x) < .001 && p.y > 3.64 && p.z > 1.17)[0];
    const midline = [];
    for (const id of crest) {
      const { p, skin } = vertices[id];
      let middle = vertices.findIndex(v => v.p.x === 0 && v.p.z === p.z);
      if (middle < 0) middle = vertex(new T.Vector3(0, p.y + .12, p.z), skin);
      midline.push(middle);
    }
    const add = (a, b, c) => faces.push(side > 0 ? [a, b, c] : [b, a, c]);
    crest.forEach((id, i) => {
      if (i) add(crest[i - 1], last, id);
      add(id, last, midline[i]);
      last = midline[i];
    });
    const rim = select(p => p.x * side > -.0001 && p.z > 2.21 && p.y > 3.4 && p.x * side > .001);
    rim.sort((a, b) => vertices[a].p.y - vertices[b].p.y);
    let j = select(p => Math.abs(p.x) < .001 && p.z > 2.37 && p.y < 3.6)[0];
    for (const id of [...rim, last]) {
      add(j, id, throat);
      j = id;
    }
    const root = select(p => p.x * side >= -.0001 && p.z < -1.6 && p.z > -1.74 && p.y > 3.09 && p.x * side < .15);
    root.sort((a, b) => vertices[a].p.y - vertices[b].p.y);
    const top = select(p => Math.abs(p.x) < .001 && p.z < -1.58 && p.y > 3.33)[0];
    root.push(top);
    for (let i = 1; i < root.length; i++) add(root[i], root[i - 1], dock);
  }

  // The neck arches from the withers and tapers at the poll. Slightly fuller
  // shoulders/haunches keep the slender lower legs readable at game distance.
  for (const { p } of vertices) {
    const { x, y, z } = p;
    const neck = smooth((y - 2.75) / .95) * smooth((z - .74) / 1.05) * smooth((2.42 - z) / .35);
    const muscle = smooth((y - 1.25) / .95) * smooth((3.65 - y) / .6) * smooth((Math.abs(z) - .55) / .6);
    const shoulder = Math.exp(-(((z - 1.24 + (y - 2.67) * .46) / .39) ** 2 + ((y - 2.65) / .666) ** 2));
    const chest = Math.exp(-(((z - 1.84) / .56) ** 2 + ((y - 2.63) / .52) ** 2));
    p.x *= 1 + .13 * neck + .06 * muscle + .25 * shoulder;
    // Gluteal dome, hollow behind the elbow and tuck of the lower flank.
    const hip = Math.exp(-((z + 1.22) ** 2 / .32 + (y - 2.85) ** 2 / .29));
    const girth = Math.exp(-((z - .72) ** 2 / .10 + (y - 2.48) ** 2 / .23));
    p.x *= 1 + .13 * hip - .065 * girth;
    // A foal has less mass over the shoulder and a shallower barrel.
    // Keep the carpus, hock, hoof plane and the neck seam on the source rig.
    if (foal) {
      const barrel = smooth((y-1.6)/.54) * smooth((3.38-y)/.56) * smooth((2.05-Math.abs(z))/.68);
      p.x *= 1 - .12 * barrel;
      p.y += .13 * barrel * smooth((2.75-y)/.58);
    }
    p.y += .062 * hip + .065 * Math.exp(-((z + .65) ** 2 / .28 + (y - 2.08) ** 2 / .08));
    p.z += .14 * chest;
    p.x *= 1 - .16 * smooth((z - 2.065) / .31);
    p.y += .14 * neck;
    p.z -= .085 * neck;
    if (y < 1.65) p.x += Math.sign(x) * .09 * (Math.abs(x) - .42);
  }
  const edges = new Map();
  const key = (i, j) => Math.min(i, j) * 65536 + Math.max(i, j);
  for (const [a, b, c] of faces) {
    for (const [i, j, opposite] of [[a,b,c], [b,c,a], [c,a,b]]) {
      const id = key(i, j);
      if (edges.has(id)) edges.get(id).other = opposite;
      else {
        edges.set(id, { i, j, opposite });
        vertices[i].neighbours.push(j);
        vertices[j].neighbours.push(i);
      }
    }
  }
  // Loop edge stencil. Joint weights are averaged then trimmed to four slots.
  for (const edge of edges.values()) {
    const { i, j, opposite, other } = edge;
    const a = vertices[i], b = vertices[j];
    const p = a.p.clone().lerp(b.p, .5);
    if (a.hoof || p.y < 1.36) continue;
    if (other != null) p.multiplyScalar(.75)
      .addScaledVector(vertices[opposite].p, .125).addScaledVector(vertices[other].p, .125);
    edge.mid = vertex(p, averageWeights(a.skin, b.skin));
  }
  const seal = rgb(foal ? 0x7d4830 : 0x292221), horn = rgb(foal ? 0x674539 : 0x372c32);
  const stripe = rgb(0x171411);
  const paint = p => {
    const belly = smooth((2.7 - p.y) / .62) * smooth((p.y - 1.6) / .55);
    const { x, y, z } = p;
    const plane = (u, v) => Math.exp(-(u*u + v*v));
    const shoulder = plane((z - 1.24 + (y - 2.69) * .46) / .28, (y - 2.65) / .67);
    const chest = plane((z - 1.09 + (y - 2.9) * .46) / .18, (y - 2.32) / .44);
    const neck = plane((z - 1.42 - (y - 3.38) * .56) / .24, (y - 3.57) / .74);
    const throat = plane((z - 2.30) / .305, (y - 3.95) / .42);
    const thigh = plane((z + 1.37 + .33*(y-2.65)) / .366, (y - 2.66) / .74);
    const a = 1.02 + .31 * shoulder - .37 * chest + .22 * thigh + .19 * neck - .35 * throat;
    const light = a * (.98 + .032 * Math.sin(4.1 * y - 2.9 * z + x));
    const underside = smooth((.37 - Math.abs(p.x)) / .25) * smooth((2.77 - y) / .44);
    const c = main.clone().multiplyScalar(light * (1 - .42 * belly) * (1 - .39 * underside));
    const leg = smooth(((p.z > 0 ? 1.88 : 1.96) + .13 * Math.sin(p.z * 5 + p.x) - p.y) / .95);
    return c.lerp(seal, leg * (foal ? .57 : 1));
  };
  for (const v of vertices) {
    const p = v.p.clone(), n = v.neighbours.length;
    if (n && p.y > 1.44) {
      p.multiplyScalar(.79);
      for (const i of v.neighbours) p.addScaledVector(vertices[i].p, .21 / n);
    }
    v.at = p;
    v.ink = v.hoof ? horn.clone().multiplyScalar(.75 + 3.2 * p.y) : paint(p);
    v.id = point(p, v.ink, v.skin);
  }
  // Slice top-facing triangles at both margins of the dorsal stripe. Sharing
  // the cut vertices avoids a decal, gaps in the skin or z fighting in motion.
  const cuts = new Map();
  const margin = v => Math.max(Math.abs(v.at.x) - .077 - .022 * v.at.z,
    v.at.z - 1.33, -1.72 - v.at.z, 3.19 - v.at.y);
  const inside = v => margin(v) <= 0;
  function cut(a, b, dark) {
    const id = key(a.id, b.id) * 2 + +dark;
    if (cuts.has(id)) return cuts.get(id);
    const f = margin(a) / (margin(a) - margin(b));
    const p = a.at.clone().lerp(b.at, f);
    const result = point(p, dark ? stripe : paint(p), averageWeights(a.skin, b.skin, f));
    cuts.set(id, result);
    return result;
  }
  function tri(a, b, c) {
    const vs = [vertices[a], vertices[b], vertices[c]];
    if (!hero || !vs.some(inside)) {
      near.push(a, b, c);
      return;
    }
    for (const dark of [false, true]) {
      const poly = [];
      for (let j = 0; j < 3; j++) {
        const v = vs[j], w = vs[(j + 1) % 3];
        if (inside(v) === dark) {
          if (dark) v.dark ??= point(v.at, stripe, v.skin);
          poly.push(dark ? v.dark : v.id);
        }
        if (inside(v) !== inside(w)) poly.push(cut(v, w, dark));
      }
      for (let i = 2; i < poly.length; i++) near.push(poly[0], poly[i - 1], poly[i]);
    }
  }
  for (const face of faces) {
    far.push(...face);
    const mids = face.map((a, i) => edges.get(key(a, face[(i + 1) % 3])).mid);
    if (mids.every(i => i != null)) {
      for (let i = 0; i < 3; i++) tri(face[i], mids[i], mids[(i + 2) % 3]);
      tri(...mids);
    } else {
      // Split transitional triangles along precisely the edges that were refined.
      const k = mids.findIndex(i => i != null);
      if (k < 0) { tri(...face); continue; }
      const j = (k + 1) % 3, l = (k + 2) % 3;
      if (mids[l] != null) {
        tri(face[k], mids[k], mids[l]); tri(mids[l], mids[k], face[l]);
      } else tri(face[k], mids[k], face[l]);
      if (mids[j] != null) {
        tri(mids[k], face[j], mids[j]); tri(mids[k], mids[j], face[l]);
      } else tri(mids[k], face[j], face[l]);
    }
  }
}
