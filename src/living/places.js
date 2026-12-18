import {workshop} from './place-workshop.js';
import {town,depot,fort} from './place-town.js';
import {rail} from './place-rail.js';
import {spring,ford,meadow,canyon} from './place-landforms.js';
import {paths} from './place-paths.js';
import {storyPlaces} from './place-story.js';

// No global random state or loaders. Building the world never changes the
// random sequence used by the main campaign or schedules.
export function createPlaces({THREE:T,scene,hAt,groundHeight=hAt,riverX,riverWidth}){
  const group=new T.Group();
  group.name='LivingWorld';
  let seed=0xc0ffee;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const obstacles=[],waypostBounds=[];
  const block=(x,z,r,height)=>obstacles.push({x,z,r,top:hAt(x,z)+height});
  const kit={...workshop(T,group),T,group,block,hAt,groundHeight,rand,riverX,riverWidth};
  town(kit);fort(kit);depot(kit);
  const steam=rail(kit);
  meadow(kit);canyon(kit);
  const blades=ford(kit),spray=spring(kit);
  paths(kit,obstacles,waypostBounds);
  const story=storyPlaces(kit);
  kit.finish();
  const flowers=group.getObjectByName('Wildflowers');
  function update(t,player,state){
    steam(t,player);
    story.update(t,state);
    spray(t);
    blades(t);
    flowers.visible=Math.hypot(player.x+48,player.z-12)<104;
  }
  update(0,{x:22,z:-32});
  scene.add(group);
  return {group,obstacles,cameraObstacles:[...obstacles,...waypostBounds],update,heightAt:story.heightAt};
}
