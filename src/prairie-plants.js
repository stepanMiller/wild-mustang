// Folded boughs expose different profiles as the rider orbits. Several hundred
// little leaves share each cutout; no sorting or draw per leaf is necessary.
import * as THREE from 'three';
import { prairieMap } from './prairie-maps.js';

function sprays(count, dimensions, grass = false, folded = true) {
  const positions = [], uv = [], normals = [], colors = [], indices = [];
  const columns=folded?[0,.5,1]:[0,1];
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996, ca = Math.cos(a), sa = Math.sin(a);
    const {radius, width, bottom, top, lean} = dimensions(i);
    const base = positions.length / 3;
    for (const v of [0,1]) for (const u of columns) {
      const side = (u * 2 - 1) * width;
      const depth = radius + lean * v + (.5 - Math.abs(u - .5)) * width * .46;
      positions.push(ca * depth - sa * side, bottom + (top - bottom) * v, sa * depth + ca * side);
      uv.push(grass?u*.5:u,v);
      // A rounded crown shades continuously across crossing leaves.
      const outward = grass ? .08 : .56;
      normals.push(ca*outward, Math.sqrt(1-outward*outward), sa*outward);
      const light = grass ? 1 : .68 + .29*v + .03*Math.cos(a);
      colors.push(light, light, light);
    }
    for (let j=0;j<columns.length-1;j++) {
      const k=base+j, top=k+columns.length;
      indices.push(k,k+1,top,k+1,top+1,top);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return geometry;
}

export function crownGeometry() {
  return sprays(9, i=>({
    radius:.23+.23*Math.sin(i*2.7), width:.78+.18*Math.sin(i*.9),
    bottom:-.97+.16*Math.cos(i*1.4), top:.72+.34*Math.sin(i*.72), lean:.23,
  }));
}

export function coniferWhorlGeometry() {
  return sprays(6, i=>({radius:.03,width:.99,bottom:-.53+.05*Math.cos(i*4),top:.54,lean:-.035}));
}

export function willowSprayGeometry() {
  return sprays(7, i=>({radius:.19,width:.49,bottom:-1+.12*Math.cos(i*4),top:.8,lean:.48}));
}

export function grassTuftGeometry() {
  return sprays(2,i=>({radius:0,width:.52,bottom:-.055,top:1.21-i*.14,lean:.075}), true);
}

export function foliageMaterial(name = 'cottonwood') {
  const map=prairieMap(THREE,name);
  if(map && name==='bluestem')map.encoding=THREE.sRGBEncoding;
  const material=new THREE.MeshLambertMaterial({
    map, vertexColors:true, alphaTest:.14,
    side:THREE.DoubleSide, alphaToCoverage:true
  });
  // Leaf and blade normals describe a whole rounded tuft. Reversing those
  // normals on the far side of each card would light its leaves from the soil.
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <lights_lambert_vertex>',`
      #include <lights_lambert_vertex>
      #ifdef DOUBLE_SIDED
        vLightBack=vLightFront;
        vIndirectBack=vIndirectFront;
      #endif
    `);
  };
  return material;
}

// In Three r128 one InstancedMesh has no per-instance frustum culling.
// Batch static plants by area, with conservative bounds over every instance.
export function prairiePatches(source, cellSize) {
  const group=new THREE.Group(), cells=new Map();
  const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),color=new THREE.Color();
  const geometry=source.geometry;
  geometry.computeBoundingBox();
  const box=new THREE.Box3();
  for(let i=0;i<source.count;i++){
    source.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix);
    const key=Math.floor(position.x/cellSize)+','+Math.floor(position.z/cellSize);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(i);
  }
  for(const members of cells.values()){
    // The base geometry is small. The patch's bound includes its instances.
    const geo=geometry.clone(),bounds=new THREE.Box3();
    const patch=new THREE.InstancedMesh(geo,source.material,members.length);
    members.forEach((member,i)=>{
      source.getMatrixAt(member,matrix);patch.setMatrixAt(i,matrix);
      if(source.instanceColor){source.getColorAt(member,color);patch.setColorAt(i,color);}
      bounds.union(box.copy(geometry.boundingBox).applyMatrix4(matrix));
    });
    geo.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
    patch.frustumCulled=true;
    group.add(patch);
  }
  return group;
}

// Vegetation continues well beyond the rideable boundary. River stands and
// windbreaks break the skyline; only low, passable scrub grows inside the map.
export function prairieGroves(heightAt, riverX, random) {
  const group=new THREE.Group(), leaves=[], trunks=[];
  const color=new THREE.Color(), pose=new THREE.Object3D();
  function stand(x,z,scale) {
    const y=heightAt(x,z), a=random()*6.283, h=4.7*scale;
    trunks.push([x,y+h*.43,z,.43*scale,h*.86,.39*scale,a,0x6a5b49]);
    for(let i=0;i<5;i++) {
      const angle=i*2.4+a, r=(i<4?.96:.18)*scale;
      const tone=[0x667554,0x7e895b,0x929861,0x788459,0x93966e][i];
      leaves.push([x+Math.cos(angle)*r,y+h*(.78+random()*.19),z+Math.sin(angle)*r,
        scale*1.78,scale*(1.28+random()*.39),scale*1.51,angle,tone]);
    }
  }
  for(let i=0;i<32;i++) {
    const a=random()*Math.PI*2;
    const x=Math.cos(a)*(128+random()*52),z=Math.sin(a)*(128+random()*52);
    if(Math.max(Math.abs(x),Math.abs(z))<114 || heightAt(x,z)<1.9)continue;
    const count=2+Math.floor(random()*6);
    for(let j=0;j<count;j++)
      stand(x+(random()-.5)*15,z+(random()-.5)*11,.53+random()*.73);
  }
  for(const direction of [-1,1])for(let i=0;i<24;i++) {
    const z=direction*(113+random()*65),x=riverX(z)+(random()<.5?-1:1)*(5+random()*4);
    stand(x,z,.5+random()*.54);
  }
  for(let i=0;i<550;i++) {
    const a=random()*Math.PI*2,r=54+random()*142,x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(heightAt(x,z)<2 || Math.max(Math.abs(x),Math.abs(z))<84)continue;
    const spin=random()*Math.PI, shade=random()<.54?0x89916d:0x9a9670;
    for(let j=0;j<3;j++) {
      const ox=x+(random()-.5)*5,oz=z+(random()-.5)*4,s=.42+random()*.7;
      leaves.push([ox,heightAt(ox,oz)+s*.4,oz,1.18*s,.62*s,.96*s,spin+j,shade]);
    }
  }
  // Two crossed sprays suffice at these viewing distances.
  const leavesGeo=sprays(2,()=>({radius:.03,width:1.05,bottom:-.78,top:1.07,lean:.12}),false,false);
  for(const [list,geo,mat] of [[leaves,leavesGeo,foliageMaterial()], [trunks,
    new THREE.CylinderGeometry(.59,1,1,5,1,true),new THREE.MeshLambertMaterial()]]) {
    const mesh=new THREE.InstancedMesh(geo,mat,list.length);
    list.forEach(([x,y,z,w,h,d,angle,tone],i)=>{
      pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.y=angle;pose.updateMatrix();
      mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,color.setHex(tone).convertSRGBToLinear());
    });
    group.add(prairiePatches(mesh,80));
  }
  return group;
}
