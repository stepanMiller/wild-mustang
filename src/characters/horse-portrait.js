import { between, clamp, smooth } from './horse-surface.js';

// Longitudinal stations in Head space. Each row describes the skull from
// poll to upper lip with a half-width, nasal bridge and lower jaw elevation.
// The nose contact used by valley-greeting lies at (0, 1.099, .062).
const profile = [
  [-.36, .014, -.067, -.083], [-.325, .12, .063, -.235], [-.24, .198, .16, -.351],
  [-.13, .263, .246, -.427], [0, .307, .31, -.48], [.125, .328, .352, -.489],
  [.23, .329, .365, -.442], [.31, .324, .356, -.403], [.385, .309, .328, -.335],
  [.45, .279, .284, -.27], [.52, .247, .242, -.222], [.62, .215, .211, -.193],
  [.735, .194, .192, -.178], [.82, .188, .178, -.179], [.9, .205, .168, -.215],
  [.98, .212, .152, -.244], [1.035, .188, .13, -.245], [1.084, .145, .092, -.211],
  [1.115, .101, .057, -.158], [1.13, .064, .022, -.111], [1.136, .02, -.018, -.068],
  [1.137, .001, -.042, -.044],
];

function sample(s) {
  let k = 1;
  while (k < profile.length - 1 && profile[k][0] < s) k++;
  const a = profile[k - 1], b = profile[k], f = clamp((s - a[0]) / (b[0] - a[0]));
  const w = a[1] + f * (b[1] - a[1]);
  const top = a[2] + f * (b[2] - a[2]), bottom = a[3] + f * (b[3] - a[3]);
  return { w, centre: (top + bottom) / 2, radius: (top - bottom) / 2 };
}

export function buildPortrait(surface, headMatrix) {
  const { T, point, join, near, bones, main, hero, foal, rgb } = surface;
  const skin = [[bones.Head, 1]];
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const local = (x, s, h) => v(-x, s, h).applyMatrix4(headMatrix);
  const inverse = headMatrix.clone().invert();
  const width = (s, h) => {
    const { w, centre, radius } = sample(s);
    return w * Math.sqrt(Math.max(0, 1 - ((h - centre) / radius) ** 2));
  };
  const n = 24;
  const muzzle = rgb(foal ? 0x995c41 : 0x4a3435);
  const coral = rgb(foal ? 0xb57140 : 0x863f29);
  const skull = profile.map(([s, w, top, bottom]) => {
    const row = [];
    for (let j = 0; j < n; j++) {
      const t = j * Math.PI * 2 / n, d = Math.cos(t);
      const h = bottom + (top - bottom) * (d + 1) / 2;
      const p = local(-w * Math.sin(t), s, h);
      const cheek = Math.exp(-(((s - .14) / .205) ** 2 + ((h + .18) / .213) ** 2));
      const jaw = Math.exp(-(((s-.16)/.27)**2+((h+.30+s*.15)/.068)**2));
      const bridge = Math.exp(-(((s-.52)/.3)**2+((h-.07)/.12)**2));
      const orbit = Math.exp(-(((s - .34) / .125) ** 2 + ((h - .176) / .143) ** 2));
      const honey = main.clone().lerp(coral, cheek * .42)
        .multiplyScalar((.84 + .16 * d + cheek * .27 + .15*jaw) * (1 - orbit * .70 - .14*bridge));
      honey.lerp(muzzle, smooth((s - .599 + Math.sin(d * 5) * .026) / .38));
      row.push(point(p, honey, skin));
    }
    return row;
  });
  join(skull, 2, 3);

  for (const sign of [-1, 1]) {
    // All eye details use one curved socket. Keeping the lid, iris and
    // catchlights on that surface stops the pupil floating in profile.
    const lash = rgb(0x241011), iris = rgb(0x622b12), pupil = rgb(0x100a0d);
    const eyeWidth = foal ? .086 : .078, eyeHeight = foal ? .055 : .047;
    function eyePoint(u, d, lift, ink) {
      const y = 4.139 + eyeHeight * d - .012 * u;
      const z = 2.92 + eyeWidth * (u + .126);
      const q = v(0, y, z).applyMatrix4(inverse);
      const x = width(q.y, q.z) + lift * .59;
      const closed = v(0, 4.12 - .015 * u + .003 * d, z).applyMatrix4(inverse);
      const dx = sign * (width(closed.y, closed.z) + .008 + lift * .1 - x);
      return point(v(sign * x, y, z), ink, skin, [dx, 4.12 - .015 * u + .003 * d - y, 0, -1]);
    }
    function disc(count, rows, place, distant) {
      const rings = rows.map(([rad, lift, pigment]) => {
        const ring = [];
        for (let i = 0; i < count; i++) {
          const t = i * Math.PI * 2 / count;
          const u = sign * Math.cos(t), d = Math.sin(t);
          ring.push(place(u * rad, d * rad, lift, typeof pigment === 'function' ? pigment(u, d) : pigment));
        }
        return ring;
      });
      join(rings, distant ? 2 : 0, 2);
    }
    // Tilting the upper lid and narrowing its corners gives a softer,
    // almond-shaped eye. The upper iris falls into the shadow of the lid.
    disc(20, [
      [1.26, -.022, main.clone().multiplyScalar(.53)],
      [1.13, .009, (u,d) => d > 0 ? lash : main.clone().multiplyScalar(.56)],
      [1, .023, lash], [.90, .031, rgb(0x180d12)],
      [.82, .035, (u,d) => iris.clone().multiplyScalar(d > 0 ? .25 : 1.1 - d * .85)],
      [.67, .044, (u,d) => iris.clone().multiplyScalar(d > .05 ? .21 : .79)],
      [.60, .046, pupil], [.31, .049, pupil], [.001, .05, pupil],
    ], (u,d,lift,ink) => eyePoint(u + .131 * (1 - Math.min(1, u*u + d*d)), d * (1 - .26 * u * u), lift, ink), true);
    for (const [u, d, r, ink] of [[.36,.355,.12,0xfff3d9], [-.286,.19,.047,0xffdfac]]) {
      disc(10, [[1,.054,rgb(ink)], [.002,.056,rgb(ink)]],
        (a,b,lift,c) => eyePoint(u + a * r, d + b * r, lift, c), r > .1);
    }
    // Small accent at the outer corner and a sweeping brow ridge.
    const brow = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, arch = Math.sin(t * Math.PI), z = 2.782 + .202 * t;
      const y = 4.234 + arch * .04 - .009 * t;
      brow.push([0,1,2].map(j => {
        const py = y + (j - 1) * (.023 * arch + .001);
        const q = v(0, py, z).applyMatrix4(inverse);
        const x = width(q.y, q.z) + (j === 1 ? .018 * arch : -.007);
        const c = main.clone().multiplyScalar(j === 0 ? .52 : j === 1 ? .73 : 1.02);
        return point(v(sign * x, py, z), c, skin);
      }));
    }
    for (let i = 1; i < brow.length; i++) {
      for (let j = 0; j < 2; j++) {
        const a = brow[i - 1], b = brow[i];
        near.push(a[j], a[j+1], b[j], b[j], a[j+1], b[j+1]);
      }
    }

    // Flared nostrils with a raised, copper-grey rim and a deep shaded fold.
    disc(16, [
      [1.29,-.019,muzzle], [1.12,.011,muzzle.clone().multiplyScalar(1.31)],
      [.92,.022,rgb(foal ? 0x88442c : 0x422329)], [.77,.015,rgb(0x24141a)],
      [.55,.01,rgb(0x170e15)], [.001,.008,rgb(0x170c13)],
    ], (u,d,lift,ink) => {
      const s = .992 + u * .052 - .016 * d;
      const h = .091 + .047 * d * (1 + u * .27) - u * .007;
      return point(local(sign * (width(s, h) + lift), s, h), ink, skin);
    }, false);

    // Parametric dark lip seam. End it in a very slight smile at the cheek.
    const seam = rgb(hero ? 0x171411 : 0x40252a);
    const lip = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18, s = .865 + .272 * (1 - (1 - t) ** 1.33);
      const centre = (.279 * s - .29) / 1.033 + .018 * Math.exp(-t * 13);
      const r = .002 + .005 * smooth(t * 12);
      const row = [-1,0,1].map(d => {
        const h = centre + d * r, x = i === 18 ? 0 : width(s, h) + (d === 0 ? .008 : .004);
        return point(local(sign * x, s, h), seam, skin);
      });
      if (lip.length) {
        const prev = lip[i - 1];
        for (let k = 0; k < 2; k++) near.push(prev[k], row[k], prev[k+1], prev[k+1], row[k], row[k+1]);
      }
      lip.push(row);
    }

    // Two cupped ears. A folded rim catches the sun, the inner bowl stays
    // shaded as all four of the original ear joints swivel.
    const side = sign > 0 ? 'L' : 'R';
    const ear = [bones.Head, ...[1,2,3,4].map(i => bones['Ear' + i + side])];
    const rows = [
      [.167,4.307,2.52,.044,.05,0], [.189,4.408,2.54,.069,.061,.9],
      [.216,4.482,2.562,.087,.072,1.9], [.253,4.58,2.605,.081,.069,2.9],
      [.276,4.68,2.661,.055,.05,3.8], [.283,4.753,2.705,.025,.023,4],
      [.282,4.789,2.732,.003,.003,4],
    ];
    const bowl = rgb(foal ? 0x754028 : 0x481d1c);
    const shell = rows.map(([x,y,z,w,depth,b],i) => {
      const ring = [];
      for (let j = 0; j < 12; j++) {
        const a = j * Math.PI / 6;
        const inner = Math.cos(a) > .62 && i >= 2 && i <= 5;
        const u = w * Math.sin(a);
        const d = depth * (Math.cos(a) - (inner ? (j ? .62 : 1.25) : 0));
        const p = v(sign * (x + .965 * u + d * .26), y - .28 * d, z - .26 * u + .965 * d);
        const c = inner ? bowl : main.clone().multiplyScalar(i >= 5 ? .47 : j === 2 || j === 10 ? 1.38 : .87);
        ring.push(point(p, c, between(ear,b)));
      }
      if (sign < 0) ring.reverse();
      return ring;
    });
    join(shell, 2, 2);
  }
}
