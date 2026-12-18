import { hoofPan } from './audio-foley.js';
import { createHoofEffects } from './hoof-effects.js';
import { ridingStride, reunionStride, steerOnGround, balanceHorse, grazingContact, ridingUp } from './locomotion.js';
import { createCreek, creekHeight } from './creek.js';
import { isDirtTrail } from './living/place-paths.js';
import { crownGeometry, grassTuftGeometry, foliageMaterial, movingPrairiePatches, prairieGroves, prairiePatches } from './prairie-plants.js';
import * as THREE from 'three';
import { directionAngle, nearestSafeTrailPoint } from './navigation.js';
import { followCameraPosition, constrainCameraPosition } from './camera.js';
import { createPrairieSky } from './prairie-sky.js';
import { createPrairieRanges } from './prairie-ranges.js';
import { LANDSCAPE_STYLES, paintLandscape, groundTexture, prairieFlowerGeometry } from './scene-style.js';
import { createAdventureAudio, AUDIO_ASSETS } from './audio.js';
import { AUDIO_CUE_TEXT } from './audio-cues.js';
import { createCompanionScenes } from './story/companion-scenes.js';
import { fordEscort } from './story/ford-escort.js';
import { applyIcons } from './ui-icons.js';
import { createContactShadows } from './contact-shadows.js';
import { attachCharacters } from './characters/characters.js';
import { decorateHeroFallback } from './characters/hero-appearance.js';
import { createBell } from './adventures/bell.js';
import { BELL_LAYOUT, BELL_TASKS } from './adventures/bell-state.js';
import { addRayNote } from './adventures/ray-notes.js';
import { startRayVisit } from './adventures/ray-live.js';
import { createBellPanel } from './adventures/bell-panel.js';
import { createTrails } from './adventures/trails.js';
import { TRAILS_LAYOUT, TRAILS_TASKS } from './adventures/trails-state.js';
import { createValleySong } from './adventures/valley-song.js';
import { makeValleyMeadow } from './valley-landscape.js';
import { VALLEY_LAYOUT } from './adventures/valley-state.js';
import { createSpeechDirector, lineId, RESCUE_RETURN } from './story/voices.js';
import { createHerdRescue } from './adventures/herd-rescue.js';
import { RESCUE_LAYOUT } from './adventures/rescue-state.js';
import { CHAPTERS, createStoryEnvironment } from './story/index.js';
import { readSave, writeSave, validateCheckpoint } from './persistence.js';
import {createLivingWorld} from './living/world.js';
import {readLiving} from './living/state.js';
(function(){
'use strict';
let living;
const $ = s => document.querySelector(s);
applyIcons();
const clamp = (v,a,b) => v<a?a:(v>b?b:v);
const lerp = (a,b,t) => a+(b-a)*t;
const TAU = Math.PI*2;
const turnDelta = a => Math.atan2(Math.sin(a),Math.cos(a));
function hashRand(seed){
  let t = seed >>> 0;
  return function(){
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const valleyRand = hashRand(0x57A1C0DE);

/* ================================================================
   1. НАСТРОЙКИ И СОСТОЯНИЕ
   ================================================================ */
const S = {
  music:0.55, sfx:0.75, camSens:1.0, hints:true, subs:true, voice:true, autoGuide:true, easy:false, quality:1
};
const G = {
  chapter:1, completedChapters:[], finished:false,
  activeAdventure:null, adventures:{herdRescue:null,valleySong:null,starTrails:null,bellFord:null},
  questSteps:0, phase:'menu',        // menu | tutorial | meet | quests | cine | done
  tutStep:0,
  quest:0,             // индекс текущего задания
  trust:0, stamina:100, staminaMax:100,
  apples:0, applesNeeded:3,
  jumpPower:8.2, timeOfDay:0.30, playTime:0,
  paused:true, alexFollows:false, foalFreed:false, freeProgress:0,
  checkpoint:null, hasSave:false
};

/* ================================================================
   2. ЛАНДШАФТ
   ================================================================ */
const WATER_Y = 1.15;
function riverX(z){
  return -18 + Math.sin(z*0.035)*16 + Math.cos(z*0.012)*8 + Math.sin(z*0.082+1.1)*4.5;
}
function riverWidth(z){ return 5.2 + Math.sin(z*0.045+0.7)*1.1 + Math.cos(z*0.018)*0.9; }
function baseH(x,z){
  const ridgeA = Math.sin((x*0.038-z*0.022)+1.6)*2.0;
  const ridgeB = Math.sin((x*0.075+z*0.041)-0.8)*0.9;
  const longSlope = (z+GSIZE*0.18)*0.012 + Math.max(0,-x-35)*0.035;
  return Math.sin(x*0.045)*1.8 + Math.cos(z*0.038)*1.55
       + Math.sin((x+z)*0.021)*2.15 + ridgeA + ridgeB + longSlope
       + Math.sin(x*0.11+1.3)*0.55 + Math.cos(z*0.127)*0.35;
}
function hollow(x,z,cx,cz,rx,rz,depth){
  const q=((x-cx)*(x-cx))/(rx*rx)+((z-cz)*(z-cz))/(rz*rz);
  return -depth*Math.exp(-q);
}
function hAt(x,z){
  let h = baseH(x,z) + 7.6;
  h += hollow(x,z,36,-54,30,18,3.0) + hollow(x,z,-12,48,24,36,2.4);
  const rx = riverX(z), d = Math.abs(x - rx), w = riverWidth(z);
  const blend = Math.exp(-(d*d)/(w*w*4.8));
  const bed = 0.08 + Math.min(d*0.44, 3.8) + Math.sin(z*0.18)*0.10;
  h = h*(1-blend) + bed*blend;
  const bank = Math.exp(-((d-w*1.15)*(d-w*1.15))/(w*w*0.55));
  h += bank*0.9;
  // холм обзора стал выше и читается как путь к дальнему плану
  const dx = x+72, dz = z+64;
  h += 20*Math.exp(-(dx*dx+dz*dz)/720) + 4*Math.exp(-((x+95)*(x+95)+(z+72)*(z+72))/1800);
  // Two broad shallow fords: walking is enough, no mandatory jump.
  const ford = Math.max(Math.exp(-Math.pow(Math.max(0,Math.abs(z+6)-4)/6,4)), Math.exp(-Math.pow(Math.max(0,Math.abs(z-60)-4)/7,4)));
  h = Math.max(h, WATER_Y + 0.16*ford - 20*(1-ford));
  h += 12*Math.exp(-((x-88)*(x-88)+(z+76)*(z+76))/650);
  const reunion=Math.exp(-Math.pow(Math.hypot(x-96,z+92)/17,4));
  h=lerp(h,21.4,reunion);
  return h;
}
function normalAt(x,z){
  const e=0.9;
  const hl=hAt(x-e,z), hr=hAt(x+e,z), hd=hAt(x,z-e), hu=hAt(x,z+e);
  return new THREE.Vector3(hl-hr, 2*e, hd-hu).normalize();
}

/* ================================================================
   3. THREE.JS СЦЕНА
   ================================================================ */
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
renderer.setClearColor(0x2b1a0d);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .92;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xE9A65C, 0.004);
const camera = new THREE.PerspectiveCamera(56, 4/3, 0.5, 900);

const sun = new THREE.DirectionalLight(0xffd9a0, 2.0);
sun.position.set(-60, 40, 40);
scene.add(sun);
const hemi = new THREE.HemisphereLight(0xc6d9ed, 0x39432b, 0.42);
scene.add(hemi);
const fill = new THREE.DirectionalLight(0x9ec4ff, 0.16);
fill.position.set(50, 25, -40); scene.add(fill);
// A soft, warm rim separates the characters from the valley without the cost of shadows.
const rim = new THREE.DirectionalLight(0xff9a52, 0.22);
rim.position.set(-35, 12, -55); scene.add(rim);

// A small orthographic map follows the rider. Only animated actors and
// selected architecture cast into it. The low preset uses contact decals.
scene.add(sun.target);
sun.castShadow=true;
sun.shadow.camera.left=sun.shadow.camera.bottom=-15;
sun.shadow.camera.right=sun.shadow.camera.top=15;
sun.shadow.camera.near=.5;
sun.shadow.camera.far=290;
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=-.00035;
sun.shadow.normalBias=.035;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const sunOffset=new THREE.Vector3();
function renderScene(){
  if(!renderer.shadowMap.enabled){renderer.render(scene,camera);return;}
  sunOffset.copy(sun.position);
  sun.target.position.set(P.x,P.y+1,P.z);
  sun.position.add(sun.target.position);
  renderer.render(scene,camera);
  sun.position.copy(sunOffset);
  sun.target.position.set(0,0,0);
}
/* --- небо и дальний план --- */
const sky = createPrairieSky(THREE);
scene.add(sky);
const skyUniforms = sky.material.uniforms;
// The sunset adventures share one meadow and one sky, even when the
// player goes directly from the last note into the night ride.
const isDusk=()=>G.phase==='bell' || G.phase==='valley' || G.phase==='trails';
const duskEpisode=()=>G.phase==='bell'?bell:G.phase==='trails'?trails:valley;
const duskFinish=()=>G.phase==='bell'?'#bellFinish':G.phase==='trails'?'#trailsFinish':'#valleyFinish';
let sunsetTexture;
function chapterLight(id) {
  skyUniforms.dusk.value = 0;
  skyUniforms.night.value = G.phase==='trails' && id==='evening' ? 1 : 0;
  if (id === 'evening') {
    if (!sunsetTexture) {
      sunsetTexture = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'assets/valley-sky.webp', texture => {
        // A wrap in the sky's longitude can otherwise sample the coarsest mip level.
        texture.minFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        skyUniforms.paintedSky.value = texture;
        if (isDusk()) skyUniforms.dusk.value = 1;
      }, undefined, () => { sunsetTexture = null; });
    }
    if (skyUniforms.paintedSky.value) skyUniforms.dusk.value = 1;
  }
  rim.intensity = id === 'evening' ? 1.28 : .22;
  fill.intensity = id === 'evening' ? .40 : .16;
  rim.position.set(...(id === 'evening' ? [47,18,-75] : [-35,12,-55]));
  const style = LANDSCAPE_STYLES[id];
  sun.color.setHex(style.light).convertSRGBToLinear();
  fill.color.setHex(style.fill).convertSRGBToLinear();
  hemi.color.copy(fill.color);
  hemi.groundColor.setHex(id === 2 ? 0x626b52 : 0x736449).convertSRGBToLinear();
  rim.color.setHex(style.rim).convertSRGBToLinear();
  skyUniforms.zenith.value.setHex(style.sky).convertSRGBToLinear();
  skyUniforms.horizon.value.setHex(style.horizon).convertSRGBToLinear();
  scene.fog.color.setHex(style.fog).convertSRGBToLinear();
  scene.fog.density = style.density;
  if(skyUniforms.night.value){
    scene.fog.color.setHex(0x535f89).convertSRGBToLinear();
    sun.color.setHex(0xffdbc2).convertSRGBToLinear();
    rim.color.setHex(0xffb878).convertSRGBToLinear();
    rim.position.set(-38,24,51);
    fill.intensity=.54;
  }
  renderer.setClearColor(scene.fog.color);
}
chapterLight(1);

/* --- земля --- */
const GSEG = 160, GSIZE = 420;
// Keep the release sampling grid through the playable area and camera margin.
// At the distant apron every second row/column is enough. Shared rows avoid seams.
const groundAxis = [];
for (let i = 0; i <= GSEG; i++) {
  const metres = (i / GSEG - .5) * GSIZE;
  if (Math.abs(metres) <= 124 || i % 2 === 0) groundAxis.push(metres);
}
const gridSize = groundAxis.length;
const groundGeo = new THREE.PlaneGeometry(GSIZE,GSIZE,gridSize-1,gridSize-1);
groundGeo.rotateX(-Math.PI/2);
const groundPositions = groundGeo.attributes.position;
for (let i = 0; i < groundPositions.count; i++) {
  const x = groundAxis[i % gridSize], z = groundAxis[Math.floor(i / gridSize)];
  groundPositions.setXYZ(i, x, hAt(x,z), z);
  groundGeo.attributes.uv.setXY(i, .5 + x/GSIZE, .5 - z/GSIZE);
}
// The character stands on the same triangles that the GPU draws. Sampling
// the analytic heights between vertices can leave a hoof below a convex bank
// or a contact shadow under the main street.
const cellWidth=GSIZE/GSEG;
const cells=new Uint16Array(GSEG);
// The outer apron uses wider cells. Lookup by original lattice interval so
// clumps at its edge use the same triangles as the rider in the centre.
for(let i=0,j=0;i<GSEG;i++){
  const middle=((i+.5)/GSEG-.5)*GSIZE;
  while(j+1<gridSize-1 && groundAxis[j+1]<middle)j++;
  cells[i]=j;
}
function terrainSurface(x,z,normalOut){
  const ix=cells[clamp(Math.floor((x+GSIZE*.5)/cellWidth),0,GSEG-1)];
  const iz=cells[clamp(Math.floor((z+GSIZE*.5)/cellWidth),0,GSEG-1)];
  const dx=groundAxis[ix+1]-groundAxis[ix],dz=groundAxis[iz+1]-groundAxis[iz];
  const u=(x-groundAxis[ix])/dx,v=(z-groundAxis[iz])/dz,k=iz*gridSize+ix;
  const a=groundPositions.getY(k),b=groundPositions.getY(k+gridSize);
  const c=groundPositions.getY(k+gridSize+1),d=groundPositions.getY(k+1);
  const lower=u+v<=1, slopeX=lower?d-a:c-b,slopeZ=lower?b-a:c-d;
  if(normalOut)normalOut.set(-slopeX/dx,1,-slopeZ/dz).normalize();
  return lower ? a+u*slopeX+v*slopeZ : c-(1-u)*slopeX-(1-v)*slopeZ;
}
groundGeo.computeVertexNormals();
groundGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(groundPositions.count * 3), 3));
paintLandscape(THREE, groundGeo, 1, riverX);
const daylightGround = new THREE.MeshLambertMaterial({
  vertexColors:true, map:groundTexture(THREE),
});
// Drawing the meadow as one mesh sends even the terrain behind the rider to
// the GPU. Tiles share the original normals, colours, UVs and exact triangles.
const groundTiles=[];
const tileCells=20, groundIndex=groundGeo.index.array;
const tilePoint=new THREE.Vector3();
for(let row=0;row<gridSize-1;row+=tileCells){
  for(let col=0;col<gridSize-1;col+=tileCells){
    const lastRow=Math.min(row+tileCells,gridSize-1),lastCol=Math.min(col+tileCells,gridSize-1);
    const indices=[],bounds=new THREE.Box3();
    for(let iz=row;iz<=lastRow;iz++){
      for(let ix=col;ix<=lastCol;ix++){
        bounds.expandByPoint(tilePoint.fromBufferAttribute(groundPositions,iz*gridSize+ix));
        if(iz===lastRow||ix===lastCol)continue;
        const start=6*(iz*(gridSize-1)+ix);
        for(let k=start;k<start+6;k++)indices.push(groundIndex[k]);
      }
    }
    const geo=new THREE.BufferGeometry();
    for(const [name,attr] of Object.entries(groundGeo.attributes))geo.setAttribute(name,attr);
    geo.setIndex(indices);geo.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
    const tile=new THREE.Mesh(geo,daylightGround);
    tile.name='PrairieGround';tile.receiveShadow=true;scene.add(tile);groundTiles.push(tile);
  }
}
function setGroundMaterial(material){
  for(const tile of groundTiles)tile.material=material;
}
let duskGround;

/* --- вода --- */
const windU = {value:0};
const water = createCreek({size:GSIZE,riverX,riverWidth,heightAt:hAt,waterY:WATER_Y,clock:windU,sky:skyUniforms});
scene.add(water);

const ranges=createPrairieRanges(THREE, valleyRand);
ranges.add(prairieGroves(hAt,riverX,hashRand(0x778a)));
scene.add(ranges);

/* --- трава (инстансы с ветром) --- */
let grass=null, grassTiles=null, grassCount=0, grassBase=[], grassAnchor=new THREE.Vector3(9999,0,9999);
function buildGrass(){
  if(grass){ scene.remove(grassTiles.group); grassTiles.dispose(); grass.geometry.dispose(); grass.material.dispose(); grass=null; }
  grassCount = [1500, 2800, 4700][S.quality];
  const bg=grassTuftGeometry();
  const cols=[]; const pos=bg.attributes.position;
  const grassStyle=LANDSCAPE_STYLES[isDusk()?'evening':G.chapter];
  const pale=new THREE.Color(0xffffff);
  const dark=new THREE.Color(grassStyle.grassDark).convertSRGBToLinear().lerp(pale,.24);
  const lite=new THREE.Color(grassStyle.grassLight).convertSRGBToLinear().lerp(pale,.52);
  for(let i=0;i<pos.count;i++){ const t=clamp(pos.getY(i)/1.5,0,1);
    const c=dark.clone().lerp(lite,t*t); cols.push(c.r,c.g,c.b); }
  bg.setAttribute('color', new THREE.Float32BufferAttribute(cols,3));
  const mat = foliageMaterial('bluestem');
  const lightTuft=mat.onBeforeCompile;
  mat.onBeforeCompile = sh => {
    lightTuft(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vUv.x+=.5*step(.48,fract(dot(instanceMatrix[3].xz,vec2(.132,.275))));
      #endif
    `);
    sh.uniforms.uTime = windU;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(0.0);
      #endif
      float w = sin(uTime*1.5 + ip.x*0.32 + ip.z*0.27) + 0.4*sin(uTime*3.1 + ip.x*0.12);
      float k = pow(max(position.y,0.0)/1.5, 1.7);
      transformed.x += w*.25*k;
      transformed.z += w*.11*k;
    `);
  };
  grass = new THREE.InstancedMesh(bg, mat, grassCount);
  grassTiles=movingPrairiePatches(grass,80);
  grassTiles.group.visible=!isDusk();
  grassBase = [];
  const random=hashRand(0x59b90);
  for(let i=0;i<grassCount;i++) {
    grassBase.push({x:(random()-.5)*80,z:(random()-.5)*80,r:random()*TAU,s:.65+random()*.88,shade:random()});
  }
  scene.add(grassTiles.group);
  grassAnchor.set(9999,0,9999);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(),
      _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function activeLayout(){
  return G.phase==='bell'?BELL_LAYOUT:G.phase==='trails'?TRAILS_LAYOUT:G.phase==='valley'?VALLEY_LAYOUT:G.phase==='rescue'?RESCUE_LAYOUT:CHAPTERS[G.chapter];
}
function activeObstacles(){
  if(G.phase==='living')return living.obstacles;
  return isDusk()?valleyObstacles:G.phase==='rescue'?rescueObstacles:obstacles;
}
function refreshGrass(px,pz){
  const F = 80;
  const groundUp=new THREE.Vector3(), up=new THREE.Vector3(0,1,0);
  const fitSlope=new THREE.Quaternion(), tint=new THREE.Color();
  let visible=0;
  for(let i=0;i<grassCount;i++){
    const b = grassBase[i];
    let x = ((b.x - px + F*0.5) % F + F) % F - F*0.5 + px;
    let z = ((b.z - pz + F*0.5) % F + F) % F - F*0.5 + pz;
    const y = terrainSurface(x,z,groundUp);
    const route=activeLayout().route;
    let routeDistance=Infinity;
    for(let j=1;j<route.length;j++){
      const a=route[j-1],b=route[j],dx=b[0]-a[0],dz=b[1]-a[1];
      const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1),0,1);
      routeDistance=Math.min(routeDistance,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
    }
    const street=G.phase==='living'&&((Math.abs(x-22)<16&&Math.abs(z+22)<22)||
      (Math.abs(x-58)<15&&Math.abs(z-12)<16)||(Math.abs(x-34)<24&&Math.abs(z-45)<12));
    if(y<WATER_Y+.25 || routeDistance<2 || street)continue;
    const short=routeDistance<4 || Math.hypot(x-px,z-pz)<4;
    _p.set(x, y-.018, z); _e.set(0,b.r,0); _q.setFromEuler(_e);
    _q.premultiply(fitSlope.setFromUnitVectors(up,groundUp));
    const patch = .83 + .31*Math.sin(x*.22+Math.sin(z*.18)*1.7);
    const width = b.s * patch;
    _s.set(width,b.s*(short?.55:.90)*patch,width);
    _m.compose(_p,_q,_s);grass.setMatrixAt(visible,_m);
    grass.setColorAt(visible++,tint.setRGB(.72+.28*b.shade,.79+.21*b.shade,.66+.34*(1-b.shade)));
  }
  grass.count=visible;
  grassTiles.update(px,pz);
  grassAnchor.set(px,0,pz);
}

/* --- цветы (люпины из референса) --- */
(function(){
  const g = prairieFlowerGeometry(THREE);
  const m = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const im = new THREE.InstancedMesh(g,m,420);
  for(let i=0;i<420;i++){
    const cluster = i%3;
    const cx = cluster===0 ? -34 : (cluster===1 ? -55 : 20);
    const cz = cluster===0 ? -20 : (cluster===1 ? -40 : 18);
    const x=cx+(valleyRand()-0.5)*44, z=cz+(valleyRand()-0.5)*36, y=hAt(x,z);
    _p.set(x,y,z); _e.set(0,valleyRand()*TAU,0); _q.setFromEuler(_e);
    const k = y<WATER_Y+0.4?0.01:(0.65+valleyRand()*0.8);
    _s.set(k,k,k); _m.compose(_p,_q,_s); im.setMatrixAt(i,_m);
  }
  scene.add(prairiePatches(im,22));
})();

/* ================================================================
   4. МОДЕЛИ ПЕРСОНАЖЕЙ
   ================================================================ */
const M = {
  coat:  new THREE.MeshLambertMaterial({color:0xC98A3E}),
  coatL: new THREE.MeshLambertMaterial({color:0xE0A860}),
  hair:  new THREE.MeshLambertMaterial({color:0x33231A}),
  hoof:  new THREE.MeshLambertMaterial({color:0x241A14}),
  white: new THREE.MeshLambertMaterial({color:0xF6EEDC}),
  eye:   new THREE.MeshLambertMaterial({color:0x1A1008}),
  skin:  new THREE.MeshLambertMaterial({color:0xE0AC82}),
  shirt: new THREE.MeshLambertMaterial({color:0xF2E4C8}),
  vest:  new THREE.MeshLambertMaterial({color:0x8A5A32}),
  pants: new THREE.MeshLambertMaterial({color:0xA8945F}),
  scarf: new THREE.MeshLambertMaterial({color:0xB2402E}),
  wood:  new THREE.MeshLambertMaterial({color:0x6B4A2E}),
  leaf:  new THREE.MeshLambertMaterial({color:0x5E7C3E}),
  leafLight: new THREE.MeshLambertMaterial({color:0x83994B}),
  rock:  new THREE.MeshLambertMaterial({color:0x8B8071, }),
  paleRock: new THREE.MeshLambertMaterial({color:0xE8E0C8, }),
  apple: new THREE.MeshLambertMaterial({color:0xC63A2E}),
  dark:  new THREE.MeshLambertMaterial({color:0x2A1C10, transparent:true, opacity:0.5})
};
Object.values(M).forEach(m=>m.color.convertSRGBToLinear());
function box(w,h,d,m){ return new THREE.Mesh(new THREE.BoxGeometry(w,h,d), m); }
function sph(r,m,sx,sy,sz){ const s=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),m);
  s.scale.set(sx||1,sy||1,sz||1); return s; }
function cyl(r1,r2,h,m){ return new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,8), m); }

function makeHorse(scale, coatMat){
  const g = new THREE.Group();
  const coat = coatMat || M.coat;
  const body = sph(1.05, coat, 1.0, 0.92, 1.65); body.position.set(0,1.55,0); g.add(body);
  const chest = sph(0.85, coat, 1.0, 1.0, 0.85); chest.position.set(0,1.62,0.9); g.add(chest);
  const rump = sph(0.9, coat, 1.0, 1.0, 0.9); rump.position.set(0,1.6,-1.0); g.add(rump);
  // Overlapping muscle masses keep the low-poly construction but give the horse
  // the proud chest and powerful hind-quarter silhouette of the key art.
  const shoulder = sph(.62,coat,1.02,1.22,.72); shoulder.position.set(0,1.72,.72); g.add(shoulder);
  const haunch = sph(.68,coat,1.03,1.18,.78); haunch.position.set(0,1.72,-.9); g.add(haunch);

  const neck = new THREE.Group(); neck.position.set(0,2.05,1.25); g.add(neck);
  const nk = cyl(0.42,0.6,1.5,coat); nk.position.set(0,0.6,0.2); nk.rotation.x=-0.42; neck.add(nk);
  const head = new THREE.Group(); head.position.set(0,1.22,0.68); neck.add(head);
  const skull = sph(0.36,coat,1,1.05,1.25); skull.position.set(0,0,0); head.add(skull);
  const muzzle = sph(0.26,coat,0.85,0.8,1.1); muzzle.position.set(0,-0.16,0.6); head.add(muzzle);
  const nose = sph(0.19,M.hoof,0.9,0.8,0.7); nose.position.set(0,-0.2,0.95); head.add(nose);
  const blaze = sph(0.11,M.white,0.9,0.5,0.6); blaze.position.set(0,0.2,0.4); head.add(blaze);
  [-1,1].forEach(s=>{
    const eyeWhite = sph(.105,M.white,1,.82,.55); eyeWhite.position.set(s*.265,.1,.31); head.add(eyeWhite);
    const eye = sph(0.072,M.eye); eye.position.set(s*0.285,0.1,0.34); head.add(eye);
    const shine = sph(.018,M.white); shine.position.set(s*.31,.125,.385); head.add(shine);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11,0.36,5), coat);
    ear.position.set(s*0.19,0.42,-0.06); ear.rotation.z=-s*0.18; head.add(ear);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.05,0.2,5), M.hair);
    fl.position.set(s*0.19,0.44,-0.03); head.add(fl);
  });
  [-1,1].forEach(s=>{ const nostril=sph(.035,M.eye,1,.55,.45); nostril.position.set(s*.11,-.22,.112); nose.add(nostril); });
  // грива
  const mane = new THREE.Group(); neck.add(mane);
  for(let i=0;i<9;i++){
    const t=i/8;
    const seg = box(0.16, 0.9-0.35*t, 0.5+0.35*(1-t), M.hair);
    seg.position.set(0, 0.15+t*1.28, 0.06+t*0.5);
    seg.rotation.x = -0.42 + t*0.25;
    seg.userData.ph = i*0.42; mane.add(seg);
  }
  const forelock = box(0.14,0.42,0.3,M.hair); forelock.position.set(0,1.62,0.72);
  forelock.rotation.x=0.3; neck.add(forelock);

  // хвост
  const tail = new THREE.Group(); tail.position.set(0,1.85,-1.75); g.add(tail);
  for(let i=0;i<5;i++){
    const t=i/4, seg = box(0.3-0.05*t, 0.62, 0.24, M.hair);
    seg.position.set(0,-0.28-i*0.5, -0.06-i*0.13); tail.add(seg);
  }

  // ноги
  const legs = [];
  const conf = [[-0.55,1.0,'f'],[0.55,1.0,'f'],[-0.6,-1.05,'b'],[0.6,-1.05,'b']];
  conf.forEach((c,i)=>{
    const hip = new THREE.Group(); hip.position.set(c[0], 1.42, c[1]); g.add(hip);
    const up = cyl(0.24,0.19,1.0,coat); up.position.y=-0.5; hip.add(up);
    const knee = new THREE.Group(); knee.position.y=-0.95; hip.add(knee);
    const lo = cyl(0.15,0.11,0.85,coat); lo.position.y=-0.42; knee.add(lo);
    const hf = cyl(0.15,0.17,0.22,M.hoof); hf.position.y=-0.92; knee.add(hf);
    legs.push({hip, knee, phase:[0,0.5,0.55,0.05][i], back:c[2]==='b'});
  });
  g.scale.setScalar(scale||1);
  g.userData = {legs, neck, head, mane, tail, body};
  return g;
}

function makeAlex(){
  const g = new THREE.Group();
  const torso = box(0.46,0.6,0.28,M.shirt); torso.position.y=1.12; g.add(torso);
  const vest = box(0.5,0.44,0.32,M.vest); vest.position.y=1.14; g.add(vest);
  const scarf = box(0.42,0.13,0.3,M.scarf); scarf.position.y=1.43; g.add(scarf);
  const neck = cyl(0.08,0.08,0.12,M.skin); neck.position.y=1.5; g.add(neck);
  const head = new THREE.Group(); head.position.y=1.72; g.add(head);
  const sk = sph(0.21,M.skin,1,1.08,0.95); head.add(sk);
  const hair = sph(0.225,M.hair,1.02,0.9,1.02); hair.position.set(0,0.07,-0.02); head.add(hair);
  const fringe = sph(.16,M.hair,1.25,.42,.72); fringe.position.set(-.035,.15,.15); fringe.rotation.z=-.16; head.add(fringe);
  [-1,1].forEach(s=>{
    const ear=sph(.04,M.skin,.58,1,.45); ear.position.set(s*.215,0,.0); head.add(ear);
    const ew=sph(.041,M.white,1,.82,.45); ew.position.set(s*.082,.005,.195); head.add(ew);
    const e=sph(.027,M.eye); e.position.set(s*.083,.005,.215); head.add(e);
    const brow=box(.075,.018,.018,M.hair); brow.position.set(s*.085,.072,.208); brow.rotation.z=s*.12; head.add(brow);
  });
  const nose=sph(.035,M.skin,.72,.9,.7); nose.position.set(0,-.025,.225); head.add(nose);
  const smile=new THREE.Mesh(new THREE.TorusGeometry(.055,.009,4,10,Math.PI),M.scarf);
  smile.position.set(0,-.09,.205); smile.rotation.z=Math.PI; head.add(smile);
  // A few asymmetric locks make Alex feel hand-drawn rather than assembled from boxes.
  for(let i=0;i<5;i++){
    const lock=new THREE.Mesh(new THREE.ConeGeometry(.045,.17,5),M.hair);
    lock.position.set((i-2)*.065,.22-Math.abs(i-2)*.018,.0); lock.rotation.z=(i-2)*.14; head.add(lock);
  }
  const arms=[], legs=[];
  [-1,1].forEach(s=>{
    const sh = new THREE.Group(); sh.position.set(s*0.28,1.35,0); g.add(sh);
    const a = cyl(0.07,0.06,0.52,M.shirt); a.position.y=-0.26; sh.add(a);
    const h = sph(0.075,M.skin); h.position.y=-0.55; sh.add(h);
    arms.push(sh);
    const hp = new THREE.Group(); hp.position.set(s*0.13,0.86,0); g.add(hp);
    const l = cyl(0.1,0.08,0.62,M.pants); l.position.y=-0.31; hp.add(l);
    const bt = box(0.16,0.2,0.26,M.vest); bt.position.set(0,-0.68,0.03); hp.add(bt);
    legs.push(hp);
  });
  const bag = box(0.2,0.24,0.12,M.vest); bag.position.set(0.24,1.0,0.04); g.add(bag);
  g.userData={arms,legs,head};
  return g;
}

const horse = makeHorse(1.0);
decorateHeroFallback(THREE,horse);
horse.position.set(20, hAt(20,24), 24);
scene.add(horse);

const alex = makeAlex();
alex.position.set(13, hAt(13,10), 10);
alex.visible = false;
scene.add(alex);

const foal = makeHorse(0.52, M.coatL);
foal.position.set(-52, hAt(-52,-36), -36);
scene.add(foal);

/* --- ветки над жеребёнком --- */
const branchGroup = new THREE.Group();
for(let i=0;i<5;i++){
  const b = cyl(0.14,0.1, 4.6+Math.random()*1.6, M.wood);
  b.position.set(-52+(Math.random()-0.5)*2, hAt(-52,-36)+1.1+i*0.25, -36+(Math.random()-0.5)*2);
  b.rotation.set(Math.PI/2*0.92 + (Math.random()-0.5)*0.35, Math.random()*TAU, (Math.random()-0.5)*0.5);
  branchGroup.add(b);
  const lf = sph(0.7,M.leaf,1,0.5,1); lf.position.copy(b.position); lf.position.y+=0.2;
  branchGroup.add(lf);
}
scene.add(branchGroup);
const originalBranches = branchGroup.children.slice();

/* --- препятствия: брёвна, камни, деревья --- */
const obstacles = [], cameraCanopies = [];
const sharedProps=new THREE.Group();scene.add(sharedProps);
function addLog(x,z,rot){
  const y = hAt(x,z);
  const l = cyl(0.55,0.5,5.4,M.wood);
  l.rotation.set(Math.PI/2, rot||0, 0); l.position.set(x,y+0.5,z);
  sharedProps.add(l); obstacles.push({x,z,r:1.5,top:y+1.1});
}
// Shared wooded-valley props. Keep the random stream and obstacle coordinates
// stable for existing checkpoints while batching all crowns, trunks and rocks.
const valleyCrown=crownGeometry(), valleyStone=new THREE.DodecahedronGeometry(1,0);
const valleyBough=new THREE.CylinderGeometry(.67,1,1,7), propBatches=new Map();
function valleyPiece(geometry,hex,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
  const matrix=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),new THREE.Vector3(sx,sy,sz));
  if(!propBatches.has(geometry))propBatches.set(geometry,[]);
  propBatches.get(geometry).push({matrix,hex});
  return matrix;
}
function addRock(x,z,s){
  const y=hAt(x,z);
  valleyPiece(valleyStone,0x938a75,x,y+.4*s,z,1.18*s,.79*s,1.07*s,.17,valleyRand()*TAU,-.13);
  obstacles.push({x,z,r:1.1*s,top:y+1.1*s});
}
function addTree(x,z){
  const y=hAt(x,z),lean=(valleyRand()-.5)*.1;
  valleyPiece(valleyBough,0x73604c,x,y+2.05,z,.42,4.1,.44,0,0,lean);
  for(let i=0;i<7;i++){
    const a=valleyRand()*TAU, reach=.3+valleyRand()*1.25, radius=.8+valleyRand()*.55;
    const sx=radius*(1.25+valleyRand()*.35),sy=radius*(.55+valleyRand()*.28),sz=radius*(1+valleyRand()*.3);
    const cx=x+Math.cos(a)*reach,cz=z+Math.sin(a)*reach,cy=y+3.65+valleyRand()*1.65;
    const matrix=valleyPiece(valleyCrown,[0x71854e,0x94a75c,0x90a451,0x687f49][i%4],cx,cy,cz,sx,sy,sz,.08,a,lean);
    if(i%3===0)valleyPiece(valleyBough,0x79634d,(x+cx)*.5,(cy+y+2.5)*.5,(z+cz)*.5,.16,cy-y-2.3,.15,
      Math.sin(a)*.56,0,-Math.cos(a)*.56);
    if(!valleyCrown.boundingBox)valleyCrown.computeBoundingBox();
    const bounds=valleyCrown.boundingBox.clone().applyMatrix4(matrix);
    cameraCanopies.push({x:(bounds.min.x+bounds.max.x)/2,z:(bounds.min.z+bounds.max.z)/2,
      r:Math.hypot(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)/2,bottom:bounds.min.y,top:bounds.max.y});
  }
  obstacles.push({x,z,r:.9,top:y+3.5});
}
function addWhiteRock(x,z,s){
  const y=hAt(x,z);
  valleyPiece(valleyStone,0xd5cbb0,x,y+.35*s,z,s*1.15,s*.55,s*.9,.08,valleyRand()*TAU,.09);
  obstacles.push({x,z,r:.95*s,top:y+.8*s});
}
function addBush(x,z,s){
  const y=hAt(x,z);
  for(let i=0;i<3;i++){
    const ox=(valleyRand()-.5)*.7,oz=(valleyRand()-.5)*.7;
    valleyPiece(valleyCrown,i%2?0x859251:0x647e48,x+ox,y+.32*s,z+oz,s*.7,s*.35,s*.55,0,ox*4,.09);
  }
}
addLog(14,14,0.2); addLog(2,-14,1.1); addLog(-40,-24,0.5);
[[-18,-6,0.9],[-24,-16,0.7],[-33,-25,0.8],[-47,-29,0.75],[-62,-45,1.1],[-78,-61,1.25],[10,5,0.65],[32,-46,1.0],[-10,60,0.9],[38,42,0.8]].forEach(p=>addRock(p[0],p[1],p[2]));
[[-30,12],[-56,-8],[-68,-58],[-90,-70],[27,39],[48,-20],[-6,74]].forEach(p=>addTree(p[0],p[1]));
[[-6,-18,0.8],[-42,-12,0.9],[-58,-34,0.7],[16,25,0.7],[50,30,0.8],[-84,-52,0.8]].forEach(p=>addBush(p[0],p[1],p[2]));
// Белые камни обозначают будущий брод: это только визуальный ориентир первой главы.
for(let i=0;i<9;i++){
  const z=52+i*2.2, x=riverX(z)+(i%2?-1:1)*(1.2+valleyRand()*2.2);
  addWhiteRock(x,z,0.34+valleyRand()*0.22);
}
for(let i=0;i<18;i++){
  const x=-95+valleyRand()*180, z=-88+valleyRand()*176;
  if(Math.abs(x-riverX(z))<riverWidth(z)+8) continue;
  if(valleyRand()<0.55) addRock(x,z,0.45+valleyRand()*0.55); else addBush(x,z,0.55+valleyRand()*0.35);
}

for(const [geometry,pieces] of propBatches){
  const material=geometry===valleyCrown ? foliageMaterial() : new THREE.MeshLambertMaterial({vertexColors:!!geometry.attributes.color});
  const mesh=new THREE.InstancedMesh(geometry,material,pieces.length);
  const tint=new THREE.Color();
  pieces.forEach(({matrix,hex},i)=>{
    mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,tint.setHex(hex).convertSRGBToLinear());
  });
  sharedProps.add(mesh);
}
propBatches.clear();

/* --- следы копыт --- */
const hoofEffects=createHoofEffects(THREE,scene);
function markFoot(contact, speed=P.speed){
  const sin=Math.sin(P.heading),cos=Math.cos(P.heading);
  const fore=contact.front?.91:-1.02, side=contact.side*.40;
  const x=contact.x??P.x+sin*fore+cos*side,z=contact.z??P.z+cos*fore-sin*side;
  const ground=ridingHeight(x,z);
  const surfaceY=creekHeight(z,water.position.y);
  const onDeck=G.phase==='living' && ground-terrainSurface(x,z)>.12;
  const wet=!onDeck && ground<surfaceY && Math.abs(x-riverX(z))<riverWidth(z);
  const surface=onDeck?'hard':wet?'water':hoofSurface(x,z);
  const view=camera.matrixWorld.elements;
  contact.pan=hoofPan(x-P.x,z-P.z,view[0],view[2]);
  if(G.phase==='living')living.step(surface,speed,contact);
  else A.playStep(surface,speed,contact);
  if(!onDeck)hoofEffects.strike(x,wet?surfaceY:ground,z,normalAt(x,z),P.heading,speed,wet);
}

/* --- след табуна (задание 1) --- */
const herdTrail = new THREE.Group();
for(let i=0;i<26;i++){
  const t=i/25;
  const x = 8 - t*10 + Math.sin(i)*1.2, z = -2 - t*16;
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.22,7), M.dark.clone());
  m.rotation.x=-Math.PI/2; m.position.set(x, hAt(x,z)+0.06, z);
  m.material.opacity=0.45; herdTrail.add(m);
}
scene.add(herdTrail);

/* --- яблоки --- */
const APPLE_POS = [[-40,-18],[-49,4],[-42,-30]];
const apples = APPLE_POS.map(p=>{
  const g = new THREE.Group();
  const a = sph(0.34,M.apple); g.add(a);
  const st = cyl(0.04,0.04,0.2,M.wood); st.position.y=0.3; g.add(st);
  const lf = sph(0.16,M.leaf,1,0.35,0.6); lf.position.set(0.13,0.33,0); g.add(lf);
  g.position.set(p[0], hAt(p[0],p[1])+1.1, p[1]);
  g.userData={taken:false, bx:p[0], bz:p[1]};
  scene.add(g); return g;
});

/* --- дальний табун --- */
const herd = new THREE.Group();
for(let i=0;i<5;i++){
  const h = makeHorse(0.9, i%2?M.coat:M.coatL);
  h.position.set(-95 - Math.random()*25, 0, -95 - Math.random()*30);
  h.position.y = hAt(h.position.x, h.position.z);
  h.rotation.y = Math.PI*0.75;
  herd.add(h);
}
herd.visible=false; scene.add(herd);

/* --- птицы --- */
const birds=[];
(function(){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 0,0.28,0, 1,0,0],3));
  const m = new THREE.MeshBasicMaterial({color:0x3A2A1E, side:THREE.DoubleSide});
  for(let i=0;i<9;i++){
    const b = new THREE.Mesh(g,m); b.scale.setScalar(0.7+Math.random()*0.6);
    b.userData={a:Math.random()*TAU, r:40+Math.random()*70, y:24+Math.random()*20, sp:0.12+Math.random()*0.14};
    birds.push(b); scene.add(b);
  }
})();

/* ================================================================
   5. АУДИО
   ================================================================ */
const A=createAdventureAudio({baseURL:import.meta.env.BASE_URL,settings:S});
const speech=createSpeechDirector(A);
let escortHintShown=false;
const tutorialCues=['tutorial-move','tutorial-look','tutorial-gallop','tutorial-jump','tutorial-alex'];
function currentCue(){
  if(isDusk())return duskEpisode().guideId();
  if(G.phase==='rescue')return 'rescue-resume-'+rescue.stage;
  if(G.phase==='cine')return cineStep<0?lineId(QUESTS[G.quest].lines?.[0]?.text):cineStep<CINE.length?'story-cine-'+G.chapter+'-'+(cineStep+1):null;
  return G.phase==='tutorial'?tutorialCues[G.tutStep]:G.phase==='meet'?'tutorial-alex':G.phase==='quests'?QUESTS[G.quest]?.id:null;
}
function narrateGuide(force=false){
  if(G.paused || !S.voice)return;
  const cue=currentCue();
  if(force || S.autoGuide || G.phase==='cine')speech.objective(cue,force);
  // A repeated hint deserves a fresh reading window even if the previous
  // caption is still visible or a slow frame misses the start of the clip.
  if(force && S.subs && cue && !isDialogueCue(cue)){
    readAlong=cue;
    readUntil=G.playTime+4.6;
    updateVoiceCaption();
  }
}
const isDialogueCue=id=>/^(story|valley|trails|rescue|bell)-/.test(id);
let readAlong=null, readUntil=0;
function updateVoiceCaption(){
  // Leave short instructions visible for a full reading window even on slow
  // devices, where a clip may finish in just two or three rendered frames.
  const live=A.cue;
  if(G.paused || !S.voice || !S.subs || readAlong!==currentCue())readAlong=null;
  if(live && !isDialogueCue(live)){
    if(readAlong!==live){readAlong=live;readUntil=G.playTime+4.6;}
  }else if(live || G.playTime>=readUntil)readAlong=null;
  const id=live||readAlong,caption=$('#voiceCaption');
  const dialogue=id && isDialogueCue(id);
  const shown=!!id && S.subs && !G.paused && (!dialogue || !$('#dialog').classList.contains('on')) && G.phase!=='cine';
  caption.hidden=!shown;$('#trackSub').hidden=shown;
  if(shown && caption.textContent!==AUDIO_CUE_TEXT[id])caption.textContent=AUDIO_CUE_TEXT[id];
}
function initAudio(){ readAlong=null;A.reset();speech.clear();A.setSettings(S); }
function soundAt({cue,x,z,note=0}){
  const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);
  const pan=(dx*Math.cos(cam.yaw)-dz*Math.sin(cam.yaw))/Math.max(d,1);
  void A.playAccent(cue,pan,note,d);
}
function hoofSurface(x,z){
  const bank=Math.abs(x-riverX(z));
  if(bank<riverWidth(z)+(G.phase==='living'?2:3))return 'sand';
  if(G.phase==='living')return isDirtTrail(x,z)?'ground':'grass';
  if(hAt(x,z)>17)return 'hard';
  const trail=nearestSafeTrailPoint(activeLayout().route,x,z,()=>true);
  return trail && Math.hypot(x-trail[0],z-trail[1])<2.6?'ground':'grass';
}
const SFX={
  pick(){A.playChime('pick');},quest(){A.playChime('quest');},trust(){A.playChime('trust');},
  jump(){if(G.phase!=='living')A.playEffect('foliage',{gain:.25});},
  land(){markFoot({front:true,side:0,strength:1},Math.max(7,P.speed));},
  snap(){A.playEffect('branch-creak',{gain:.5});},
  neigh(){A.playEffect('horse-call',{gain:.55});}
};

/* ================================================================
   6. УПРАВЛЕНИЕ (сенсор)
   ================================================================ */
const IN = { move:new THREE.Vector2(), gallop:false, jump:false, act:false };
const joyBase=$('#joyBase'), joyKnob=$('#joyKnob');
let joyId=null, joyHome={x:0,y:0}, joyOrigin={x:0,y:0}, joyR=68;
const pointers = new Map();
const heldButtons = new Map();
let camPointer=null, pinch=null;

function joyLayout(){
  const r = joyBase.getBoundingClientRect();
  joyHome = {x:r.left+r.width/2, y:r.top+r.height/2};
  joyR = r.width*0.45;
}
window.addEventListener('resize', ()=>{ clearInput(); joyLayout(); resize(); });

function onDown(e){
  if(G.paused || G.phase==='cine') return;
  const t = e.target;
  if(t.closest && t.closest('.btn')) return;
  if(e.pointerType==='mouse' && e.button!==0) return;
  e.preventDefault();
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  try{ e.currentTarget.setPointerCapture(e.pointerId); }catch{}
  const leftZone = e.clientX < window.innerWidth*0.45;
  if(joyId===null && leftZone){
    joyId=e.pointerId;
    joyOrigin={x:e.clientX,y:e.clientY};
    joyBase.style.left = (e.clientX - joyBase.offsetWidth/2)+'px';
    joyBase.style.top  = (e.clientY - joyBase.offsetHeight/2)+'px';
    joyBase.style.bottom='auto'; joyBase.classList.add('active');
  } else if(camPointer===null && !leftZone){
    camPointer=e.pointerId;
  }
  if(pointers.size===2 && joyId===null){
    const p=[...pointers.values()];
    pinch = Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y);
  }
}
function onMove(e){
  if(!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(e.pointerId===joyId){
    let dx=e.clientX-joyOrigin.x, dy=e.clientY-joyOrigin.y;
    const d=Math.hypot(dx,dy), max=joyR;
    if(d>max){ dx=dx/d*max; dy=dy/d*max; }
    joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    IN.move.set(dx/max, dy/max);
  } else if(e.pointerId===camPointer && (joyId!==null || pointers.size===1)){
    cam.yaw   += (e.clientX-prev.x)*0.0055*S.camSens;
    cam.pitch  = clamp(cam.pitch - (e.clientY-prev.y)*0.004*S.camSens, -0.25, 0.85);
    cam.manual = 1.4;
  }
  if(pointers.size===2 && joyId===null && pinch!==null){
    const p=[...pointers.values()];
    const d=Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y);
    cam.dist = clamp(cam.dist - (d-pinch)*0.035, 5.5, 22);
    pinch = d;
  }
}
function onUp(e){
  pointers.delete(e.pointerId);
  if(e.pointerId===joyId){
    joyId=null; IN.move.set(0,0);
    joyKnob.style.transform='translate(0,0)';
    joyBase.classList.remove('active');
    joyBase.style.left=''; joyBase.style.top=''; joyBase.style.bottom='';
  }
  if(e.pointerId===camPointer) camPointer=null;
  if(pointers.size<2) pinch=null;
}
canvas.addEventListener('pointerdown',onDown);
joyBase.addEventListener('pointerdown',onDown);
[canvas,joyBase].forEach(el=>el.addEventListener('lostpointercapture',onUp));
window.addEventListener('pointermove',onMove);
window.addEventListener('pointerup',onUp);
window.addEventListener('pointercancel',onUp);

function hold(el, on, off){
  el.addEventListener('pointerdown', e=>{
    if(G.paused || heldButtons.has(el)) return;
    e.stopPropagation(); e.preventDefault();
    heldButtons.set(el,e.pointerId);
    try{el.setPointerCapture(e.pointerId);}catch{}
    on();
  });
  ['pointerup','lostpointercapture','pointercancel'].forEach(ev=>
    el.addEventListener(ev, e=>{
      e.stopPropagation();
      if(heldButtons.get(el)!==e.pointerId) return;
      heldButtons.delete(el); off && off();
    }));
}
hold($('#btnGallop'), ()=>IN.gallop=true, ()=>IN.gallop=false);
hold($('#btnJump'),   ()=>{ IN.jump=true; }, ()=>{});
$('#btnAct').addEventListener('pointerdown', e=>{ e.stopPropagation(); doInteract(); });

// клавиатура — только запасной вариант для отладки на компьютере
const keys={};
window.addEventListener('keydown',e=>{
  if(G.paused || e.repeat) return;
  keys[e.code]=true;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if(e.code==='Space'){ IN.jump=true; e.preventDefault(); }
  if(e.code==='KeyE') doInteract();
});
window.addEventListener('keyup',e=>{ keys[e.code]=false; });

/* ================================================================
   7. КАМЕРА
   ================================================================ */
const cam = { yaw:Math.PI, pitch:0.22, dist:11.5, manual:0, reunionPan:0, pos:new THREE.Vector3(), look:new THREE.Vector3() };

/* ================================================================
   8. ЛОГИКА ГЕРОЯ
   ================================================================ */
const P = {
  x:20, z:24, y:hAt(20,24), heading:Math.PI, speed:0, vy:0, grounded:true,
  gait:0, gaitPhase:0, lastStep:0, yawRate:0, airX:0, airZ:0, balance:{roll:0,pitch:0}
};
function ridingHeight(x,z){
  return G.phase==='living' && living ? living.heightAt(x,z) : terrainSurface(x,z);
}
function resetTo(x,z){
  cam.reunionPan=0;
  P.yawRate=P.airX=P.airZ=P.balance.roll=P.balance.pitch=0;
  P.x=x; P.z=z; P.y=ridingHeight(x,z); P.vy=0; P.speed=0; P.grounded=true;
  horse.position.set(x,P.y,z);
  slopeQ.setFromUnitVectors(slopeUp,ridingUp(normalAt(x,z),P.heading));
  headingQ.setFromAxisAngle(slopeUp,P.heading);slopeQ.multiply(headingQ);horse.quaternion.copy(slopeQ);
  cam.yaw=P.heading+Math.PI; cam.manual=0;
  cameraLookPoint();
  cam.pos.copy(constrainCameraPosition(cam.look,followCameraPosition(P,cam.yaw,cam.pitch,cam.dist),hAt,cameraBlocks));
  camera.position.copy(cam.pos); camera.lookAt(cam.look);
}
function cameraLookPoint(){
  cam.look.set(P.x,P.y+2.4,P.z);
  const offset=G.phase==='done' ? 3.5 : cam.reunionPan;
  if(offset){
    cam.look.x+=Math.cos(cam.yaw)*offset;
    cam.look.z-=Math.sin(cam.yaw)*offset;
  }
}

/* ================================================================
   9. ЗАДАНИЯ
   ================================================================ */
let QUESTS=CHAPTERS[1].quests;
const storyWorld=createStoryEnvironment(THREE,scene,hAt,{riverX,waterY:WATER_Y});
const cameraBlocks=[...obstacles,...cameraCanopies,...storyWorld.cameraObstacles()];
const convertedStoryMats=new Set();
Object.values(storyWorld.groups.chapters).forEach(g=>g.traverse(o=>{if(o.material?.color && !convertedStoryMats.has(o.material)){o.material.color.convertSRGBToLinear();convertedStoryMats.add(o.material);}}));
function questTarget(){
  if(isDusk()) return duskEpisode().target();
  if(G.phase==='rescue') return rescue.target();
  if(G.phase==='meet') return [alex.position.x,alex.position.z];
  if(['tutorial','done','epilogue','cine','menu'].includes(G.phase)) return null;
  const q = QUESTS[G.quest];
  if(!q) return null;
  if(q.kind==='apples'){
    const a = apples.filter(x=>!x.userData.taken).sort((a,b)=>Math.hypot(P.x-a.userData.bx,P.z-a.userData.bz)-Math.hypot(P.x-b.userData.bx,P.z-b.userData.bz))[0];
    return a ? [a.userData.bx, a.userData.bz] : q.target;
  }
  if(q.id==='storm-ford' && P.x>riverX(-6)+7 && Math.abs(P.z+6)>4) return [riverX(-6)+9,-6];
  return q.target;
}
function updateTracker(){
  $('#btnListen').hidden=!S.voice || !currentCue();
  if(isDusk()){
    storyWorld.setQuest(-1);
    const task=duskEpisode().tracker(), night=G.phase==='trails';
    const title=G.phase==='bell'?'Колокольчик у брода':night?'Звёздная тропа':'Песня долины';
    $('#chapterTag').textContent=G.phase==='bell' && bell.isComplete()
      ? 'У фонаря · '+bell.snapshot().errands.done.length+' / 3'
      : title+' · '+task.mission+' / '+(night?TRAILS_TASKS.length:3);
    $('#log .sub').textContent=title;
    $('#trackTitle').textContent=task.title;
    $('#trackSub').textContent=task.subtitle;
    return;
  }
  if(G.phase==='rescue'){
    storyWorld.setQuest(-1);
    const task=rescue.tracker();
    $('#chapterTag').textContent='Приключение · Спасти табун';
    $('#log .sub').textContent='Спасти табун';
    $('#trackTitle').textContent=task.title;
    $('#trackSub').textContent=task.subtitle;
    return;
  }
  narrateGuide();
  storyWorld.setQuest(['quests'].includes(G.phase)?G.quest:-1);
  $('#chapterTag').textContent='Глава '+G.chapter+' · '+CHAPTERS[G.chapter].title;
  $('#log .sub').textContent=CHAPTERS[G.chapter].title;
  const q = QUESTS[G.quest];
  if(G.phase==='tutorial'){ $('#trackTitle').textContent='Обучение';
    $('#trackSub').textContent=TUT[G.tutStep]?TUT[G.tutStep].s:''; return; }
  if(G.phase==='meet'){ $('#trackTitle').textContent='Познакомиться с Алексом';
    $('#trackSub').textContent='Подходи медленно. Не беги.'; return; }
  if(G.phase==='epilogue'){ $('#trackTitle').textContent='Мы дома'; $('#trackSub').textContent='Гуляй с семьёй. В меню можно повторить любую главу.'; return; }
  if(!q){ $('#trackTitle').textContent='Путешествие'; $('#trackSub').textContent=''; return; }
  let extra = q.s;
  if(q.kind==='apples') extra = `Собрано ${G.apples} из ${G.applesNeeded}. ${q.s}`;
  $('#trackTitle').textContent = q.t;
  $('#trackSub').textContent = extra;
}
function renderLog(){
  const el = $('#questList'); el.innerHTML='';
  if(G.phase==='rescue'||isDusk()){
    const story=isDusk()?duskEpisode():null;
    const tasks=G.phase==='bell'?BELL_TASKS:G.phase==='trails'?TRAILS_TASKS:story?[
      ['Огоньки в траве','Позови жеребёнка. Подойди к нему шагом и немного постой рядом.'],
      ['Три колокольчика','Пробеги с малышом под тремя арками. Послушай, как он тебе отвечает.'],
      ['Песня для мамы','На поляне откликнись на три ноты малыша. Подожди, пока из-за холма покажется табун.']
    ]:[['Найти диких лошадей','Подойди к поляне рядом с лагерем.'],
      ['Проследить за отрядом','Кавалеристы ловят лошадей и ведут их в загон.'],
      ['Открыть загон','Подойди к воротам и толкни засов.'],
      ['Вывести табун','Иди по золотым отметкам на тихую поляну.']];
    if(G.phase==='bell')addRayNote(el,bell.snapshot());
    if(G.phase==='bell'&&bell.isComplete()){
      const {active,done}=bell.snapshot().errands;
      const jobs=[['shop','Пропавшая посылка'],['track','Следы у брода'],['ray','Огни на берегу']];
      for(const [id,label] of jobs){
        const row=document.createElement('div');
        row.className='quest'+(done.includes(id)?' done':active===id?' now':'');
        row.textContent=(done.includes(id)?'✓ ':active===id?'➜ ':'· ')+label;
        el.appendChild(row);
      }
    }
    const index=story?(story.isComplete()?tasks.length:story.tracker().mission-1)
      :['watch','roundup','captive','escape','complete'].indexOf(rescue.stage);
    tasks.forEach(([title,description],i)=>{
      const row=document.createElement('div');row.className='quest'+(i<index?' done':'')+(i===index?' now':'');
      row.innerHTML=`<div class="mk">${i<index?'✓':i+1}</div><div class="tx"><b>${title}</b><span>${description}</span></div>`;
      el.appendChild(row);
    });
    return;
  }
  QUESTS.forEach((q,i)=>{
    const done = G.phase==='epilogue' || i<G.quest, now = !done && i===G.quest;
    const d = document.createElement('div');
    d.className='quest'+(done?' done':'')+(now?' now':'');
    d.innerHTML = `<div class="mk">${done?'✓':(i+1)}</div>
      <div class="tx"><b>${q.t}</b><span>${q.kind==='apples'?`Собрано ${G.apples} из ${G.applesNeeded}`:q.s}</span></div>`;
    el.appendChild(d);
  });
}
let questCooldown=0;
function completeQuest(){
  if(G.paused || G.phase!=='quests' || questCooldown>0) return;
  questCooldown=0.4;
  SFX.quest(); toast('Задание выполнено'); addTrust(6);
  const completed=QUESTS[G.quest];
  if(completed?.effect){storyWorld.applyEffect(completed.effect);companionScenes.trigger(completed.effect,G.chapter);}
  completed?.lines?.forEach(line=>say(line.who,line.text));
  G.questSteps=0; G.quest++;
  if(G.quest>=QUESTS.length){ startFinale(); return; }
  saveCheckpoint(); updateTracker(); hint(QUESTS[G.quest].s);
}

/* --- обучение --- */
const TUT = [
  {s:'Проведи пальцем по джойстику слева — Ветер пойдёт шагом.', check:()=>P.speed>0.4},
  {s:'Проведи пальцем по правой половине экрана — осмотрись вокруг.', check:()=>cam.manual>0},
  {s:'Держи кнопку «Галоп» и беги по равнине.', check:()=>P.speed>7},
  {s:'Перепрыгни бревно: нажми большую кнопку прыжка.', check:()=>!P.grounded},
  {s:'Отлично. Впереди кто-то стоит в траве…', check:()=>true, delay:2.2}
];

/* ================================================================
   10. ВЗАИМОДЕЙСТВИЕ
   ================================================================ */
let actTarget=null;
function nearestAction(){
  if(G.paused) return null;
  if(isDusk()) return duskEpisode().action(P);
  if(G.phase==='rescue') return rescue.action(P);
  if(G.phase==='meet'){
    const d=Math.hypot(P.x-alex.position.x,P.z-alex.position.z);
    return d<4.5 && G.trust>=35 ? {label:'Взять яблоко из руки',fn:acceptApple}:null;
  }
  if(G.phase!=='quests' && G.phase!=='epilogue') return null;
  const q=QUESTS[G.quest];
  if(G.phase==='quests' && q && q.kind==='interact' && Math.hypot(P.x-q.target[0],P.z-q.target[1])<(q.radius || 5.2))
    return {label:q.label,fn:questInteract};
  for(const a of apples){
    if(!a.userData.taken && Math.hypot(P.x-a.userData.bx,P.z-a.userData.bz)<3.4)
      return {label:'Взять яблоко',fn:()=>takeApple(a)};
  }
  if(G.alexFollows && Math.hypot(P.x-alex.position.x,P.z-alex.position.z)<4.5 && P.speed<1.2)
    return {label:'Погладить Ветра',fn:pet};
  return null;
}
function doInteract(){
  if(G.phase==='living')return living.act();
  if(G.paused || questCooldown>0) return;
  const action=nearestAction();
  if(action) action.fn();
}
function takeApple(a){
  if(a.userData.taken || G.paused) return;
  a.userData.taken=true; a.visible=false;
  G.apples++; SFX.pick(); addTrust(5);
  toast('Яблоко +1');
  if(QUESTS[G.quest] && QUESTS[G.quest].kind==='apples' && G.apples>=G.applesNeeded) completeQuest();
  else { updateTracker(); saveCheckpoint(); }
}
function questInteract(){
  const q=QUESTS[G.quest]; if(!q || q.kind!=='interact' || G.phase!=='quests') return;
  G.questSteps++;
  if(q.effect==='foal-freed'){
    G.freeProgress=G.questSteps; SFX.snap();
    originalBranches.slice(0,G.freeProgress*2).forEach(b=>branchGroup.remove(b));
    if(G.questSteps>=(q.steps || 1)){G.foalFreed=true;branchGroup.clear();addTrust(14);SFX.neigh();}
  }
  if(q.effect==='ford-restored' || q.effect==='mountain-obstacle'){
    SFX.snap(); storyWorld.applyEffect(q.effect,G.questSteps);
  }
  if(q.effect==='meadow-rest'){G.stamina=G.staminaMax;SFX.trust();}
  if(q.effect==='reunion' || q.effect==='mountain-call') SFX.neigh();
  if(G.questSteps<(q.steps || 1)){
    hint(q.stepHints?.[G.questSteps-1] || 'Ещё немного, ты помогаешь друзьям.');
    questCooldown=.4;saveCheckpoint(); return;
  }
  completeQuest();
}
function pet(){
  addTrust(4); SFX.trust();companionScenes.trigger('pet-hero',G.chapter);
  say('Алекс', ['Ты уже совсем не боишься.','Ну и чёлка у тебя, Ветер!','Мы найдём твой табун. Обещаю.'][(Math.random()*3)|0]);
}
function acceptApple(){
  if(G.phase!=='meet' || G.paused) return;
  G.phase='quests';
  addTrust(30);
  alex.visible=true; G.alexFollows=true;
  SFX.trust();
  say('Алекс','Держи! А я Алекс. Поищем твоих вместе?');
  updateTracker(); hint(QUESTS[0].s);
  saveCheckpoint();
}
function addTrust(v){
  const before = G.trust;
  G.trust = clamp(G.trust+v, 0, 100);
  if(before<40 && G.trust>=40){ G.staminaMax=140; toast('Новая способность: долгий галоп'); SFX.trust(); }
  if(before<70 && G.trust>=70){ G.jumpPower=9.8; toast('Новая способность: высокий прыжок'); SFX.trust(); }
  if(before<100 && G.trust>=100){ toast('Полное доверие: Ветер бежит рядом сам'); SFX.trust(); }
}

/* ================================================================
   11. ИНТЕРФЕЙС
   ================================================================ */
let hintT=0, toastT=0, dlgT=0;
function hint(t){ if(!S.hints) return; $('#hint').textContent=t; $('#hint').classList.add('on'); hintT=5.5; }
function toast(t){ $('#toast').textContent=t; $('#toast').classList.add('on'); toastT=2.2; }
function say(who,text,id=lineId(text)){
  const show=()=>{
    if(!S.subs || G.phase==='cine')return;
    $('#dlgWho').textContent=who;$('#dlgText').textContent=text;
    $('#dialog').classList.add('on');dlgT=G.phase==='bell'?5.25:4.5;
  };
  // Preserve readable dialogue with a blocked audio context. Defer only
  // when another character actually has the floor.
  const queued=S.voice && id && !!A.cue && /^(story|valley|trails|rescue|bell)-/.test(A.cue);
  if(!queued)show();
  if(S.voice)speech.character(id,queued?show:null);
}
function screen(id,on){ $(id).classList[on?'add':'remove']('on'); }
function pauseGame(p,initial=false){
  G.paused=p;
  if(p){clearInput();speech.clear();A.pause();}
  else A.resume().then(ok=>{
    if(!ok||G.paused)return;
    speech.unlock();
    if(!initial)narrateGuide();
  });
}

/* --- кнопки меню --- */
$('#btnPlay').onclick = ()=>startGame(!!G.activeAdventure && !!G.checkpoint,1,true);
const bellPanel=createBellPanel(document);
const playBell=()=>startValley(!!G.adventures.bellFord && (G.adventures.bellFord.stage!=='complete' || !!G.adventures.bellFord.errands?.active),false,true);
$('#btnBellStart').onclick=$('#btnBell').onclick=playBell;
$('#btnBellAgain').onclick=()=>startValley(false,false,true);
$('#btnBellMenu').onclick=toMenu;
const playTrails=()=>startValley(!!G.adventures.starTrails && G.adventures.starTrails.stage!=='complete',true);
$('#btnTrailsStart').onclick=$('#btnTrails').onclick=$('#btnValleyTrails').onclick=playTrails;
$('#btnTrailsAgain').onclick=()=>startValley(false,true);
$('#btnTrailsMenu').onclick=toMenu;
const playValley=()=>startValley(!!G.adventures.valleySong && G.adventures.valleySong.stage!=='complete');
$('#btnValley').onclick=playValley;
$('#btnValleyStart').onclick=playValley;
$('#btnValleyAgain').onclick=()=>startValley(false);
$('#btnValleyMenu').onclick=toMenu;
$('#btnBellRoam').onclick=$('#btnTrailsRoam').onclick=$('#btnValleyRoam').onclick=()=>{
  screen(duskFinish(),false);$('#hud').classList.add('on');
  resetTo(P.x,P.z);pauseGame(false,true);updateTracker();
};
$('#btnContinue').onclick = ()=>{ if(G.hasSave||G.checkpoint) startGame(true); else startGame(false); };
$('#btnChapters').onclick = ()=>{renderChapters();screen('#chapters',true);};
$('#btnCloseChapters').onclick = ()=>screen('#chapters',false);
const continueRescue=()=>startRescue(!!G.adventures.herdRescue && G.adventures.herdRescue.stage!=='complete');
$('#btnRescue').onclick=continueRescue;
$('#btnRescueStart').onclick=continueRescue;
$('#btnRescueFinish').onclick=continueRescue;
$('#btnRescueAgain').onclick=()=>startRescue(false);
$('#btnRescueMenu').onclick=()=>toMenu();
$('#btnRescueRoam').onclick=()=>{screen('#rescueFinish',false);$('#hud').classList.add('on');pauseGame(false);updateTracker();};
$('#btnSettings1').onclick = $('#btnSettings2').onclick = ()=>{
  screen('#settings',true);
  $('#settings .panel').scrollTop=0;
};
// Auditions use a single short local clip, without starting the gameplay
// mixer or changing the saved voice and music preferences.
let audition=null;
function stopAudition(){
  if(!audition)return;
  audition.media.pause();
  audition.button.setAttribute('aria-pressed','false');
  audition=null;
}
for(const button of document.querySelectorAll('[data-voice]'))button.onclick=()=>{
  const same=audition?.button===button;
  stopAudition();
  const caption=$('#voiceSample');
  if(same){caption.textContent='';return;}
  const id=button.dataset.voice;
  const media=new Audio(import.meta.env.BASE_URL+AUDIO_ASSETS.voice[id]);
  audition={button,media};
  button.setAttribute('aria-pressed','true');
  caption.textContent=AUDIO_CUE_TEXT[id];
  media.onended=()=>{if(audition?.media===media)stopAudition();};
  media.play().catch(()=>{
    if(audition?.media!==media)return;
    stopAudition();caption.textContent='Не удалось включить запись. Попробуй ещё раз.';
  });
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudition();});
$('#btnCloseSettings').onclick = ()=>{
  stopAudition();$('#voiceSample').textContent='';screen('#settings',false);
  if(location.hash==='#voices')history.replaceState(null,'',location.pathname+location.search);
  persist();
};
$('#btnPause').onclick = ()=>{ saveCheckpoint(); pauseGame(true); screen('#pause',true); };
$('#btnResume').onclick = ()=>{ screen('#pause',false); pauseGame(false); };
$('#btnToMenu').onclick = ()=>{ screen('#pause',false); toMenu(); };
$('#btnUnstuck').onclick = ()=>{
  const {route,spawn}=activeLayout();
  const collisions=activeObstacles();
  const point = nearestSafeTrailPoint(route,P.x,P.z,(x,z)=>{
    const ground = hAt(x,z);
    return ground >= WATER_Y+.1 && !collisions.some(o=>o.active!==false && Math.hypot(x-o.x,z-o.z)<o.r+1.5 && ground<o.top+.25);
  }) || spawn;
  resetTo(...point);
  saveCheckpoint();
  screen('#pause',false); pauseGame(false); toast('Ветер вернулся на тропу');
};
$('#btnMap').onclick = ()=>{ drawMap(); pauseGame(true); screen('#map',true); };
$('#btnCloseMap').onclick = ()=>{ screen('#map',false); pauseGame(false); };
$('#btnLog').onclick = ()=>{ renderLog(); pauseGame(true); screen('#log',true); };
$('#btnCloseLog').onclick = ()=>{ screen('#log',false); pauseGame(false); };
$('#btnAgain').onclick = ()=>startGame(false,G.chapter);
$('#btnNextChapter').onclick=()=>startGame(false,G.chapter+1);
$('#btnEpilogue').onclick=()=>{screen('#finish',false);G.phase='epilogue';G.finished=true;$('#hud').classList.add('on');pauseGame(false);storyWorld.setQuest(-1);updateTracker();saveCheckpoint();say('Алекс',CHAPTERS[3].epilogue[0].text);};
$('#btnFinMenu').onclick = ()=>{ screen('#finish',false); toMenu(); };

/* --- настройки --- */
$('#volMusic').oninput=e=>{S.music=e.target.value/100;A.setSettings(S);};
$('#volSfx').oninput=e=>{S.sfx=e.target.value/100;A.setSettings(S);};
$('#camSens').oninput = e=>{ S.camSens=e.target.value/100; };
function updateToggle(id,enabled){
  $(id).classList.toggle('on',enabled);
  $(id).setAttribute('aria-pressed',String(enabled));
}
function tg(id,key,after){
  updateToggle(id,S[key]);
  $(id).addEventListener('click',()=>{
    S[key]=!S[key]; updateToggle(id,S[key]); after&&after(); });
}
tg('#tgHints','hints',()=>{ if(!S.hints) $('#hint').classList.remove('on'); });
tg('#tgSubs','subs',()=>{if(!S.subs)$('#dialog').classList.remove('on');});
tg('#tgGuide','autoGuide');
tg('#tgVoice','voice',()=>{A.setSettings(S);if(!S.voice)speech.clear();$('#btnListen').hidden=!S.voice||!currentCue();});
$('#btnListen').onclick=()=>A.resume().then(ok=>{if(ok&&!G.paused){speech.unlock();narrateGuide(true);}});
tg('#tgEasy','easy',()=>{ toast(S.easy?'Упрощённое управление включено':'Обычное управление'); });
document.querySelectorAll('.seg button').forEach(b=>{
  b.addEventListener('pointerdown',e=>{ e.stopPropagation();
    document.querySelectorAll('.seg button').forEach(x=>x.classList.remove('sel'));
    b.classList.add('sel'); S.quality=+b.dataset.q; applyQuality(); });
});
function applyQuality(){
  renderer.shadowMap.enabled=S.quality>0;
  const resolution=S.quality===2?1024:512;
  if(sun.shadow.mapSize.x!==resolution){
    sun.shadow.mapSize.set(resolution,resolution);
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
  }
  const mobileCap = /iPad|iPhone|Android|Mobile/.test(navigator.userAgent) ? 1.35 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1,1.35,Math.min(1.75,mobileCap)][S.quality]));
  buildGrass(); refreshGrass(P.x,P.z);
}

/* --- сохранения --- */
const storage={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)};
function persist(){
  const ok=writeSave(storage,{checkpoint:G.checkpoint,completedChapters:G.completedChapters,settings:S,
    activeAdventure:G.activeAdventure,adventures:G.adventures});
  if(!ok) hint('Сохранение недоступно. Путешествие можно продолжить в этой вкладке.');
  $('#btnContinue').disabled=!G.checkpoint && !G.activeAdventure;
}
function saveCheckpoint(){
  if(G.phase==='living')return living.save();
  if(isDusk() && duskEpisode()?.group.visible){
    const frame=duskEpisode().snapshot();
    if(!frame)return;
    G.adventures[G.phase==='bell'?'bellFord':G.phase==='trails'?'starTrails':'valleySong']={...frame, player:{x:P.x,z:P.z,heading:P.heading},playTime:G.playTime};
    G.hasSave=true;persist();return;
  }
  if(G.phase==='rescue' && !rescueStarting){
    G.adventures.herdRescue={...rescue.snapshot(),player:{x:P.x,z:P.z,heading:P.heading},playTime:G.playTime};
    G.hasSave=true;persist();return;
  }
  if(!['tutorial','meet','quests','epilogue'].includes(G.phase)) return;
  const quest=G.phase==='epilogue'?QUESTS.length-1:G.quest;
  G.checkpoint={chapter:G.chapter,x:P.x,z:P.z,heading:P.heading,quest,trust:G.trust,
    apples:G.apples,phase:G.phase,tutStep:G.tutStep,
    alexFollows:G.alexFollows,taken:apples.map(a=>a.userData.taken),
    freeProgress:G.freeProgress,questSteps:G.questSteps,foalFreed:G.foalFreed,playTime:G.playTime};
  G.hasSave=true; persist();
}
function loadSave(){
  const saved=readSave(storage);
  if(!saved){ $('#btnContinue').disabled=true; return; }
  G.checkpoint=saved.checkpoint;G.activeAdventure=saved.activeAdventure;G.adventures=saved.adventures;
  G.hasSave=!!saved.checkpoint || !!G.activeAdventure;
  G.completedChapters=saved.completedChapters;
  for(const key of ['music','sfx','camSens','quality']) if(Number.isFinite(saved.settings[key]))
    S[key]=clamp(saved.settings[key],key==='camSens'?0.2:0,key==='quality'?2:key==='camSens'?2:1);
  for(const key of ['hints','subs','voice','autoGuide','easy']) if(typeof saved.settings[key]==='boolean') S[key]=saved.settings[key];
  $('#volMusic').value=S.music*100; $('#volSfx').value=S.sfx*100; $('#camSens').value=S.camSens*100;
  for(const [id,key] of [['#tgHints','hints'],['#tgSubs','subs'],['#tgVoice','voice'],['#tgGuide','autoGuide'],['#tgEasy','easy']]) updateToggle(id,S[key]);
  document.querySelectorAll('[data-q]').forEach(b=>b.classList.toggle('sel',+b.dataset.q===S.quality));
  $('#btnContinue').disabled=!G.hasSave; applyQuality();
}
function resetWorld(){
  companionScenes.reset(G.chapter);escortHintShown=false;
  clearInput(); questCooldown=0; G.quest=0; G.trust=0; G.apples=0; G.freeProgress=0; G.questSteps=0;
  G.foalFreed=false; G.alexFollows=false; G.finished=false; G.playTime=0;
  G.stamina=100; G.staminaMax=100; G.jumpPower=8.2; G.tutStep=0;
  TUT[TUT.length-1].delay=2.2; alex._offered=false;
  alex.visible=false; alex.position.set(13,hAt(13,10),10);
  alex.userData.arms.forEach(a=>a.rotation.x=0);
  foal.visible=true; foal.userData.runAway=false; foal.position.set(-52,hAt(-52,-36),-36);
  originalBranches.forEach(b=>branchGroup.add(b)); branchGroup.visible=true;
  apples.forEach((a,i)=>{a.userData.taken=!CHAPTERS[G.chapter].apples[i];a.visible=!a.userData.taken;});
  herd.visible=false; hoofEffects.clear();
  ['#dialog','#hint','#toast','#cine','#fadeOut'].forEach(id=>$(id).classList.remove('on'));
  G.timeOfDay=CHAPTERS[G.chapter].timeOfDay; cam.pitch=0.22; cam.dist=11.5; cam.manual=0;
}
function applyCheckpoint(checkpoint){
  const c=validateCheckpoint(checkpoint); if(!c) return false;
  configureChapter(c.chapter); resetWorld();
  G.chapter=c.chapter; G.quest=Math.min(c.quest,QUESTS.length-1); G.trust=c.trust;
  G.apples=c.apples; G.phase=c.phase; G.tutStep=c.tutStep;
  G.alexFollows=c.alexFollows; G.freeProgress=c.freeProgress; G.questSteps=c.questSteps; G.foalFreed=c.foalFreed;
  G.playTime=c.playTime;
  G.staminaMax=G.trust>=40?140:100; G.stamina=G.staminaMax; G.jumpPower=G.trust>=70?9.8:8.2;
  apples.forEach((a,i)=>{a.userData.taken=c.taken[i] || !CHAPTERS[c.chapter].apples[i];a.visible=!a.userData.taken;});
  alex.visible=G.alexFollows || G.phase==='meet';
  if(G.alexFollows) alex.position.set(c.x+3,hAt(c.x+3,c.z+2),c.z+2);
  if(G.foalFreed){ branchGroup.clear(); foal.position.set(c.x-4,hAt(c.x-4,c.z+3),c.z+3); }
  else originalBranches.slice(0,G.freeProgress*2).forEach(b=>branchGroup.remove(b));
  for(let i=0;i<G.quest;i++) if(QUESTS[i].effect) storyWorld.applyEffect(QUESTS[i].effect);
  if(G.questSteps && QUESTS[G.quest]?.effect) storyWorld.applyEffect(QUESTS[G.quest].effect,G.questSteps);
  branchGroup.visible=G.chapter===1 && !G.foalFreed; herd.visible=G.chapter===3;
  P.heading=c.heading; resetTo(c.x,c.z); cam.yaw=P.heading+Math.PI;
  return true;
}
function startGame(cont,chapter=1,storyOnly=false){
  if(cont && !storyOnly && G.activeAdventure==='bell-ford' && G.adventures.bellFord){startValley(true,false,true);return;}
  if(cont && !storyOnly && G.activeAdventure==='star-trails' && G.adventures.starTrails){startValley(true,true);return;}
  if(cont && !storyOnly && G.activeAdventure==='valley-song' && G.adventures.valleySong){startValley(true);return;}
  if(!cont && chapter>1 && !G.completedChapters.includes(chapter-1)) return;
  if(cont && !storyOnly && G.activeAdventure==='herd-rescue' && G.adventures.herdRescue){startRescue(true);return;}
  if(G.phase==='rescue'||isDusk())saveCheckpoint();
  stopValley();rescue.stop();G.activeAdventure=null;storyWorld.groups.root.visible=true;herdTrail.visible=true;
  initAudio();
  ['#start','#finish','#rescueFinish','#valleyFinish','#trailsFinish','#bellFinish','#chapters','#pause','#map','#log','#settings'].forEach(id=>screen(id,false));
  $('#hud').classList.add('on'); joyLayout();
  if(cont && G.checkpoint && applyCheckpoint(G.checkpoint)) toast('Продолжаем путь');
  else {
    configureChapter(chapter);resetWorld();
    G.phase=chapter===1?'tutorial':'quests'; G.alexFollows=chapter>1; G.foalFreed=chapter>1;
    G.trust=chapter>1?80:0; G.staminaMax=chapter>1?140:100;G.stamina=G.staminaMax;G.jumpPower=chapter>1?9.8:8.2;
    const [x,z]=CHAPTERS[chapter].spawn; P.heading=chapter===3?Math.PI:chapter===2?0:Math.PI;resetTo(x,z);cam.yaw=P.heading+Math.PI;
    alex.visible=chapter>1;alex.position.set(x+3,hAt(x+3,z),z);
    if(chapter>1) foal.position.set(x-4,hAt(x-4,z+3),z+3);
    branchGroup.visible=chapter===1;herd.visible=chapter===3;
    CHAPTERS[chapter].opening.forEach(line=>say(line.who,line.text));
  }
  pauseGame(false); updateTracker(); saveCheckpoint();
  $('#btnSkipTutorial').hidden=G.phase!=='tutorial';
  if(G.phase!=='epilogue') hint(G.phase==='tutorial'?TUT[G.tutStep].s:QUESTS[G.quest]?.s || 'Подойди к Алексу.');
}
let rescueStarting=false,rescueSaveTimer=0,winDelay=0;
let bell=null,valley=null,trails=null,valleyObstacles=[],valleySaveTimer=0;
const meadow=new THREE.Group();
scene.add(meadow);
function stopValley(){
  valley?.stop();trails?.stop();bell?.stop();bellPanel.clear();
  meadow.visible=false;
  setGroundMaterial(daylightGround);
  if(grassTiles)grassTiles.group.visible=true;
  ranges.visible=true;
  $('#hud').classList.remove('valley','trails','bell','is-shot');
  skyUniforms.dusk.value=skyUniforms.night.value=0;
}
function duskScore(stage){
  if(G.phase==='bell'){
    if(stage==='complete'||stage==='reunion')return stage;
    if(stage==='guide'||stage==='return')return 'lanterns';
    return stage==='escort'||stage==='choose'?'bells':'trust';
  }
  if(G.phase!=='trails'||stage==='complete')return stage;
  return stage==='beacon'?'lanterns':stage==='reunion'?'starlitHome':'starlight';
}
function startValley(cont=false,night=false,ford=false){
  const next=ford?'bell':night?'trails':'valley';
  if(G.phase!==next)saveCheckpoint();
  const saved=cont||ford?G.adventures[ford?'bellFord':night?'starTrails':'valleySong']:null;
  pauseGame(true);initAudio();rescue.stop();stopValley();
  ['#start','#finish','#rescueFinish','#valleyFinish','#trailsFinish','#bellFinish','#chapters','#pause','#map','#log','#settings'].forEach(id=>screen(id,false));
  const options={THREE,scene,hAt,normalAt,makeHorse,hero:horse,onEvent:onValleyEvent};
  if(ford)bell??=createBell(options);
  else if(night)trails??=createTrails(options);
  else valley??=createValleySong(options);
  G.phase=next;G.activeAdventure=ford?'bell-ford':night?'star-trails':'valley-song';
  const episode=duskEpisode();
  valleyObstacles=[...obstacles,...episode.obstacles];
  const actors=[horse,...episode.actors];
  duskGround??=makeValleyMeadow({parent:meadow,route:VALLEY_LAYOUT.route,hAt,size:GSIZE,random:hashRand(1266),clock:windU,actors});
  meadow.visible=true;
  duskGround.userData.setCast(actors,night);
  configureChapter(1,'evening');resetWorld();
  setGroundMaterial(duskGround);
  if(grassTiles)grassTiles.group.visible=false;
  G.timeOfDay=.76;G.playTime=cont?saved?.playTime||0:0;G.trust=100;G.staminaMax=G.stamina=140;G.jumpPower=9.8;
  storyWorld.groups.root.visible=herdTrail.visible=ranges.visible=false;
  alex.visible=foal.visible=herd.visible=branchGroup.visible=false;
  apples.forEach(a=>a.visible=false);
  const spawn=episode.start(saved,ford&&!cont);
  if(ford)G.trust=episode.snapshot().trust;
  cameraBlocks.splice(0,cameraBlocks.length,...obstacles,...cameraCanopies,...episode.cameraObstacles);
  cam.pitch=-.057;cam.dist=10.3;P.heading=spawn.heading;resetTo(spawn.x,spawn.z);
  refreshGrass(P.x,P.z);
  $('#hud').classList.add('on','valley');$('#hud').classList.remove('is-shot');
  $('#btnSkipTutorial').hidden=true;joyLayout();
  $('#hud').classList.toggle('trails',night);
  $('#hud').classList.toggle('bell',ford);
  valleySaveTimer=0;A.setScore(duskScore(spawn.stage));pauseGame(false,true);updateTracker();saveCheckpoint();
}
function onValleyEvent(event){
  if(!isDusk())return;
  if(event.type==='dialog' && (!event.hint||S.autoGuide))say(event.who,event.text,event.id);
  if(event.type==='sound'){
    if(event.cue==='rustle' && G.phase==='bell')A.playEffect('foliage',{gain:.36});
    else if(event.cue==='rustle')SFX.snap();
    else if(event.cue==='hoof')A.playStep('ground',5);
    else soundAt(event);
  }
  if(event.type==='progress'){
    if(G.phase==='bell'){
      G.trust=bell.tracker().trust;
      if(event.stage==='reeds' && cam.manual<=0){
        const [x,z]=BELL_LAYOUT.reeds;
        cam.yaw+=turnDelta(Math.atan2(x-P.x,z-P.z)+Math.PI-cam.yaw);
      }
    }
    A.setScore(duskScore(event.stage));saveCheckpoint();updateTracker();
  }
  if(event.type==='complete'){
    if(G.phase==='bell')bellPanel.finish(bell.snapshot());
    saveCheckpoint();renderChapters();
    $('#hud').classList.remove('on');screen(duskFinish(),true);pauseGame(true);
  }
}
function startRescue(cont=false){
  if(![1,2,3].every(id=>G.completedChapters.includes(id)))return;
  if(G.phase!=='rescue')saveCheckpoint();
  const saved=cont?G.adventures.herdRescue:null;
  rescueStarting=true;winDelay=0;pauseGame(true);initAudio();stopValley();
  ['#start','#finish','#rescueFinish','#valleyFinish','#trailsFinish','#bellFinish','#chapters','#pause','#map','#log','#settings'].forEach(id=>screen(id,false));
  configureChapter(1);resetWorld();
  G.activeAdventure='herd-rescue';G.phase='rescue';G.trust=100;G.staminaMax=140;G.stamina=140;G.jumpPower=9.8;
  G.playTime=saved?.playTime || 0;G.alexFollows=false;G.foalFreed=false;
  storyWorld.groups.root.visible=false;herdTrail.visible=false;
  alex.visible=foal.visible=herd.visible=branchGroup.visible=false;
  apples.forEach(a=>a.visible=false);
  rescue.start(saved);
  cameraBlocks.splice(0,cameraBlocks.length,...obstacles,...cameraCanopies,...rescue.cameraObstacles);
  const spawn=saved?.player || {x:RESCUE_LAYOUT.spawn[0],z:RESCUE_LAYOUT.spawn[1],heading:Math.PI/2};
  P.heading=spawn.heading;resetTo(spawn.x,spawn.z);
  $('#hud').classList.add('on');$('#btnSkipTutorial').hidden=true;joyLayout();
  rescueStarting=false;rescueSaveTimer=0;A.setScore('rescue');pauseGame(false,true);updateTracker();saveCheckpoint();
  say('Ветер',cont?RESCUE_RETURN[rescue.stage]:'В долине чужой отряд. Что они задумали?');
  hint(rescue.tracker().subtitle);
  if(saved?.stage==='complete' && saved.stageTime<4.9)winDelay=Math.max(.1,4.9-saved.stageTime);
}
function finishRescue(){
  saveCheckpoint();renderChapters();
  $('#hud').classList.remove('on');screen('#rescueFinish',true);pauseGame(true);
}
function onRescueEvent(event){
  if(rescueStarting || G.phase!=='rescue')return;
  if(event.type==='dialog')say(event.who,event.text);
  if(event.type==='progress'){saveCheckpoint();updateTracker();}
  if(event.type==='sound'){
    if(event.cue==='rustle')SFX.snap();
    else if(event.cue==='hoof')A.playStep('ground',5);
    else soundAt(event);
  }
  if(event.type==='complete'){
    void A.playAccent('rescue-win');winDelay=S.voice||S.music>0?4.9:0;
    if(!winDelay)finishRescue();
  }
}
function toMenu(){
  endRayVisit?.();
  saveCheckpoint(); pauseGame(true); $('#hud').classList.remove('on');
  ['#pause','#map','#log','#settings','#finish','#rescueFinish','#valleyFinish','#trailsFinish','#bellFinish','#chapters'].forEach(id=>screen(id,false));
  screen('#start',true); $('#cine').classList.remove('on'); G.phase='menu';rescue.stop();stopValley();renderChapters();
  poseTitleScene();
}
function finishTutorial(){
  if(G.phase!=='tutorial') return;
  G.phase='meet'; $('#btnSkipTutorial').hidden=true;
  alex.visible=true; alex.position.set(13,hAt(13,10),10);
  say('Алекс','Эй, ты один? Не бойся, я не обижу.');
  hint('Подойди к Алексу. Постой рядом и возьми яблоко из руки.');
  updateTracker(); saveCheckpoint();
}
$('#btnSkipTutorial').onclick=finishTutorial;
function clearInput(){
  IN.move.set(0,0); IN.gallop=false; IN.jump=false;
  Object.keys(keys).forEach(k=>delete keys[k]);
  pointers.clear(); joyId=null; camPointer=null; pinch=null;
  for(const [el,id] of heldButtons){
    try{el.releasePointerCapture(id);}catch{}
  }
  heldButtons.clear();
  joyKnob.style.transform='translate(0,0)'; joyBase.classList.remove('active');
  joyBase.style.left=''; joyBase.style.top=''; joyBase.style.bottom='';
}
window.addEventListener('blur',()=>{ if(G.phase==='living')return living.blur(); if(!G.paused && G.phase!=='menu'){saveCheckpoint();pauseGame(true);screen('#pause',true);} clearInput(); });
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden) return;
  if(G.phase==='living')return living.blur();
  saveCheckpoint();
  if(!G.paused && G.phase!=='menu'){pauseGame(true);screen('#pause',true);}
  clearInput();
});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();saveCheckpoint();pauseGame(true);$('#errorText').textContent='Графика остановилась. Перезагрузи игру, чтобы продолжить с сохранённого места.';screen('#error',true);});

/* --- карта --- */
function drawMap(){
  const cv=$('#mapCanvas'), g=cv.getContext('2d'), R=110;
  const W=140;
  const off=document.createElement('canvas'); off.width=off.height=W;
  const og=off.getContext('2d');
  const img=og.createImageData(W,W);
  for(let py=0;py<W;py++) for(let px=0;px<W;px++){
    const x=(px/W-0.5)*2*R, z=(py/W-0.5)*2*R, h=hAt(x,z);
    let r,gg,b;
    if(h<WATER_Y+0.25){ r=78; gg=143; b=168; }
    else{
      const t=clamp((h-1.5)/16,0,1);
      r=lerp(126,190,t); gg=lerp(140,170,t); b=lerp(72,140,t);
      const d=Math.abs(x-riverX(z)), rw=riverWidth(z); if(d<rw){ r=78; gg=143; b=168; }
      else if(d<rw+16){ const k=1-(d-rw)/16; r=lerp(r,110,k*0.5); gg=lerp(gg,150,k*0.5); b=lerp(b,80,k*0.5); }
    }
    const i=(py*W+px)*4; img.data[i]=r; img.data[i+1]=gg; img.data[i+2]=b; img.data[i+3]=255;
  }
  og.putImageData(img,0,0);
  const FW=cv.width;
  g.imageSmoothingEnabled=true;
  g.clearRect(0,0,FW,FW);
  g.drawImage(off,0,0,FW,FW);
  const toPx = (x,z)=>[ (x/(2*R)+0.5)*FW, (z/(2*R)+0.5)*FW ];
  if(G.phase==='bell'){
    bellPanel.map(g,FW,toPx,BELL_LAYOUT,bell.snapshot());
  }else if(isDusk()){
    const night=G.phase==='trails',L=TRAILS_LAYOUT;
    const path=night?[L.spawn,...L.prints,...L.flowers,L.branch,...L.stops,L.home]:VALLEY_LAYOUT.route;
    const markers=night?[L.spawn,L.tracks,L.flowers[1],L.branch,L.guide,L.home]:path;
    g.fillStyle=night?'#111945a0':'#20235765';g.fillRect(0,0,FW,FW);
    g.strokeStyle='#ffe2a2';g.lineWidth=4;g.setLineDash([5,7]);g.beginPath();
    path.forEach(([x,z],i)=>{const [mx,my]=toPx(x,z);i?g.lineTo(mx,my):g.moveTo(mx,my);});
    g.stroke();g.setLineDash([]);
    for(const [i,point] of markers.entries()){
      const [x,y]=toPx(...point);
      g.fillStyle='#1f2c48';g.beginPath();g.arc(x,y,13,0,TAU);g.fill();
      g.font='bold 17px sans-serif';g.fillStyle='#ffe2a2';g.textAlign='center';g.fillText((night?['·','1','2','3','4','★']:['·','✧','1','2','3','♫'])[i],x,y+6);
    }
    g.textAlign='start';
  }
  if(G.phase==='rescue'){
    g.strokeStyle='#f5df9a';g.lineWidth=3;g.setLineDash([7,5]);g.beginPath();
    RESCUE_LAYOUT.route.forEach(([x,z],i)=>{const [mx,my]=toPx(x,z);i?g.lineTo(mx,my):g.moveTo(mx,my);});
    g.stroke();g.setLineDash([]);
    for(const [point,label] of [[RESCUE_LAYOUT.gate,'Лагерь'],[RESCUE_LAYOUT.refuge,'Свобода']]){
      const [mx,my]=toPx(...point);g.fillStyle='#243e2b';g.fillRect(mx-5,my-5,10,10);
      g.font='bold 15px sans-serif';g.fillText(label,mx+10,my-8);
    }
  }
  // цель
  const tp = questTarget();
  if(tp){ const [mx,my]=toPx(tp[0],tp[1]);
    g.fillStyle='#F2A93B'; g.beginPath(); g.arc(mx,my,11,0,TAU); g.fill();
    g.strokeStyle='#FBF0D9'; g.lineWidth=3; g.stroke(); }
  // игрок
  const [hx,hy]=toPx(P.x,P.z);
  g.save(); g.translate(hx,hy); g.rotate(-P.heading);
  g.fillStyle='#FBF0D9'; g.beginPath(); g.moveTo(0,-13); g.lineTo(9,10); g.lineTo(0,5); g.lineTo(-9,10);
  g.closePath(); g.fill(); g.restore();
}

/* ================================================================
   12. ФИНАЛЬНАЯ СЦЕНА
   ================================================================ */
let cineT=0, cineStep=0;
let CINE=CHAPTERS[1].cinematic;
function startFinale(){
  G.quest=QUESTS.length-1; saveCheckpoint();
  G.phase='cine';cineT=0;cineStep=-1;
  storyWorld.setQuest(-1);
  $('#hud').classList.remove('on');
  $('#hint').classList.remove('on');
  $('#cineText').classList.remove('on');
  $('#cineText').textContent=QUESTS[G.quest].lines?.[0]?.text||'';
  $('#cineText').classList.toggle('on',S.subs);
  $('#dialog').classList.remove('on');
  cineStart.set(P.x,P.y,P.z);
  cineRunDistance=Math.hypot(97-P.x,-94-P.z);
  if(G.chapter===3){P.heading=Math.atan2(97-P.x,-94-P.z);}
  $('#cine').classList.add('on');
  herd.visible=true;
  clearInput();
  P.speed=0;
  SFX.neigh();
}

/* ================================================================
   13. ГЛАВНЫЙ ЦИКЛ
   ================================================================ */
function resize(){
  const w=window.innerWidth, h=window.innerHeight;
  renderer.setSize(w,h,false);
  camera.aspect=w/h; camera.updateProjectionMatrix();
}
applyQuality(); resize(); joyLayout();
refreshGrass(P.x,P.z);

const clock = new THREE.Clock();
let menuElapsed=0;
function animate(){
  requestAnimationFrame(animate);
  // Slow rendering must not slow the walk to the ford. Limit catch-up after
  // a suspended tab, and keep each collision/physics step at most 50 ms.
  const elapsed=Math.min(clock.getDelta(),0.4);
  // The conversation and puzzle are HTML on top of a still shot.
  if(G.phase==='living'&&G.paused){
    const modal=document.getElementById('lwModal');
    const panel=modal?.firstElementChild;
    if(panel && panel===animate.lastPanel && animate.width===innerWidth && animate.height===innerHeight && animate.hold++>2)return;
    if(panel!==animate.lastPanel||animate.width!==innerWidth||animate.height!==innerHeight)animate.hold=0;
    animate.lastPanel=panel;animate.width=innerWidth;animate.height=innerHeight;
  }else animate.lastPanel=null;
  if(G.phase==='menu'){
    menuElapsed+=elapsed;
    if(menuElapsed<1/15 && renderer.info.render.frame>0)return;
    drawTitleScene(Math.min(menuElapsed,.12));
    menuElapsed=0;
    renderScene();
    return;
  }
  const dt=G.paused && G.phase!=='menu'?0:elapsed;
  const steps=Math.max(1,Math.ceil(dt/0.05));
  let companionFrame;
  for(let i=0;i<steps;i++) companionFrame=updateWorld(dt/steps);
  updateFrame(dt,companionFrame);
  renderScene();
}

function updateWorld(dt){
  // Retain the last family shot while the completion panel is open, including
  // any remaining physics substeps in the frame that opened it.
  if(isDusk() && G.paused && $(duskFinish()).classList.contains('on'))return;
  questCooldown=Math.max(0,questCooldown-dt);
  windU.value += dt;

  if(!G.paused) G.playTime += dt;

  /* --- время суток --- */
  if(G.phase==='cine') G.timeOfDay = Math.min(0.72, G.timeOfDay + dt*0.005);
  else if(!G.paused) G.timeOfDay += dt*0.0016;
  const tod = G.timeOfDay % 1;
  const sunAng = (tod*0.82 + 0.09)*Math.PI;
  // A low eastern break in the clouds, high light at the ford, then a western sunset.
  const elevation = G.chapter === 3 ? .14 : G.chapter === 2 ? .92 : .57;
  const west = G.chapter === 3 ? -43 : 130;
  sun.position.set(Math.cos(sunAng) * west, Math.max(8, Math.sin(sunAng) * 90 * elevation), -85);
  const low = 1 - Math.sin(sunAng) * elevation;
  if(isDusk())sun.position.set(55,22,-78);
  sun.intensity = G.phase==='trails'?1.24:isDusk()?1.7:lerp(1.32, 1.16, low);
  hemi.intensity = isDusk()?.85:lerp(.82, .72, low);
  skyUniforms.sunDir.value.copy(sun.position).normalize();
  skyUniforms.drift.value = (windU.value * .000065) % 1;

  /* --- ввод --- */
  let mvx = IN.move.x, mvy = IN.move.y;
  if(keys['KeyW']||keys['ArrowUp']) mvy=-1;
  if(keys['KeyS']||keys['ArrowDown']) mvy=1;
  if(keys['KeyA']||keys['ArrowLeft']) mvx=-1;
  if(keys['KeyD']||keys['ArrowRight']) mvx=1;
  const galloping=IN.gallop || keys['ShiftLeft'] || keys['ShiftRight'];
  const mag = clamp(Math.hypot(mvx,mvy),0,1);

  const canMove = !G.paused && ['tutorial','meet','quests','epilogue','rescue','valley','trails','bell','living'].includes(G.phase);
  const collisionObjects=activeObstacles();

  /* --- скорость и направление --- */
  let target = 0, headingError=0;
  const previousHeading=P.heading, previousSpeed=P.speed;
  const guided=G.phase==='living'&&canMove?living.steer(dt,mag):null;
  if(guided!==null)target=guided;
  else if(canMove && mag>0.12){
    const wantGallop = (galloping || (S.easy && mag>0.92)) && G.stamina>1;
    target = wantGallop ? 12.0 : (mag>0.62 ? 6.0 : 3.0*mag/0.62);
    if(G.phase==='valley' && valley.stage==='trust' && Math.hypot(P.x-VALLEY_LAYOUT.foal[0],P.z-VALLEY_LAYOUT.foal[1])<12) target=Math.min(target,3.5);
    if(G.phase==='meet' && Math.hypot(P.x-alex.position.x,P.z-alex.position.z)<14) target=Math.min(target,3.0);
    const camDir = Math.atan2(-mvx, -mvy);
    const want = cam.yaw + Math.PI + camDir;
    headingError=turnDelta(want-P.heading);
    if(P.grounded)P.heading=steerOnGround(P.heading,P.yawRate,want,P.speed,dt);
    if(wantGallop) G.stamina = Math.max(0, G.stamina - 20*dt);
  }
  if(target < 7) G.stamina = Math.min(G.staminaMax, G.stamina + (target<0.5?26:13)*dt);
  const forwardX=Math.sin(P.heading),forwardZ=Math.cos(P.heading);
  const grade=canMove && (target>0 || P.speed>0)
    ? (ridingHeight(P.x+.85*forwardX,P.z+.85*forwardZ)-ridingHeight(P.x-.85*forwardX,P.z-.85*forwardZ))/1.7 : 0;
  if(P.grounded)P.speed=ridingStride(P.speed,target,grade,headingError,dt);
  P.yawRate=dt>0?turnDelta(P.heading-previousHeading)/dt:0;
  balanceHorse(P.balance,dt>0?(P.speed-previousSpeed)/dt:0,P.yawRate,P.speed,P.grounded,dt);
  // Keep the run-up velocity through flight, including when the player lets
  // go. Ground speed follows the surface distance along the incline.
  if(P.grounded){
    const horizontal=P.speed/Math.hypot(1,grade);
    P.airX=forwardX*horizontal;P.airZ=forwardZ*horizontal;
  }

  /* --- прыжок --- */
  if(IN.jump){
    IN.jump=false;
    if(P.grounded && canMove){
      P.vy = G.jumpPower*(0.82+0.25*clamp(P.speed/12,0,1));
      P.grounded=false; SFX.jump();
    }
  }
  if(canMove && S.easy && P.grounded && P.speed>5){
    for(const o of collisionObjects){
      if(o.active===false)continue;
      if(G.phase==='living'||isDusk() && duskEpisode().obstacles.includes(o))continue;
      const fx = P.x + Math.sin(P.heading)*3.2, fz = P.z + Math.cos(P.heading)*3.2;
      if(Math.hypot(fx-o.x, fz-o.z) < o.r+0.6){ P.vy=G.jumpPower; P.grounded=false; SFX.jump(); break; }
    }
  }

  /* --- перемещение --- */
  if(canMove || !P.grounded){
    let nx = P.x + P.airX*dt;
    let nz = P.z + P.airZ*dt;
    let blocked=false;
    for(const o of collisionObjects){
      if(o.active===false)continue;
      const d = Math.hypot(nx-o.x, nz-o.z);
      if(d < o.r+1.1 && P.y < o.top){
        const slide=d>.001 && (G.phase==='living' || (isDusk() && duskEpisode().obstacles.includes(o))
          || (P.grounded && grazingContact(nx-P.x,nz-P.z,(nx-o.x)/d,(nz-o.z)/d)));
        if(slide){
          const radius=(o.r+1.101)/d;
          nx=o.x+(nx-o.x)*radius; nz=o.z+(nz-o.z)*radius;
        } else { blocked=true; break; }
      }
    }
    if(!blocked){ P.x = clamp(nx,-105,105); P.z = clamp(nz,-105,105); }
    else {P.speed*=.35;P.airX*=.35;P.airZ*=.35;}
  }
  const gh = ridingHeight(P.x,P.z);
  if(!P.grounded){
    P.vy -= 22*dt; P.y += P.vy*dt;
    if(P.y <= gh){ P.y=gh; P.vy=0; P.grounded=true; SFX.land(); }
  } else {
    P.y = gh;
  }
  // глубокая вода — мягкий возврат
  if(gh < WATER_Y-0.55 && P.grounded){
    const dir = P.x < riverX(P.z) ? -1 : 1;
    P.x += dir*3.2*dt*6; P.speed*=0.6;
    if(Math.random()<0.02) hint('Ищи белые камни у брода. Там мелко, можно идти шагом.');
  }

  horse.position.set(P.x,P.y,P.z);
  horse.userData.travelHeading=P.heading;
  slopeQ.setFromUnitVectors(slopeUp,ridingUp(normalAt(P.x,P.z),P.heading));
  headingQ.setFromAxisAngle(slopeUp,P.heading);slopeQ.multiply(headingQ);
  weightEuler.set(P.balance.pitch,0,P.balance.roll);
  slopeQ.multiply(weightQ.setFromEuler(weightEuler));
  horse.quaternion.slerp(slopeQ,clamp(dt*8,0,1));

  /* --- анимация лошади --- */
  const sp = P.speed;
  const gaitFreq = sp<0.2 ? 0 : lerp(1.5, 2.4, clamp(sp/12,0,1));
  P.gaitPhase += dt*gaitFreq*(0.6+sp*0.16);
  const hu = horse.userData;
  const amp = clamp(sp/6,0,1.25);
  hu.legs.forEach(l=>{
    const ph = (P.gaitPhase + l.phase)*TAU;
    if(P.grounded){
      l.hip.rotation.x = Math.sin(ph)*0.62*amp + (sp<0.2?Math.sin(windU.value*0.6+l.phase)*0.02:0);
      l.knee.rotation.x = Math.max(0, -Math.cos(ph))*0.85*amp;
    } else {
      l.hip.rotation.x = lerp(l.hip.rotation.x, l.back?0.7:-0.75, dt*8);
      l.knee.rotation.x = lerp(l.knee.rotation.x, 1.1, dt*8);
    }
  });
  const bob = Math.sin(P.gaitPhase*TAU*2)*0.09*amp;
  hu.body.position.y = 1.55 + bob;
  hu.neck.rotation.x = -0.06 + Math.sin(P.gaitPhase*TAU)*0.09*amp + (sp>9?-0.14:0);
  hu.head.rotation.x = Math.sin(P.gaitPhase*TAU+1.1)*0.07*amp;
  hu.mane.children.forEach(m=>{
    m.rotation.z = Math.sin(windU.value*3 + m.userData.ph)*0.1*(0.4+amp*0.9);
    m.rotation.x = -0.42 + Math.sin(windU.value*2.4 + m.userData.ph)*0.08*(0.3+amp);
  });
  hu.tail.rotation.x = 0.2 + Math.sin(windU.value*1.8)*0.09 + amp*0.24;
  hu.tail.rotation.z = Math.sin(windU.value*1.3)*0.12;

  /* --- шаги и следы --- */
  if(!horse.userData.hoofContacts && P.grounded && sp>.6){
    const step=Math.floor(P.gaitPhase*2);
    if(step!==P.lastStep){
      P.lastStep=step;
      markFoot({side:step%2?1:-1,front:step%4>1});
    }
  }
  hoofEffects.update(dt);

  const companionFrame=companionScenes.update(dt,{chapter:G.chapter,phase:G.phase,player:P,foalFreed:G.foalFreed,paused:G.paused});

  const escort=escortFrame();

  /* --- Алекс --- */
  if(G.phase==='meet'){
    const d = Math.hypot(P.x-alex.position.x, P.z-alex.position.z);
    alex.rotation.y = Math.atan2(P.x-alex.position.x, P.z-alex.position.z);
    if(d<14){
      if(sp<3.4){ addTrust(dt*(d<7?9:5)); }
      else if(d<9 && sp>7){
        G.trust = Math.max(0, G.trust - dt*16);
        if(Math.random()<0.02) hint('Ветер пугается резких движений. Иди шагом.');
      }
    }
    if(G.trust>=35 && !alex._offered){
      alex._offered=true;
      say('Алекс','Тихо, тихо… Яблоко хочешь? Держи.');
      const ua = alex.userData; ua.arms[1].rotation.x = -1.5;
    }
  }
  if(G.alexFollows && G.phase!=='cine'){
    const goal=escort.goals.alex ?? companionFrame.goals.alex;
    const tx=goal?.x ?? P.x-Math.sin(P.heading)*3.6-Math.cos(P.heading)*1.4;
    const tz=goal?.z ?? P.z-Math.cos(P.heading)*3.6+Math.sin(P.heading)*1.4;
    const dx = tx-alex.position.x, dz = tz-alex.position.z;
    const d = Math.hypot(dx,dz);
    const asp = clamp(d*1.5, 0, goal?.maxSpeed ?? Math.max(3.5, sp*1.05));
    if(d>0.5){
      alex.position.x += dx/d*asp*dt; alex.position.z += dz/d*asp*dt;
      alex.rotation.y = Math.atan2(dx,dz);
    }else if(goal?.heading!==undefined)alex.rotation.y=goal.heading;
    alex.position.y = lerp(alex.position.y, hAt(alex.position.x,alex.position.z), dt*10);
    const ua = alex.userData, w = windU.value*asp*2.2;
    ua.legs[0].rotation.x = Math.sin(w)*0.5*clamp(asp/3,0,1);
    ua.legs[1].rotation.x = -Math.sin(w)*0.5*clamp(asp/3,0,1);
    ua.arms[0].rotation.x = -Math.sin(w)*0.4*clamp(asp/3,0,1);
    ua.arms[1].rotation.x = Math.sin(w)*0.4*clamp(asp/3,0,1);
  }

  /* --- жеребёнок --- */
  if(G.foalFreed && G.phase!=='cine'){
    const goal=escort.goals.foal ?? companionFrame.goals.foal;
    const tx=goal?.x ?? P.x-Math.sin(P.heading)*5, tz=goal?.z ?? P.z-Math.cos(P.heading)*5;
    const dx=tx-foal.position.x,dz=tz-foal.position.z,d=Math.hypot(dx,dz);
    const v=goal?Math.min(goal.maxSpeed,d*1.6):Math.min(12,Math.max(0,d-1)*1.6);
    if(d>(goal?.arrivalRadius ?? 1)){foal.position.x+=dx/d*v*dt;foal.position.z+=dz/d*v*dt;foal.userData.travelHeading=Math.atan2(dx,dz);}
    else if(goal?.heading!==undefined)foal.userData.travelHeading=goal.heading;
    foal.position.y=hAt(foal.position.x,foal.position.z);
    foal.userData.legs.forEach(l=>l.hip.rotation.x=Math.sin(windU.value*6+l.phase*TAU)*Math.min(v/6,1)*.6);
  } else if(foal.userData.runAway){
    foal.position.x -= 6*dt; foal.position.z -= 5*dt;
    foal.position.y = hAt(foal.position.x, foal.position.z);
    foal.userData.travelHeading = Math.atan2(-6,-5);
    foal.userData.legs.forEach(l=>{ l.hip.rotation.x=Math.sin((windU.value*7+l.phase*6))*0.7; });
    if(foal.position.x<-100) foal.visible=false;
  } else {
    foal.userData.head.rotation.x = Math.sin(windU.value*1.2)*0.1;
  }

  /* --- яблоки крутятся --- */
  apples.forEach((a,i)=>{ if(!a.userData.taken){
    a.rotation.y += dt*1.4;
    a.position.y = hAt(a.userData.bx,a.userData.bz)+1.0+Math.sin(windU.value*2+i)*0.14; }});

  /* --- птицы --- */
  birds.forEach(b=>{
    const u=b.userData; u.a += dt*u.sp;
    b.position.set(Math.cos(u.a)*u.r + P.x*0.3, u.y, Math.sin(u.a)*u.r + P.z*0.3);
    b.rotation.set(0, -u.a, Math.sin(windU.value*7+u.r)*0.5);
  });

  /* --- трава --- */
  if(grassTiles?.group.visible && Math.hypot(P.x-grassAnchor.x, P.z-grassAnchor.z) > 10) refreshGrass(P.x,P.z);

  /* --- вода --- */
  water.position.y = WATER_Y + Math.sin(windU.value*0.9)*0.035;
  if(G.phase==='living')living.update(dt);

  /* --- камера --- */
  if(G.phase==='menu') cam.yaw += dt*0.055;
  if(cam.manual>0) cam.manual -= dt;
  else if(sp>1.2){
    let diff = turnDelta(P.heading+Math.PI-cam.yaw);
    cam.yaw += diff*clamp(dt*1.5*clamp(sp/6,0,1),0,0.2);
  }
  if(G.phase==='epilogue') cam.reunionPan*=Math.exp(-dt*3);
  cameraLookPoint();
  const desired=followCameraPosition(P,cam.yaw,cam.pitch,cam.dist,sp);
  if(isDusk()){
    const episode=duskEpisode();
    // Frame the foal beside Veter on the first call. Keep forward input
    // aligned with the trail as the camera slides back behind the rider.
    if(G.phase==='valley' && cam.manual<=0 && (valley.stage==='echo'||valley.stage==='trust')){
      const [x,z]=VALLEY_LAYOUT.spawn;
      const offset=.39*clamp(1-Math.hypot(P.x-x,P.z-z)/9,0,1);
      desired.x+=Math.cos(cam.yaw)*offset*cam.dist;
      desired.z-=Math.sin(cam.yaw)*offset*cam.dist;
    }
    const focus=cam.manual>0?null:episode.focus();
    if(focus){
      cam.look.x=lerp(P.x,focus.x,focus.weight);cam.look.z=lerp(P.z,focus.z,focus.weight);
      cam.look.y=lerp(cam.look.y,hAt(focus.x,focus.z)+(focus.height??2.0),focus.weight);
    }
    const portrait=cam.manual>0?null:G.phase==='bell'
      ?bellPanel.shot(bell,P,BELL_LAYOUT,hAt,dt):episode.portrait();
    const weight=portrait?.weight||0;
    $('#hud').classList.toggle('is-shot',weight>.55);
    if(weight>0){
      const {x,y,z,yaw}=portrait;
      const d=portrait.dist??Math.max(8.35,12.9/camera.aspect);
      cam.look.x=lerp(cam.look.x,x,weight);cam.look.y=lerp(cam.look.y,y,weight);cam.look.z=lerp(cam.look.z,z,weight);
      desired.x=lerp(desired.x,x+Math.sin(yaw)*d,weight);
      desired.y=lerp(desired.y,y+.7,weight);
      desired.z=lerp(desired.z,z+Math.cos(yaw)*d,weight);
    }
  }
  cam.pos.copy(constrainCameraPosition(cam.look,desired,hAt,cameraBlocks));
  camera.position.lerp(cam.pos, clamp(dt*7,0,1));
  camera.position.copy(constrainCameraPosition(cam.look,camera.position,hAt,cameraBlocks));
  camera.lookAt(cam.look);

  if(G.phase==='living')return companionFrame;
  /* --- прогресс сценария --- */
  if(G.phase==='rescue' && !G.paused){
    rescue.update(dt,P);rescueSaveTimer+=dt;
    if(winDelay>0){winDelay=Math.max(0,winDelay-dt);if(!winDelay)finishRescue();}
    if(rescueSaveTimer>=5){rescueSaveTimer=0;saveCheckpoint();}
  }
  if(isDusk() && !G.paused){
    duskEpisode().update(dt,P);valleySaveTimer+=dt;
    if(valleySaveTimer>=5){valleySaveTimer=0;saveCheckpoint();}
  }
  if(G.phase==='tutorial' && !G.paused){
    const st = TUT[G.tutStep];
    if(st && st.check()){
      if(st.delay){ st.delay-=dt; if(st.delay>0){} }
      if(!st.delay || st.delay<=0){
        G.tutStep++;
        if(G.tutStep>=TUT.length){
          finishTutorial();
        } else {
          SFX.pick(); hint(TUT[G.tutStep].s); updateTracker();
        }
      }
    }
  }
  if(G.phase==='meet' && G.trust>=35 && Math.hypot(P.x-alex.position.x,P.z-alex.position.z)<4.2){
    // взаимодействие доступно через кнопку
  }
  if(G.phase==='quests' && !G.paused){
    const q = QUESTS[G.quest];
    if(q && q.kind==='zone'){
      if(Math.hypot(P.x-q.target[0], P.z-q.target[1]) < q.radius){
        if(q.id==='willow-crossing' && !escortFrame().ready){
          if(!escortHintShown){hint('Друзья переходят ручей. Подожди у светлого камня.');escortHintShown=true;}
        }else completeQuest();
      }
    }
    if(q && q.kind==='apples' && G.apples>=G.applesNeeded) completeQuest();
  }

  /* --- финал --- */
  if(G.phase==='cine'){
    cineT += dt;
    const step = Math.floor((cineT-4.65)/4.65);
    if(step!==cineStep && step<CINE.length){
      cineStep=step;
      const el=$('#cineText');el.textContent=CINE[step];el.classList.toggle('on',S.subs);
      if(S.voice)speech.character(currentCue());
    }
    if(G.chapter!==3) cam.yaw+=dt*.12;
    else {
      // Let the family settle into a three-quarter view before the finish
      // panel appears. Leave room on the right and keep Alex in the shot.
      const remaining=(CINE.length+1)*4.65-cineT;
      cam.reunionPan=3.5*(1-THREE.MathUtils.smoothstep(remaining,1,7));
      cam.yaw+=turnDelta(.64-cam.yaw)*(1-Math.exp(-dt*.21));
    }
    cam.pitch=lerp(cam.pitch,.19,dt);
    cam.dist=lerp(cam.dist,G.chapter===3?14+5*cam.reunionPan/3.5:13,dt*.8);
    if(G.chapter===3){
      const {progress:t,speed}=reunionStride(cineRunDistance,cineT);
      P.x=lerp(cineStart.x,97,t); P.z=lerp(cineStart.z,-94,t); P.y=ridingHeight(P.x,P.z);
      P.speed=speed; horse.position.set(P.x,P.y,P.z);horse.userData.travelHeading=P.heading;
      slopeQ.setFromUnitVectors(slopeUp,ridingUp(normalAt(P.x,P.z),P.heading));
      headingQ.setFromAxisAngle(slopeUp,P.heading);slopeQ.multiply(headingQ);
      horse.quaternion.slerp(slopeQ,clamp(dt*8,0,1));
      const formation=companionFrame.formation || companionScenes.reunionGoals();
      if(formation){
        moveCompanionTo(foal,formation.foal,dt);
        moveCompanionTo(alex,formation.alex,dt);
        formation.herd.forEach(goal=>moveCompanionTo(goal.actor,goal,dt));
      }
    }else if(G.chapter===1){
      herd.children.forEach((h,i)=>{h.position.x-=dt*(1+i*.07);h.position.z-=dt*.5;h.position.y=hAt(h.position.x,h.position.z);});
    }
    if(cineT>(CINE.length+1)*4.65+.25 && !G.finished && !G.paused) finishChapter();
  }

  return companionFrame;
}

function playFootfalls(dt){
  if(dt>0 && P.grounded && !G.paused){
    for(const contact of horse.userData.hoofContacts||[])markFoot(contact);
  }
}

function updateFrame(dt,companionFrame){
  if(G.phase==='living'){
    beacon.visible=false;
    living.frame(dt);
    if(P.grounded)horse.position.y=Math.max(P.y,living.heightAt(P.x,P.z));
    cast.update(dt,{speed:P.speed,grounded:P.grounded,phase:G.phase,gesture:!P.speed?'sniff':undefined});
    playFootfalls(dt);
    contactShadows.update(renderer.shadowMap.enabled && !isDusk());return;
  }
  if(isDusk() && G.paused && $(duskFinish()).classList.contains('on'))return;
  A.setEnvironment({dt,chapter:G.chapter,creek:clamp(1-Math.abs(P.x-riverX(P.z))/26,0,1),movement:clamp(P.speed/12,0,1)});
  if(!G.paused && S.voice)speech.tick(dt);
  updateVoiceCaption();

  /* --- UI обновления --- */
  $('#staminaFill').style.width = (G.stamina/G.staminaMax*100)+'%';
  $('#trustFill').style.width = G.trust+'%';
  $('#trustPct').textContent = Math.round(G.trust)+'%';
  $('#btnGallop').classList.toggle('dim', G.stamina<2);

  if(G.phase==='bell')bellPanel.update(bell,P,()=>G.paused || G.phase!=='bell');
  actTarget = G.paused ? null : nearestAction();
  const ab=$('#btnAct'); ab.disabled=questCooldown>0;
  if(actTarget){ ab.textContent=actTarget.label; ab.classList.add('on'); }
  else ab.classList.remove('on');

  if(hintT>0){ hintT-=dt; if(hintT<=0) $('#hint').classList.remove('on'); }
  if(toastT>0){ toastT-=dt; if(toastT<=0) $('#toast').classList.remove('on'); }
  if(dlgT>0){ dlgT-=dt; if(dlgT<=0) $('#dialog').classList.remove('on'); }

  alignCompanion(foal,dt); herd.children.forEach(h=>alignCompanion(h,dt));
  storyWorld.update(dt);
  cast.update(dt,{speed:P.speed,grounded:P.grounded,phase:G.phase,
    gesture:companionFrame.gestures.hero,foalGesture:companionFrame.gestures.foal,
    parentGesture:companionFrame.gestures.parent,foalFreed:G.foalFreed,
    herdGesture:G.phase==='cine' && G.chapter===3?'sniff':'graze',
    alexGesture:companionFrame.gestures.alex ?? (G.phase==='meet' && G.trust>=35?'offer':G.phase==='epilogue'?'wave':undefined)});
  contactShadows.update(renderer.shadowMap.enabled && !isDusk());
  playFootfalls(dt);
  if(isDusk() && !G.paused)duskEpisode().pose(dt);
  updateGuidance();
}

/* --- фон главного меню: живая сцена как на референсе --- */
// The main menu uses the actual animated cast. Keep this view separate from
// quest simulation and the saved player position.
function poseTitleScene(){
  hoofEffects.clear();
  chapterLight(1);
  setGroundMaterial(daylightGround);
  paintLandscape(THREE,groundGeo,1,riverX);
  storyWorld.groups.root.visible=false;
  alex.visible=foal.visible=herd.visible=herdTrail.visible=branchGroup.visible=false;
  apples.forEach(a=>a.visible=false);
  beacon.visible=false;
  P.x=32;P.z=30;P.y=terrainSurface(P.x,P.z);P.heading=-.29;P.speed=0;P.grounded=true;
  horse.position.set(P.x,P.y,P.z);
  slopeQ.setFromUnitVectors(slopeUp,ridingUp(normalAt(P.x,P.z),P.heading));
  horse.quaternion.copy(slopeQ.multiply(headingQ.setFromAxisAngle(slopeUp,P.heading)));
  horse.userData.travelHeading=P.heading;
  sun.position.set(62,44,55);
  sun.intensity=1.32;hemi.intensity=.85;
  skyUniforms.sunDir.value.copy(sun.position).normalize();
  refreshGrass(P.x,P.z);
}
function drawTitleScene(dt){
  windU.value+=dt;
  skyUniforms.drift.value=(windU.value*.000065)%1;
  const angle=1.26+Math.sin(windU.value*.09)*.055;
  const distance=camera.aspect>1.8?9.8:8.65;
  const side=.203*2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov)*.5)*camera.aspect;
  const x=P.x-Math.cos(angle)*side,z=P.z+Math.sin(angle)*side;
  const cx=x+Math.sin(angle)*distance,cz=z+Math.cos(angle)*distance;
  camera.position.set(cx,Math.max(hAt(cx,cz)+1.1,P.y+2.46),cz);
  camera.lookAt(x,P.y+2.05,z);
  cast.update(dt,{speed:0,grounded:true,phase:'menu'});
  contactShadows.update(renderer.shadowMap.enabled && !isDusk());
}

const beacon=new THREE.Group();
const ring=new THREE.Mesh(new THREE.RingGeometry(1.8,2.1,32),new THREE.MeshBasicMaterial({color:0xf2c65b,side:THREE.DoubleSide,transparent:true,opacity:.85,depthWrite:false}));
ring.rotation.x=-Math.PI/2; beacon.add(ring);
const diamond=new THREE.Mesh(new THREE.OctahedronGeometry(.5),new THREE.MeshBasicMaterial({color:0xffde8b}));
diamond.position.y=3.2; beacon.add(diamond);scene.add(beacon);
function updateGuidance(){
  const t=questTarget(); beacon.visible=!!t && !G.paused && ['meet','quests','rescue','valley','trails','bell'].includes(G.phase);
  const el=$('#direction'); el.hidden=!beacon.visible;
  if(!beacon.visible) return;
  if(isDusk())beacon.visible=false;
  // A nearby beacon can sit between the chase camera and Veter. Keep the ground
  // ring and screen guidance, but leave the horse and roundup unobscured.
  diamond.visible=G.phase!=='rescue' || Math.hypot(t[0]-P.x,t[1]-P.z)>=8;
  beacon.position.set(t[0],hAt(...t)+.15,t[1]);diamond.rotation.y=windU.value;
  diamond.position.y=3.1+Math.sin(windU.value*2)*.3;
  const angle=directionAngle(P.x,P.z,t[0],t[1],cam.yaw);
  $('#directionArrow').style.transform=`rotate(${angle}rad)`;
  $('#directionDistance').textContent=Math.hypot(t[0]-P.x,t[1]-P.z)<10?'Рядом':'По тропе';
}
if((import.meta.env.DEV || __TEST_MODE__) && ['localhost','127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('qa')){
  window.__WILD_MUSTANG_TEST__={
    snapshot:()=>({phase:G.phase,chapter:G.chapter,quest:G.quest,tutStep:G.tutStep,
      activeAdventure:G.activeAdventure,rescue:rescue.group.visible?rescue.snapshot():G.adventures.herdRescue,
      rescueVisible:rescue.group.visible,
      bell:bell?.group.visible?bell.snapshot():G.adventures.bellFord,bellVisible:!!bell?.group.visible,
      valley:valley?.group.visible?valley.snapshot():G.adventures.valleySong,valleyVisible:!!valley?.group.visible,
      trails:trails?.group.visible?trails.snapshot():G.adventures.starTrails,trailsVisible:!!trails?.group.visible,
      portrait:isDusk()?duskEpisode().portrait():null,
      trust:G.trust,apples:G.apples,freeProgress:G.freeProgress,foalFreed:G.foalFreed,
      position:{x:P.x,y:P.y,z:P.z},grounded:P.grounded,speed:P.speed,paused:G.paused,
      heading:P.heading,camera:{yaw:cam.yaw,pitch:cam.pitch,dist:cam.dist,
        position:{x:camera.position.x,y:camera.position.y,z:camera.position.z},
        look:{x:cam.look.x,y:cam.look.y,z:cam.look.z}},
      characters:{...cast.status},gaits:cast.horses.map(h=>h.state),
      world:{rescuePieces:branchGroup.children.length,
        heroUp:new THREE.Vector3(0,1,0).applyQuaternion(horse.quaternion).toArray(),
        terrainUp:normalAt(P.x,P.z).toArray()},
      inputs:{x:IN.move.x,y:IN.move.y,gallop:IN.gallop,jump:IN.jump},completedChapters:G.completedChapters.slice(),
      audio:A.status(),presentation:companionScenes.inspect(),
      companions:{foal:{x:foal.position.x,z:foal.position.z,animation:foal.userData.animationState},
        alex:{x:alex.position.x,z:alex.position.z,animation:cast.alex?.root.userData.animation},
        herd:herd.children.map(h=>({x:h.position.x,z:h.position.z,role:h.userData.familyRole,animation:h.userData.animationState}))},
      action:nearestAction()?.label,render:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles},settings:{...S}}),
    teleport:resetTo,target:questTarget,terrain:hAt,
    setInput:({x=0,y=0,gallop=false,jump=false})=>{IN.move.set(x,y);IN.gallop=gallop;IN.jump=jump;},
    living:()=>living?.snapshot(),cameraLook:()=>cam.manual=2,interact:doInteract,save:saveCheckpoint,
    finishCinematic:()=>cineT=(CINE.length+1)*4.65+1,
    objects:()=>({alex:{x:alex.position.x,z:alex.position.z},apples:apples.map(a=>({x:a.userData.bx,z:a.userData.bz,taken:a.userData.taken})),quests:QUESTS.map(q=>({...q})),bell:{layout:BELL_LAYOUT},valley:{layout:VALLEY_LAYOUT},trails:{layout:TRAILS_LAYOUT},obstacles:activeObstacles().filter(o=>o.active!==false).map(o=>({...o})),rescue:{layout:RESCUE_LAYOUT}})
  };
}

const cineStart=new THREE.Vector3();
let cineRunDistance=0;
const cast=attachCharacters({THREE,horse,foal,herd,alex,groundHeight:ridingHeight});
const companionScenes=createCompanionScenes({THREE,horse,foal,alex,herd,hAt,
  isSafeGoal:goal=>!obstacles.some(o=>Math.hypot(goal.x-o.x,goal.z-o.z)<o.r+goal.radius+.2 && goal.y<o.top)});
const rescue=createHerdRescue({THREE,scene,hAt,normalAt,makeHorse,onEvent:onRescueEvent});
const rescueObstacles=[...obstacles,...rescue.obstacles];
function escortFrame(){
  return fordEscort(P,{foal,alex},{chapter:G.chapter,phase:G.phase,questId:QUESTS[G.quest]?.id,
    riverX,riverWidth,hAt,waterY:WATER_Y,isSafeGoal:goal=>!obstacles.some(o=>Math.hypot(goal.x-o.x,goal.z-o.z)<o.r+goal.radius+.2 && goal.y<o.top)});
}
function moveCompanionTo(actor,goal,dt){
  if(!goal||!dt)return;
  const dx=goal.x-actor.position.x,dz=goal.z-actor.position.z,d=Math.hypot(dx,dz);
  if(d>goal.arrivalRadius){
    const step=Math.min(d,goal.maxSpeed*dt);actor.position.x+=dx/d*step;actor.position.z+=dz/d*step;
    const heading=Math.atan2(dx,dz);if(actor===alex)actor.rotation.y=heading;else actor.userData.travelHeading=heading;
  }else if(goal.heading!==undefined){if(actor===alex)actor.rotation.y=goal.heading;else actor.userData.travelHeading=goal.heading;}
  actor.position.y=hAt(actor.position.x,actor.position.z);
}
const weightEuler=new THREE.Euler(),weightQ=new THREE.Quaternion();
const slopeUp=new THREE.Vector3(0,1,0),slopeQ=new THREE.Quaternion(),headingQ=new THREE.Quaternion();
function alignCompanion(actor,dt){
  if(!dt || !actor.visible) return;
  slopeQ.setFromUnitVectors(slopeUp,normalAt(actor.position.x,actor.position.z));
  headingQ.setFromAxisAngle(slopeUp,actor.userData.travelHeading ?? actor.rotation.y);
  slopeQ.multiply(headingQ);actor.quaternion.slerp(slopeQ,Math.min(1,dt*8));
}
const contactShadows=createContactShadows(THREE,scene,[{actor:horse,width:2.8,length:4.2},{actor:foal,width:1.5,length:2.3},{actor:alex,width:1.1,length:1.1},...herd.children.map(actor=>({actor,width:2.6,length:3.8}))],ridingHeight,normalAt,sun);
function configureChapter(id,style=id){
  G.chapter=id; QUESTS=CHAPTERS[id].quests; CINE=CHAPTERS[id].cinematic;
  cameraBlocks.splice(0,cameraBlocks.length,...obstacles,...cameraCanopies,...storyWorld.cameraObstacles(id));
  chapterLight(style);
  paintLandscape(THREE,groundGeo,style,riverX);
  if(grass){
    const tones=LANDSCAPE_STYLES[style],pale=new THREE.Color(0xffffff);
    const dark=new THREE.Color(tones.grassDark).convertSRGBToLinear().lerp(pale,.24);
    const light=new THREE.Color(tones.grassLight).convertSRGBToLinear().lerp(pale,.52);
    const p=grass.geometry.attributes.position,c=grass.geometry.attributes.color,tint=new THREE.Color();
    for(let i=0;i<p.count;i++){const t=clamp(p.getY(i)/1.5,0,1);tint.copy(dark).lerp(light,t*t);c.setXYZ(i,tint.r,tint.g,tint.b);}
    grassTiles.recolor();
  }
  storyWorld.setChapter(id);
  const positions=CHAPTERS[id].apples;
  apples.forEach((a,i)=>{const p=positions[i]; a.visible=!!p; a.userData.taken=!p;
    if(p){a.userData.bx=p[0];a.userData.bz=p[1];a.position.set(p[0],hAt(...p)+1,p[1]);}});
  G.applesNeeded=positions.length;
  herd.children.forEach((h,i)=>{
    const x=id===3?97+Math.cos(i*TAU/5)*8:-95-i*2;
    const z=id===3?-94+Math.sin(i*TAU/5)*8:-95-i*3;
    h.position.set(x,hAt(x,z),z);h.rotation.y=id===3?Math.PI:.75*Math.PI;h.userData.travelHeading=h.rotation.y;
  });
}
function renderChapters(){
  document.querySelectorAll('[data-chapter]').forEach(b=>{
    const id=+b.dataset.chapter,done=G.completedChapters.includes(id),unlocked=id===1||G.completedChapters.includes(id-1);
    b.disabled=!unlocked;b.classList.toggle('done',done);b.classList.toggle('now',id===G.chapter && !G.activeAdventure);
    b.querySelector('span').textContent=done?'Пройдено. Можно повторить.':unlocked?'Можно начать.':'Сначала пройди главу '+(id-1)+'.';
  });
  const unlocked=[1,2,3].every(id=>G.completedChapters.includes(id));
  const song=G.adventures.valleySong;
  $('#btnValley').classList.toggle('done',song?.stage==='complete');
  $('#btnValley').classList.toggle('now',G.activeAdventure==='valley-song');
  $('#btnValley span').textContent=song?.stage==='complete'?'Мама нашлась. Можно спеть ещё раз.':song?'Продолжить с последней встречи.':'Найди малыша и сыграй с ним песню.';
  const continuing=G.activeAdventure==='valley-song' && song?.stage!=='complete';
  $('#btnValleyStart').hidden=continuing;
  const night=G.adventures.starTrails, nightActive=G.activeAdventure==='star-trails';
  const nightDone=night?.stage==='complete', nightResume=nightActive&&!nightDone;
  $('#btnTrailsStart').hidden=nightResume;
  $('#btnTrailsStart span').textContent=nightDone?'Звёздная тропа · Ещё раз':night?'Звёздная тропа · Продолжить':'Звёздная тропа';
  $('#btnTrails').classList.toggle('done',nightDone);
  $('#btnTrails').classList.toggle('now',nightActive);
  $('#btnTrails span').textContent=nightDone?'Табун увидел твою звезду. Сыграть ещё раз.':night?'Вернуться к светящимся следам.':'Пять заданий под звёздами. Можно играть сразу.';
  $('#btnValleyTrails').textContent=nightDone?'Звёздная тропа · Ещё раз':night?'Продолжить Звёздную тропу':'Дальше · Звёздная тропа';
  const ford=G.adventures.bellFord,fordActive=G.activeAdventure==='bell-ford';
  const fordDone=ford?.stage==='complete'&&!ford.errands?.active,fordResume=fordActive&&!fordDone;
  $('#btnBellStart').hidden=fordResume;
  $('#btnBellStart span').textContent=fordDone?'У брода · Ещё раз':ford?'К броду · Продолжить':'Колокольчик у брода';
  $('#btnBell').classList.toggle('done',fordDone);
  $('#btnBell').classList.toggle('now',fordActive);
  $('#btnBell span').textContent=bellPanel.chapter(ford);
  $('#btnContinue').classList.toggle('primary',continuing||nightResume||fordResume);
  $('#btnBellStart').classList.toggle('primary',!fordDone&&!continuing&&!nightResume);
  $('#btnTrailsStart').classList.toggle('primary',fordDone&&!nightDone&&!continuing);
  $('#btnValleyStart').classList.toggle('primary',fordDone&&nightDone&&!nightResume);
  $('#startBtns').classList.toggle('many',unlocked || !!G.checkpoint || !!G.activeAdventure);
  $('#btnValleyStart span').textContent=song?.stage==='complete'?'Песня долины · Ещё раз':'Песня долины';
  $('#btnContinue span').textContent=fordActive?(fordResume?'К броду · Продолжить':'К фонарю Рэя'):nightActive?(nightResume?'Звёздная тропа · Продолжить':'Гулять под звёздами'):G.activeAdventure==='valley-song'?(continuing?'Песня долины · Продолжить':'Гулять с табуном'):G.activeAdventure==='herd-rescue'?'Продолжить спасение':'Продолжить путь';
  $('#btnPlay span').textContent=G.activeAdventure&&G.checkpoint?'Вернуться к основной истории':G.checkpoint?'Начать сначала':'Дорога домой';
  const saved=G.adventures.herdRescue;
  $('#btnRescue').disabled=!unlocked;$('#btnRescueStart').hidden=!unlocked;
  $('#btnRescue').classList.toggle('done',saved?.stage==='complete');
  $('#btnRescue').classList.toggle('now',G.activeAdventure==='herd-rescue');
  $('#btnRescue span').textContent=!unlocked?'Откроется после третьей главы.':saved?.stage==='complete'?'Табун свободен. Можно повторить.':saved?'Продолжить спасение табуна.':'Капитан, лассо и дорога на волю.';
}
document.querySelectorAll('[data-chapter]').forEach(b=>b.onclick=()=>startGame(false,+b.dataset.chapter));
function finishChapter(){
  G.finished=true;
  if(!G.completedChapters.includes(G.chapter)) G.completedChapters.push(G.chapter);
  if(G.chapter<3){
    const [x,z]=CHAPTERS[G.chapter+1].spawn;
    G.checkpoint={chapter:G.chapter+1,x,z,heading:0,quest:0,trust:80,apples:0,taken:[false,false,false],
      phase:'quests',alexFollows:true,foalFreed:true,freeProgress:0,questSteps:0,tutStep:0,playTime:0};
  } else {G.phase='epilogue';saveCheckpoint();}
  persist();renderChapters();
  $('#cine').classList.remove('on');$('#hud').classList.remove('on');
  $('#finish h2').textContent=G.chapter===3?'Мы дома':G.chapter===1?'Мы идём вместе':'Малыш снова смелый';
  $('#finish .sub').textContent=CHAPTERS[G.chapter].ending;
  $('#finTrust').textContent=Math.round(G.trust)+'%';$('#finApples').textContent=G.chapter===1?G.apples+' из 3':'Друзья сыты';
  $('#finTime').textContent=Math.floor(G.playTime/60)+' мин '+Math.floor(G.playTime%60)+' сек';
  $('#btnNextChapter').hidden=G.chapter===3; $('#btnNextChapter').textContent=G.chapter===1?'К белым камням →':'К дальним горам →';
  $('#finishDetails').open=false;
  $('#btnEpilogue').hidden=G.chapter!==3; screen('#finish',true);G.phase='done';pauseGame(true);
  $('#btnRescueFinish').hidden=G.chapter!==3;
  if(G.chapter===3){cam.dist=19;cam.pitch=.19;cam.reunionPan=3.5;}
  else {cam.dist=16;cam.pitch=.32;}
  cameraLookPoint();
  cam.pos.copy(constrainCameraPosition(cam.look,followCameraPosition(P,cam.yaw,cam.pitch,cam.dist),hAt,cameraBlocks));
  camera.position.copy(cam.pos);camera.lookAt(cam.look);
}

/* --- старт --- */
let loaded=0;
const li=setInterval(()=>{loaded=Math.min(90,loaded+8);$('#loadBar').style.width=loaded+'%';},110);
let loadingDone=false;
function revealGame(){
  if(loadingDone) return;loadingDone=true;clearInterval(li);$('#loadBar').style.width='100%';
  const loading=$('#loading');if(loading){loading.style.opacity=0;setTimeout(()=>loading.remove(),500);}
}
cast.ready.then(()=>{
  for(const actor of [horse,foal,alex,herd])actor.traverse(part=>{if(part.isSkinnedMesh)part.castShadow=true;});
  revealGame();
});
// If the network stalls, the original playable models remain available.
setTimeout(revealGame,15000);
function livingLabel(){
  const s=readLiving(storage);
  $('#btnLiving small').textContent=s.ending?'Свободная прогулка':s.index?'Продолжить · Глава '+s.chapter:'Новая история · 10 глав';
}
function leaveLiving(){
  living.stop();
  $('#hud').classList.remove('living','lw-reading');
  sharedProps.visible=true;
  G.phase='menu';toMenu();livingLabel();
}
$('#btnLiving').onclick=()=>{
  if(G.phase!=='menu')return;
  pauseGame(true);rescue.stop();stopValley();
  configureChapter(1);resetWorld();
  living??=createLivingWorld({THREE,scene,hAt,groundHeight:terrainSurface,riverX,riverWidth,player:P,settings:S,legacy:G,storage,
    hemi,sun,camera,cam,skyUniforms,windU,makeHorse,resetTo,asset:path=>import.meta.env.BASE_URL+path,
    setPause:value=>{G.paused=value;clearInput();$('#hud').classList.toggle('lw-reading',value);},
    leave:leaveLiving,jump:()=>{IN.jump=true;}});
  G.phase='living';
  cameraBlocks.splice(0,cameraBlocks.length,...living.cameraObstacles);
  sharedProps.visible=storyWorld.groups.root.visible=herdTrail.visible=false;
  alex.visible=foal.visible=herd.visible=branchGroup.visible=false;
  apples.forEach(a=>a.visible=false);
  screen('#start',false);$('#hud').classList.add('on','living');
  $('#btnSkipTutorial').hidden=true;joyLayout();
  living.start();refreshGrass(P.x,P.z);
};
loadSave();
poseTitleScene();
livingLabel();
renderChapters();
updateTracker();
const endRayVisit=startRayVisit({
  getState:()=>bell.snapshot(),canOpen:()=>G.phase==='bell'&&!G.paused,
  start:()=>startValley(!!G.adventures.bellFord,false,true),
  freeze:()=>{saveCheckpoint();pauseGame(true);},
  resume:()=>{if(G.phase==='bell' && !document.hidden)pauseGame(false);
    else if(document.hidden)screen('#pause',true);}
});
if(location.hash==='#voices'){
  screen('#settings',true);
  requestAnimationFrame(()=>{
    const panel=$('#settings .panel');
    panel.scrollTop=panel.scrollHeight;
  });
}
animate();
})();
