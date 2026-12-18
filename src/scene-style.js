import { prairieMap } from './prairie-maps.js';
// Original prairie palette in sRGB, converted to linear light for vertex paint.
export const LANDSCAPE_STYLES = {
  evening: { gold:0xae7854, green:0x40565a, dry:0xc9814b, rock:0x665776, sand:0xc79273,
    sky:0x23376b, horizon:0xf6a47a, fog:0x806e92, density:.0082, light:0xffbb83, fill:0xaebdea, rim:0xff9858,
    grassDark:0x283842, grassLight:0xe0a45e },
  1: { gold:0xbca576, green:0x74825d, dry:0xc49a66, rock:0x9f816d, sand:0xd4b58b,
    sky:0x588bb8, horizon:0xe7d6b1, fog:0xbac8c4, density:.0030, light:0xffe0ad, fill:0xb4d9ed, rim:0xffcb8f, grassDark:0x626a44, grassLight:0xd5b976 },
  2: { gold:0xa1a278, green:0x627d65, dry:0xb5b87c, rock:0xa0a9a0, sand:0xcbc0a5,
    sky:0x609eb4, horizon:0xd1e1d9, fog:0xb1cdcd, density:.0034, light:0xffecd4, fill:0xb7dde9, rim:0xffe1b1, grassDark:0x50694c, grassLight:0xb3ba87 },
  3: { gold:0xabb18c, green:0x668779, dry:0xc4a07d, rock:0x8a8691, sand:0xd8bba0,
    sky:0x6186a1, horizon:0xf4c79d, fog:0xcabdc5, density:.00265, light:0xffdebb, fill:0xc8d8f5, rim:0xffb784, grassDark:0x536f65, grassLight:0xb3b884 },
};

const saturate = value => Math.max(0, Math.min(1, value));

export function paintLandscape(THREE, geometry, chapter, riverX) {
  const style = LANDSCAPE_STYLES[chapter] || LANDSCAPE_STYLES[1];
  const colors = Object.fromEntries(['gold','green','dry','rock','sand'].map(key =>
    [key, new THREE.Color(style[key]).convertSRGBToLinear()]));
  const {position, normal, color: output} = geometry.attributes;
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i), y = position.getY(i);
    const bank = Math.abs(x - riverX(z));
    const slope = 1 - normal.getY(i);
    const fold = Math.sin(x * .092 + Math.sin(z * .08) * 1.8) + Math.cos(z * .12 - x * .055) * .52;
    const moist = saturate(.44 - fold * .33 + (21 - bank) * .018);
    const dry = saturate((y - 7) * .052 + .26 * fold);
    color.copy(colors.gold).lerp(colors.green, moist * .83).lerp(colors.dry, dry * .83);
    const outcrop = saturate((slope - .06) * 2.9 + Math.max(0, y - 16) * .04);
    color.lerp(colors.rock, outcrop * saturate(.6 + .43 * Math.sin(y * 1.7 + z * .13)));
    color.lerp(colors.sand, saturate((5.5 + Math.sin(z * .18) - bank) / 3));
    // Indirect light stays cool on sheltered slopes. The animated sun adds the key light.
    const exposure = saturate(.53 + normal.getX(i) * .78 - normal.getZ(i) * .34 + fold * .15);
    color.r *= .72 + exposure * .32;
    color.g *= .81 + exposure * .21;
    color.b *= .98 + exposure * .07;
    output.setXYZ(i, color.r, color.g, color.b);
  }
  output.needsUpdate = true;
}

// A close-scale albedo containing straw, grit and mineral fragments. Mipmaps
// collapse the grain into the larger, world-space biome colours in the distance.
export function groundTexture(THREE) {
  const texture = prairieMap(THREE, 'prairie-soil');
  texture.repeat.set(104,104);
  return texture;
}

export function prairieFlowerGeometry(THREE) {
  const vertices=[],colors=[];
  const triangle=(a,b,c,color)=>{for(const point of [a,b,c]){vertices.push(...point);colors.push(...color);}};
  // Narrow purple racemes on a bent stem. Individual florets taper towards
  // the tip, keeping the spring landmark legible at normal riding distance.
  for(let i=0;i<14;i++){
    const t=i/14, a=i*2.4, w=.061*(1-t*.7), y=.29+.24*t, cx=.035*t*t;
    const v=[Math.cos(a)*w,0,Math.sin(a)*w], edge=[-Math.sin(a)*w*.6,0,Math.cos(a)*w*.6];
    const shade=.59+.27*Math.sin(a+1);
    triangle([cx,y,0],[cx+v[0]+edge[0],y+.028,v[2]+edge[2]],
      [cx+v[0]-edge[0],y+.048,v[2]-edge[2]],[.44*shade,.40*shade,.55*shade]);
  }
  triangle([-.013,0,0],[.013,0,0],[.035,.54,0],[.15,.22,.092]);
  for(let i=0;i<4;i++){
    const a=i*2.4, y=.06+i*.037;
    triangle([-.016,y,0],[.018,y+.04,.018],[Math.cos(a)*.115,y+.13,Math.sin(a)*.115],[.17,.23,.12]);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();return geometry;
}
