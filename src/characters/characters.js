import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { attachAlex } from './alex.js';
import { horseSurface, buildBody } from './horse-surface.js';
import { buildPortrait } from './horse-portrait.js';
import { buildHair } from './horse-hair.js';
import { horseMaterial } from './horse-shading.js';
import { sampleFootfalls, supportHooves } from './hoof-contact.js';

const MODEL_URL = (import.meta.env?.BASE_URL || '/') + 'assets/characters/horse.glb';
const BASE_HEIGHT = 4.1;
const COATS = [0x74402f, 0xd0a377, 0x835338, 0x9d4827, 0xb99572];

function visibleInScene(object) {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

function skinMaterials(THREE, root, coat, role) {
  const parts = [];
  root.traverse(mesh => { if (mesh.isSkinnedMesh) parts.push(mesh); });
  if (!parts.length) throw new Error('The character model has no skinned mesh.');
  const skeleton = parts[0].skeleton;
  const surface = horseSurface(THREE, skeleton, role, coat);
  buildBody(surface, parts);
  buildPortrait(surface, skeleton.boneInverses[surface.bones.Head].clone().invert());
  buildHair(surface);
  const geometry = surface.finish();
  const merged = new THREE.SkinnedMesh(geometry, horseMaterial(THREE));
  const centre = new THREE.Vector3(), eye = new THREE.Vector3();
  const threshold = role === 'hero' ? 13 : role === 'foal' ? 7 : 6;
  merged.onBeforeRender = (renderer, scene, camera) => {
    centre.set(0, 2.5, .25).applyMatrix4(merged.matrixWorld);
    eye.setFromMatrixPosition(camera.matrixWorld);
    const { nearCount, farCount } = geometry.userData;
    const distant = eye.distanceToSquared(centre) > threshold ** 2;
    geometry.setDrawRange(distant ? nearCount : 0, distant ? farCount : nearCount);
  };
  merged.name = 'HorseSkin';
  merged.castShadow = merged.receiveShadow = true;
  merged.bind(parts[0].skeleton, parts[0].bindMatrix);
  // Include grazing and extended gallop poses where a static bind-pose
  // sphere is too tight. Entire herds behind the camera can be skipped.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.45, .2), 5.65);
  const parent = parts[0].parent;
  parts.forEach((part) => part.parent.remove(part));
  parent.add(merged);
  return merged;
}

function buildHorse(THREE, actor, gltf, role, index, groundHeight) {
  const previous = actor.children.slice();
  const visual = new THREE.Group();
  visual.name = `rigged-${role}-${index}`;
  const rig = SkeletonUtils.clone(gltf.scene);
  rig.name = 'QuaterniusHorse';
  // Keep the original hoof plane and rig scale even if a lock flies higher than the ears.
  const bounds = new THREE.Box3().setFromObject(rig);
  const coat = role === 'foal' ? 0xb16a36 : role === 'herd' && index === 2 ? 0xc29368 : COATS[index % COATS.length];
  const skin = skinMaterials(THREE, rig, coat, role);
  const uniforms = skin.material.uniforms;
  if (role === 'herd' && index === 2) visual.scale.setScalar(1.08);
  const size = bounds.getSize(new THREE.Vector3());
  const ratio = BASE_HEIGHT / size.y;
  rig.scale.setScalar(ratio);
  rig.position.y = -bounds.min.y * ratio;
  visual.add(rig);

  // A foal has a shorter neck, larger head and compact trunk, not only a smaller
  // parent group. Clip scale channels are removed below to retain this anatomy.
  if (role === 'foal') {
    rig.getObjectByName('Head')?.scale.multiplyScalar(1.17);
    const neck = rig.getObjectByName('Neck2');
    if (neck) neck.scale.y *= 0.84;
    const body = rig.getObjectByName('Torso');
    if (body) body.scale.y *= 0.93;
  }
  const mixer = new THREE.AnimationMixer(rig);
  const actions = {};
  for (const source of gltf.animations) {
    const clip = source.clone();
    if (role === 'foal') clip.tracks = clip.tracks.filter((track) => !track.name.endsWith('.scale'));
    actions[source.name] = mixer.clipAction(clip);
  }
  let current = null;
  const retiring = [];
  let state = null;
  let elapsed = index * 2.71;
  let lastGrounded = true;
  let airborneTime = 0;
  let blendBack = null;
  const lastPosition = actor.position.clone();
  const neck = rig.getObjectByName('Neck3');
  const turnQuaternion = new THREE.Quaternion();
  const turnAxis = new THREE.Vector3(0, 0, 1);
  let lastHeading = actor.userData.travelHeading ?? actor.rotation.y;
  let smoothTurn = 0;
  const hoofContacts = role === 'hero' ? [] : null;
  if (hoofContacts) actor.userData.hoofContacts = hoofContacts;
  const settle = hoofContacts && groundHeight ? supportHooves(THREE, actor, visual, skin, groundHeight) : null;
  if (settle) actor.userData.hoofSupport = settle.footprints;
  const strideSpeed = { Walk: 2.02, Trot: 3.12, Gallop: 9.2 };

  function play(name, fade = 0.22, once = false) {
    const next = actions[name] || actions.Idle;
    if (current === next && !once) return;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.setEffectiveTimeScale(1);
    const previousStride = strideSpeed[state] && strideSpeed[name]
      ? current.time / current.getClip().duration : null;
    next.reset();
    if (previousStride !== null) next.time = previousStride * next.getClip().duration;
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.play();
    if (current && current !== next) {
      current.crossFadeTo(next, fade, false);
      retiring.push({ action: current, deadline: elapsed + fade + 0.02 });
    }
    else next.fadeIn(fade);
    current = next;
    state = name;
  }

  play(role === 'herd' ? 'Eating' : 'Idle');
  mixer.update(index * 0.137);
  actor.add(visual);
  // Fallback skeleton and userData stay intact for existing quest/animation code.
  previous.forEach((child) => { child.visible = false; });
  actor.userData.riggedVisual = visual;
  actor.userData.characterKind = role;
  if (role === 'herd') actor.userData.familyRole = index === 2 ? 'parent' : 'member';

  return {
    actor, root: visual, rig, mixer, actions,
    get state() { return state; },
    update(dt, input = {}) {
      if (hoofContacts) hoofContacts.length = 0;
      if (!(dt > 0) || !Number.isFinite(dt)) return;
      dt = Math.min(dt, 0.1);
      const distance = lastPosition.distanceTo(actor.position);
      let speed = input.speed ?? (distance < 20 ? distance / dt : 0);
      lastPosition.copy(actor.position);
      if (!visibleInScene(actor)) return;
      speed = Math.max(0, Number.isFinite(speed) ? speed : 0);
      elapsed += dt;
      uniforms.clock.value += dt * (1 + uniforms.pace.value * .52);
      uniforms.pace.value += (Math.min(speed / 10, 1) - uniforms.pace.value) * Math.min(1, dt * 5);
      const phase = elapsed % (4.38 + index * .13);
      uniforms.blink.value = Math.max(0, 1 - Math.abs(phase - 3.27) * 9);
      const grounded = input.grounded !== false;
      if (lastGrounded && !grounded) {
        airborneTime = 0;
        const clip = speed > 3 ? 'Gallop_Jump' : 'Jump_toIdle';
        play(clip, 0.1, true);
      }
      if (!grounded) {
        airborneTime += dt;
        // Gameplay owns trajectory. Animation owns the tucked legs; slow at its
        // apex if the physical jump is longer than the authored clip.
        current.timeScale = airborneTime < 0.22 ? 1.25 : 0.45;
      } else {
        if (!lastGrounded) blendBack = elapsed + 0.18;
        const gesturing = input.gesture === 'graze' || input.gesture === 'sniff';
        let desired = speed < 0.18 ? (input.gesture==='graze'?'Eating':input.gesture==='sniff'?'Idle_Headlow':'Idle')
          : speed < 3.8 ? 'Walk' : speed < 7.8 ? 'Trot' : 'Gallop';
        if (role === 'herd' && speed < 0.18 && !gesturing) desired = 'Eating';
        if (role === 'foal' && speed < 0.18 && input.phase === 'quests' && !input.freed && !gesturing) desired = 'Idle_Headlow';
        if (speed < 0.18 && !gesturing && role === 'hero' && Math.floor(elapsed / 9) % 3 === 2) desired = 'Idle_2';
        if (!blendBack || elapsed > blendBack) {
          blendBack = null;
          if (state !== desired || current.loop === THREE.LoopOnce) play(desired);
          if (speed > 0.18) {
            const reference = strideSpeed[desired] * actor.scale.z;
            current.timeScale = Math.max(.28, Math.min(1.94, speed / reference));
          }
        }
      }
      lastGrounded = grounded;
      const before = current.time / current.getClip().duration;
      settle?.restore();
      mixer.update(dt);
      if (hoofContacts && grounded) {
        sampleFootfalls(hoofContacts, state, before, current.time / current.getClip().duration, speed);
      }
      settle?.update(dt, grounded, state === 'Gallop', hoofContacts);
      for (let i = retiring.length - 1; i >= 0; i--) {
        if (elapsed < retiring[i].deadline) continue;
        if (retiring[i].action !== current) retiring[i].action.stop();
        retiring.splice(i, 1);
      }
      // Fine neck counter-turn adds a readable glance without turning the entire
      // visual away from the gameplay heading. Animation poses are reapplied first.
      const heading = actor.userData.travelHeading ?? actor.rotation.y;
      let deltaHeading = heading - lastHeading;
      deltaHeading = Math.atan2(Math.sin(deltaHeading), Math.cos(deltaHeading));
      lastHeading = heading;
      smoothTurn += (Math.max(-0.16, Math.min(0.16, deltaHeading / dt * 0.045)) - smoothTurn) * Math.min(1, dt * 7);
      if (neck && grounded && speed > 0.2) {
        turnQuaternion.setFromAxisAngle(turnAxis, smoothTurn);
        neck.quaternion.multiply(turnQuaternion);
      }
      // Source Idle already includes ears, breath and tail; no rigid whole-body bob.
      actor.userData.animationState = state;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig);
      actor.remove(visual);
      previous.forEach((child) => { child.visible = true; });
      rig.traverse((mesh) => {
        if (!mesh.isMesh) return;
        mesh.skeleton?.dispose?.();
        mesh.geometry.dispose();
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => material.dispose());
      });
      delete actor.userData.riggedVisual;
      if (hoofContacts) delete actor.userData.hoofContacts;
      if (settle) delete actor.userData.hoofSupport;
    }
  };
}

/**
 * Add final cast visuals without changing existing quest-owned groups.
 * ready resolves to status even on load failure; fallback remains playable.
 * update should be called after movement/procedural animation and before render.
 */
export function attachCharacters({ THREE, horse, foal, herd, alex, onReady, groundHeight, assetUrl = MODEL_URL }) {
  const horses = [];
  const status = { horse: 'loading', foal: 'loading', herd: 'loading', alex: 'fallback', error: null };
  let human = null;
  if (alex) {
    try { human = attachAlex({ THREE, alex }); status.alex = human.status?.ready ? 'rigged' : 'fallback'; }
    catch (error) { status.alex = 'fallback'; status.error = String(error); }
  }
  let disposed = false;
  const ready = new Promise((resolve) => {
    new GLTFLoader().load(assetUrl, (gltf) => {
      if (!disposed) {
        try {
          if (horse) horses.push(buildHorse(THREE, horse, gltf, 'hero', 0, groundHeight));
          if (foal) horses.push(buildHorse(THREE, foal, gltf, 'foal', 1));
          const members = Array.isArray(herd) ? herd : herd?.children.slice() || [];
          members.forEach((actor, index) => horses.push(buildHorse(THREE, actor, gltf, 'herd', index + 2)));
          status.horse = horse ? 'rigged' : 'absent';
          status.foal = foal ? 'rigged' : 'absent';
          status.herd = members.length ? 'rigged' : 'absent';
        } catch (error) {
          horses.forEach((entry) => entry.dispose());
          horses.length = 0;
          status.horse = status.foal = status.herd = 'fallback';
          status.error = String(error);
        }
      }
      onReady?.(status);
      resolve(status);
    }, undefined, (error) => {
      status.horse = status.foal = status.herd = 'fallback';
      status.error = String(error?.message || 'Character asset could not be loaded.');
      onReady?.(status);
      resolve(status);
    });
  });
  return {
    ready, status, horses, alex: human,
    update(dt, input = {}) {
      horses.forEach((entry) => entry.update(dt, entry.actor === horse ? input : { phase: input.phase,
        gesture: entry.actor===foal?input.foalGesture:entry.actor.userData.familyRole==='parent'?(input.parentGesture ?? input.herdGesture):input.herdGesture,
        freed:input.foalFreed,grounded:true }));
      human?.update(dt, { phase: input.phase, gesture: input.alexGesture });
    },
    dispose() {
      disposed = true;
      horses.forEach((entry) => entry.dispose());
      human?.dispose();
    }
  };
}
