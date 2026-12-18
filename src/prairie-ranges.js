import { prairieMap } from './prairie-maps.js';

const TAU = Math.PI * 2;
const clamp = n => Math.min(1,Math.max(0,n));

// A belt of rolling foothills, a band of sedimentary cliffs, and the distant
// divide. Crests overlap in depth rather than following the player as a card.
const ranges = [
  {toe:168,crest:228,rise:7,base:7,shade:0x75816b,sun:0xb3a17e},
  {toe:235,crest:322,rise:8,base:10,shade:0x8c7876,sun:0xc09b77},
  {toe:315,crest:407,rise:9,base:13,shade:0x768694,sun:0xad9f92},
];

export function createPrairieRanges(THREE, random) {
  const positions=[], colors=[], indices=[];
  const color=new THREE.Color();
  const segments=250;
  for (const [layer,range] of ranges.entries()) {
    const shade=new THREE.Color(range.shade).convertSRGBToLinear();
    const sun=new THREE.Color(range.sun).convertSRGBToLinear();
    // Keep the five samples per landform consumed by the original terrain seed.
    const peaks=Array.from({length:10},(_,i)=>({
      angle:(i+random()*.5)*TAU/10, height:.4+random()*.9,
      left:.13+random()*.33, right:.19+random()*.34, twist:(random()-.5)*.23,
    }));
    const base=positions.length/3;
    const rows=layer===1 ? [0,.24,.45,.58,.7,.78,.82,.89,.94,.98,1] : [0,.22,.42,.58,.73,.87,1];
    for (const [row,t] of rows.entries()) {
      for(let i=0;i<segments;i++) {
        const a=i*TAU/segments;
        const fold=Math.sin(17*a+layer*2+t*.76)+.41*Math.sin(39*a+layer*1.4-t)+.19*Math.cos(93*a+t*2);
        let relief=0;
        for(const peak of peaks) {
          const d=a-peak.angle-(1-t)*peak.twist, delta=Math.atan2(Math.sin(d),Math.cos(d));
          const x=Math.max(0,1-Math.abs(delta)/(delta<0?peak.left:peak.right));
          const profile=layer===1?Math.min(1,x*1.63):x*x*(2.8-1.8*x);
          relief=Math.max(relief,profile*peak.height);
        }
        const terrace=layer===1 ? .33*Math.sin(t*3.6)+.14*Math.sin(t*7.4) : 0;
        const r=range.toe+(range.crest-range.toe)*(t+terrace)-fold*(4+7*Math.sin(Math.PI*t));
        const rise=range.base+range.rise*relief+fold*.7;
        const y=-6+(6+rise)*t;
        const occlusion=clamp(.54+fold*.22+.14*Math.sin(a*6)+.10*t);
        color.copy(shade).lerp(sun,occlusion);
        if(layer===1) {
          const seam=Math.cos(y*.96+.3*Math.sin(a*17));
          color.multiplyScalar(.88+.11*seam+.06*Math.cos(y*2.1));
        }
        positions.push(r*Math.cos(a),y,r*Math.sin(a));
        colors.push(color.r,color.g,color.b);
        if(row) {
          const k=base+(row-1)*segments+i, next=base+(row-1)*segments+(i+1)%segments;
          indices.push(k,k+segments,next,next,k+segments,next+segments);
        }
      }
    }
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.geology={value:prairieMap(THREE,'cloud-field')};
    shader.vertexShader='varying vec3 vStrata;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvStrata=position;');
    shader.fragmentShader='uniform sampler2D geology; varying vec3 vStrata;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float grain=texture2D(geology,vec2(vStrata.x*.025+vStrata.z*.019,vStrata.y*.03)).r;
      float band=sin(vStrata.y*1.1+grain*3.2+vStrata.z*.023);
      diffuseColor.rgb *= .86 + .21*grain + .095*band;
    `);
  };
  return new THREE.Mesh(geom,material);
}
