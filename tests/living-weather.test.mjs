import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWeather } from '../src/living/weather.js';

function buildScene(){
  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0x455abc,.005);
  const skyUniforms={sunDir:{value:new THREE.Vector3(1,2,3)},dusk:{value:1}};
  const original=new THREE.Mesh(new THREE.SphereGeometry(1),new THREE.ShaderMaterial({uniforms:skyUniforms}));
  const sun=new THREE.DirectionalLight(0xffffdc,2.2);
  const hemi=new THREE.HemisphereLight(0xffffff,0xaa22df,.52);
  scene.add(original,sun,hemi);
  const camera=new THREE.PerspectiveCamera();
  const weather=createWeather({THREE,scene,hemi,sun,camera,skyUniforms,hAt:()=>3,riverX:()=>0,riverWidth:()=>5});
  scene.add(weather.group);
  const snapshot=()=>[
    original.visible,skyUniforms.dusk.value,skyUniforms.sunDir.value.toArray(),scene.fog.color.toArray(),scene.fog.density,
    sun.position.toArray(),sun.intensity,sun.color.toArray(),hemi.color.toArray(),hemi.groundColor.toArray(),hemi.intensity
  ];
  const player={x:22,y:3,z:-32,heading:0,grounded:true,speed:0};
  return {weather,snapshot,player,original,hemi};
}

test('leaving Living World restores the previous sky and chapter lighting, even on re-entry',()=>{
  const {weather,snapshot,player,original,hemi}=buildScene();
  assert.equal(weather.group.visible,false);
  for(let i=0;i<2;i++){
    const before=snapshot();
    weather.update(14,0,player,{chapter:1});
    assert.equal(original.visible,false);
    assert.equal(weather.group.visible,true);
    assert.notDeepEqual(snapshot(),before);
    weather.stop();
    weather.stop();
    assert.deepEqual(snapshot(),before);
    assert.equal(weather.group.visible,false);
    original.visible=false;
    hemi.intensity=.84;
  }
});

test('sky, flock and particles reuse three active draws across rain, dawn and the festival',()=>{
  const {weather,player,snapshot}=buildScene();
  const get=name=>weather.group.getObjectByName(name);
  const sky=get('prairie-sky').material.uniforms;
  const motes=get('trail-dust-and-fireflies').geometry;
  const bird=get('prairie-swifts'),rain=get('summer-shower');
  weather.update(0,0,player,{chapter:1});
  const initial=snapshot(), bank=sky.clouds.value, normal=motes.drawRange.count;
  const start=bird.geometry.attributes.position.array.slice();
  weather.update(120,.03,player,{chapter:1});
  assert.notDeepEqual(snapshot(),initial);
  assert.notDeepEqual(bird.geometry.attributes.position.array,start);
  player.speed=10;
  for(let chapter=1;chapter<=10;chapter++){
    for(let i=0;i<60;i++)weather.update(chapter*25+i*.05,.05,player,{chapter});
    assert.equal(weather.group.children.filter(o=>o.visible).length,3);
    assert.equal(rain.visible,chapter===7);
    assert.equal(bird.visible,chapter!==7);
    assert.equal(sky.bow.value,Number(chapter===8));
    assert.equal(motes.drawRange.count>normal,chapter===10);
    assert.equal(sky.clouds.value,bank);
    for(const obj of weather.group.children){
      assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite));
    }
  }
  const hasDust=()=>motes.attributes.style.array.slice(0,32*3).some((v,i)=>i%3===1&&v>0);
  assert.equal(hasDust(),true);
  player.grounded=false;
  for(let i=0;i<40;i++)weather.update(300+i*.05,.05,player,{chapter:10,ending:'wild'});
  assert.equal(hasDust(),false);
});
