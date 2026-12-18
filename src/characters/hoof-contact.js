// Measured sole crossings in the 50-joint shipping rig, expressed as a fraction
// of the clip. The diagonal pairs in trot and the suspension in gallop have
// different timing. Using mixer time accounts for acceleration and crossfades.
const footfalls = {
  Walk: [[.16,1,false],[.41,1,true],[.67,-1,false],[.97,-1,true]],
  Trot: [[.41,1,true],[.43,-1,false],[.91,1,false],[.97,-1,true]],
  Gallop: [[.38,-1,false],[.55,1,false],[.77,-1,true],[.96,1,true]],
};

export function sampleFootfalls(events, gait, from, to, speed) {
  events.length = 0;
  if (!footfalls[gait] || speed < .28 || from === to) return;
  function sweep(start, end) {
    for (const [strike, side, front] of footfalls[gait]) {
      if (strike > start && strike <= end) {
        events.push({side, front, strength: Math.min(1, .32 + speed*.052 + (front ? .07 : 0))});
      }
    }
  }
  if (from > to) { sweep(from, 1); sweep(0, to); }
  else sweep(from, to);
}

// Each probe is a real weighted vertex of the sole. Do this only on the
// player skin. The rest of the herd uses the terrain-aligned parent transform.
export function supportHooves(T, actor, visual, skin, groundHeight) {
  const soles = [];
  const position = skin.geometry.attributes.position;
  const byName = Object.fromEntries(skin.skeleton.bones.map(bone => [bone.name, bone]));
  for (const side of [-1, 1]) {
    for (const fore of [-1, 1]) {
      let heel = -1, toe = -1, inside = -1, outside = -1;
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) > .045 || position.getX(i)*side <= 0 || position.getZ(i)*fore <= 0) continue;
        if (toe < 0 || position.getZ(i) > position.getZ(toe)) toe = i;
        if (heel < 0 || position.getZ(i) < position.getZ(heel)) heel = i;
        if (inside < 0 || position.getX(i) < position.getX(inside)) inside = i;
        if (outside < 0 || position.getX(i) > position.getX(outside)) outside = i;
      }
      if (toe < 0) continue;
      const leg = fore > 0 ? 'Front' : 'Back', suffix = side > 0 ? 'L' : 'R';
      const links = [leg+'UpperLeg', leg+'LowerLeg', 'IK'+leg+'Leg'].map(name => ({
        bone: byName[name+suffix], authored: new T.Vector3(),
      }));
      soles.push({toe, heel, edges: [inside,outside], side, front: fore > 0, links,
        articulated: links.every(link => link.bone), lift: 0, raised: false});
    }
  }
  // Reuse the four skinned samples for contact shadows. Keep bones out of userData.
  const footprints = soles.map(sole => (sole.footprint = { x: 0, z: 0, weight: 0 }));
  const toe = new T.Vector3(), heel = new T.Vector3(), offset = new T.Vector3();
  const inverseBasis = new T.Matrix3(), up = new T.Vector3();
  function restore() {
    for (const sole of soles) {
      if (!sole.raised) continue;
      for (const {bone, authored} of sole.links) bone.position.copy(authored);
      sole.raised = false;
    }
  }
  function update(dt, grounded, galloping, contacts) {
    let bodyTarget = 0;
    if (grounded && soles.length) {
      actor.updateWorldMatrix(true, false);
      visual.updateMatrixWorld(true);
      up.setFromMatrixColumn(actor.matrixWorld,1).normalize();
      const plane = p => actor.position.y - (up.x*(p.x-actor.position.x) + up.z*(p.z-actor.position.z))/up.y;
      let highest = -Infinity, lowest = Infinity;
      for (const sole of soles) {
        skin.boneTransform(sole.toe, toe).applyMatrix4(skin.matrixWorld);
        skin.boneTransform(sole.heel, heel).applyMatrix4(skin.matrixWorld);
        const hf = groundHeight(toe.x,toe.z), hb = groundHeight(heel.x,heel.z);
        sole.clearance = Math.min(toe.y-hf,heel.y-hb);
        sole.footprint.x = (toe.x + heel.x)*.5;
        sole.footprint.z = (toe.z + heel.z)*.5;
        // Fit the change of support plane, independent of the animated stride
        // height. This preserves swing, lift and gallop suspension.
        sole.grade = .5*(hf-plane(toe) + hb-plane(heel));
        lowest = Math.min(lowest,sole.grade);
        highest = Math.max(highest,sole.grade);
        for (const contact of contacts) {
          if (contact.side === sole.side && contact.front === sole.front) {
            contact.x = sole.footprint.x;
            contact.z = sole.footprint.z;
          }
        }
      }
      if (highest-lowest > .16) {
        // On a cross-slope the highest contact can be the outside hoof wall.
        // Sample both sides as well so the sole cannot bury its uphill edge.
        for (const sole of soles) {
          for (const index of sole.edges) {
            skin.boneTransform(index, toe).applyMatrix4(skin.matrixWorld);
            const ground = groundHeight(toe.x,toe.z);
            sole.clearance = Math.min(sole.clearance,toe.y-ground);
            sole.grade = Math.max(sole.grade, ground-plane(toe));
          }
        }
      }
      const mid = (lowest+highest)*.5;
      let clearance = Infinity;
      const mix = 1-Math.exp(-dt*17);
      const heading = actor.userData.travelHeading ?? actor.rotation.y;
      for (const sole of soles) {
        const goal = T.MathUtils.clamp(sole.grade-mid,-.55,.55);
        sole.lift = T.MathUtils.lerp(sole.lift, goal, mix);
        const lift = sole.lift;
        if (Math.abs(lift) > .002 && sole.articulated) {
          // Hoof and pastern are weighted to a separate baked IK chain. Move
          // its target in world vertical; the elbow and carpus (stifle/hock
          // behind) gather progressively, keeping the leg connected.
          for (let i=0;i<sole.links.length;i++) {
            const {bone,authored} = sole.links[i];
            authored.copy(bone.position);
            const bend = i===1 ? Math.max(0,lift)*(sole.front ? .44 : -.40) : 0;
            offset.set(Math.sin(heading)*bend, lift*(i===0 ? .17 : i===1 ? .42 : 1), Math.cos(heading)*bend);
            inverseBasis.setFromMatrix4(bone.parent.matrixWorld).invert();
            bone.position.add(offset.applyMatrix3(inverseBasis));
          }
          sole.raised = true;
        }
        clearance = Math.min(clearance,sole.clearance + lift);
      }
      if (Number.isFinite(clearance)) {
        const rest = clearance / Math.max(.6, visual.matrixWorld.elements[5]) - visual.position.y;
        bodyTarget = T.MathUtils.clamp(galloping ? -Math.min(0,rest) : -rest, -.20,.24);
      }
    } else {
      for (const sole of soles) sole.lift = 0;
    }
    const previous = visual.position.y;
    visual.position.y = T.MathUtils.lerp(previous, bodyTarget, 1-Math.exp(-dt*20));
    const shift = (visual.position.y - previous) * visual.matrixWorld.elements[5];
    for (const sole of soles) {
      const gap = sole.clearance + sole.lift + shift;
      sole.footprint.weight = grounded ? 1 - T.MathUtils.smoothstep(gap, .02, .26) : 0;
    }
  }
  return {restore, update, footprints};
}
