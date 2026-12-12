import { between, smooth } from './horse-surface.js';

// Tapered, elliptical sections along a Catmull–Rom spine. Each lock carries
// its own root-to-tip colour, weight on the source rig and wind response.
// This is opaque, fully skinned geometry even when seen from underneath.
export function buildHair(surface) {
  const { T, bones, rgb, point, join, foal, hero } = surface;
  const dark = rgb(foal ? 0x67331e : 0x191521);
  const mid = rgb(foal ? 0x985230 : 0x2a2330);
  const glint = rgb(foal ? 0xc0773a : 0x453850);
  const ink = rgb(foal ? 0x773923 : 0x241c1a);
  const neck = [bones.Torso3, bones.Neck1, bones.Neck2, bones.Neck3, bones.Head];
  const tail = Array.from({ length: 7 }, (_, i) => bones['Tail' + (i + 1)]);
  const head = [[bones.Head, 1]];
  function lock(knots, type, phase, { fine = false, flat = .7, sides = fine ? 4 : 6, density = 2 } = {}) {
    const curve = new T.CatmullRomCurve3(knots.map(k => new T.Vector3(...k.slice(0, 3))));
    const steps = (knots.length - 1) * density;
    const rings = [];
    let side = new T.Vector3(1,0,0);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, f = i / density, k = Math.min(Math.floor(f), knots.length - 2);
      const mix = j => knots[k][j] + (knots[k+1][j] - knots[k][j]) * (f - k);
      const centre = curve.getPoint(t), axis = curve.getTangent(t);
      const out = new T.Vector3().crossVectors(axis, side).normalize();
      side = new T.Vector3().crossVectors(out, axis).normalize();
      const w = mix(3);
      const skin = type === 'bang' ? head : between(type === 'tail' ? tail : neck, mix(4));
      const ripple = t * t * (type === 'tail' ? 1 : type === 'bang' ? .26 : .64);
      const ring = [];
      for (let j = 0; j < sides; j++) {
        const a = j * Math.PI * 2 / sides + Math.sin(phase + 2.4 * t) * .42;
        const p = centre.clone().addScaledVector(side, w * Math.cos(a)).addScaledVector(out, w * flat * Math.sin(a));
        const c = j === 0 || j === sides / 2 ? ink : j === 1 ? glint : j % 2 ? dark : mid;
        const color = c === ink ? ink : c.clone().multiplyScalar((.72 + .4 * Math.sin(t * Math.PI)) * (fine ? 1.24 : 1));
        ring.push(point(p, color, skin, [ripple, phase + t * 5, type === 'bang' ? .27 : 1, 1]));
      }
      rings.push(ring);
    }
    join(rings, fine ? 0 : 2, sides >= 6 ? 2 : 1);
  }

  // The hero's long, swept forelock passes on the nasal side of the left
  // eye. Offsetting each tip leaves a legible gap at the brow in profile.
  const bang = (knots, phase, options) => lock(knots, 'bang', phase, options);
  bang([[0,4.435,2.4,.09],[-.045,4.562,2.599,.148],[.014,4.55,2.804,.139],
    [.099,4.437,2.953,.119],[.131,4.304,3.04,.086],[.106,4.184,3.09,.064],
    [.177,4.067,3.137,.046],[.219,3.982,3.162,.018],[.19,3.913,3.176,.002]], .1, { sides: 8 });
  bang([[-.034,4.47,2.51,.051],[-.121,4.533,2.72,.092],[-.086,4.463,2.909,.09],
    [.01,4.365,3.045,.073],[.031,4.247,3.106,.054],[-.026,4.149,3.111,.036],
    [-.021,4.04,3.162,.002]], 1.7);
  bang([[.056,4.493,2.52,.04],[.099,4.565,2.754,.069],[.195,4.424,2.878,.052],
    [.249,4.343,2.924,.024],[.318,4.32,2.855,.002]], 2.4);
  if (hero || foal) {
    bang([[.032,4.53,2.69,.019],[.095,4.523,2.905,.03],[.158,4.407,3.043,.029],
      [.141,4.305,3.13,.027],[.175,4.218,3.165,.019],[.206,4.145,3.137,.002]], 3.8, { fine:true });
    bang([[-.031,4.53,2.68,.016],[-.076,4.518,2.948,.029],[-.129,4.405,3.062,.018],
      [-.156,4.343,3.127,.011],[-.157,4.379,3.186,.002]], 5.3, { fine:true });
  }

  // A continuous undercoat follows the crest even during a deep head dip.
  const body = [
    [0,4.446,2.535,.095,4],[0,4.517,2.31,.153,3.62],[.012,4.484,2.115,.183,3.18],
    [0,4.36,1.793,.211,2.68],[.018,4.125,1.56,.226,2.26],
    [0,3.906,1.286,.211,1.95],[.022,3.707,.98,.14,1.34],[.083,3.52,.699,.005,.63],
  ];
  lock(body, 'mane', .9, {sides:8,flat:1.04});
  // Every section follows the curvature of the animated neck. At a bow,
  // the free ends lie along the withers instead of pointing into the air.
  for (let i = 0; i < (foal ? 6 : 9); i++) {
    const start = .25 + i * .51;
    const length = (foal ? 1.89 : 3.18) + .42 * Math.cos(i * 2.7);
    const spread = (i % 2 ? 1 : -1) * (.135 + (i % 3) * .047);
    const wave = .046 * Math.sin(i * 3.6);
    const knots = [0,.16,.35,.55,.72,.88,1].map((t,j) => {
      const along = Math.min(7.7, start + t * length);
      const k = Math.min(6, Math.floor(along)), f = along - k;
      const [,y,z,,bind] = body[k].map((x,d) => x + (body[k+1][d]-x)*f);
      const lift = (.122 + .071 * Math.sin(t * 7.6 + i) + .042 * Math.sin(i * 2.3))
        * (foal ? .81 : 1) - .053 * t * t;
      const radius = [.038,.094,.111,.09,.055,.025,.002][j];
      return [spread*(.43 + .82*Math.sin(t*2.15)) + .074*Math.sin(5.1*t+i),
        y + lift + wave*t, z - .17*t, radius, Math.max(.25, bind)];
    });
    lock(knots,'mane',i*1.94,{flat:1.04, fine:i % 3 !== 0});
    if (i % 2 === 0) lock(knots.map(([x,y,z,r,b],j) => [x*.7, y + .068 + .008*j, z-.04, r*.21, b]),
      'mane', i * 1.94 + .24, {fine:true,sides:4});
  }

  // The dock is fixed to Tail1, the switch extends past Tail7 in an S curve.
  // A thick centre plus staggered strands keeps the tail full from behind.
  const spine = [
    [3.196,-1.546,.095,0],[3.261,-1.789,.173,.81],[3.169,-2.047,.209,1.6],
    [2.905,-2.211,.219,2.35],[2.584,-2.257,.225,3.28],[2.24,-2.244,.219,4.32],
    [1.854,-2.192,.21,5.2],[1.505,-2.174,.183,6],[1.165,-2.238,.131,6],
    [.909,-2.378,.086,6],[.81,-2.571,.036,6],[.87,-2.695,.002,6],
  ];
  for (let i = -1; i < 7; i++) {
    const phase = i * Math.PI * 2 / 7;
    const knots = spine.map(([y,z,r,b], j) => {
      const t = j / (spine.length - 1);
      const flare = i < 0 ? 0 : smooth(t * 3.9) * (.146 + .072 * Math.sin(t * 4 + phase));
      const twist = phase + 1.77*t + .36 * Math.sin(6.7 * t);
      const x = Math.sin(t * 5.3) * .061 + flare * Math.cos(twist);
      const dy = (i < 0 ? 0 : Math.cos(phase) * .32 * t*t) + (foal ? .73 * t*t : 0);
      const dz = flare * Math.sin(twist) + .21 * t*t * Math.sin(t * 7.3 + phase);
      return [x, y + dy, z + dz, r * (i < 0 ? 1.03 : .58 - .018 * i), b];
    });
    lock(knots, 'tail', phase, { sides:i < 0 ? 8 : 6, flat:.93, fine:i > 2, density:i < 0 ? 2 : 1 });
  }
}
