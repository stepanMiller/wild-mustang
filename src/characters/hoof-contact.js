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
  for (const side of [-1, 1]) {
    for (const fore of [-1, 1]) {
      let heel = -1, toe = -1;
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) > .045 || position.getX(i)*side <= 0 || position.getZ(i)*fore <= 0) continue;
        if (toe < 0 || position.getZ(i) > position.getZ(toe)) toe = i;
        if (heel < 0 || position.getZ(i) < position.getZ(heel)) heel = i;
      }
      if (toe >= 0) soles.push({toe, heel, side, front: fore > 0});
    }
  }
  const toe = new T.Vector3(), heel = new T.Vector3();
  return function settle(dt, grounded, galloping, contacts) {
    let target = 0;
    if (grounded && soles.length) {
      actor.updateWorldMatrix(true, false);
      visual.updateMatrixWorld(true);
      let clearance = Infinity;
      for (const sole of soles) {
        skin.boneTransform(sole.toe, toe).applyMatrix4(skin.matrixWorld);
        skin.boneTransform(sole.heel, heel).applyMatrix4(skin.matrixWorld);
        clearance = Math.min(clearance, toe.y - groundHeight(toe.x, toe.z),
          heel.y - groundHeight(heel.x, heel.z));
        for (const contact of contacts) {
          if (contact.side === sole.side && contact.front === sole.front) {
            contact.x = (toe.x + heel.x) * .5;
            contact.z = (toe.z + heel.z) * .5;
          }
        }
      }
      if (Number.isFinite(clearance)) {
        const upY = visual.matrixWorld.elements[5] || 1;
        const rest = clearance / Math.max(.6, upY) - visual.position.y;
        // Leave the airborne part of a gallop intact. The travel controller
        // owns jumping and collision. Only the drawn rig meets the local earth.
        target = T.MathUtils.clamp(galloping ? -Math.min(0, rest) : -rest, -.16, .19);
      }
    }
    visual.position.y = T.MathUtils.lerp(visual.position.y, target, 1 - Math.exp(-dt*20));
  };
}
