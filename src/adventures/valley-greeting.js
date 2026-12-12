// The model's muzzle lies on the Head bone's local +Y axis. Aim from the
// base of the neck to the child's *animated* nose, preserving ears and breath.
// The runtime calls this after its AnimationMixer has sampled the adult.
export function createGreeting(T) {
  const offset = new T.Vector3(0, 1.099, .062), pivot = new T.Vector3(), goal = new T.Vector3();
  const before = new T.Vector3(), after = new T.Vector3(), up = new T.Vector3(1, 0, 0);
  const local = new T.Quaternion(), delta = new T.Quaternion(), correction = new T.Quaternion();
  const saved = new Map();
  function restore() {
    for (const [bone, { base, posed }] of saved) {
      // A freshly sampled animation always wins over yesterday's adjustment.
      if (bone.quaternion.equals(posed)) bone.quaternion.copy(base);
    }
    saved.clear();
  }
  function change(bone, rotate) {
    const base = bone.quaternion.clone();
    rotate(bone.quaternion);
    saved.set(bone, { base, posed: bone.quaternion.clone() });
  }
  function pose(adult, baby, weight) {
    restore();
    const adultRig = adult?.userData.riggedVisual, babyRig = baby?.userData.riggedVisual;
    if (!adultRig || !babyRig || weight <= 0) return;
    const neck = adultRig.getObjectByName('Neck1'), head = adultRig.getObjectByName('Head');
    const childHead = babyRig.getObjectByName('Head');
    if (!neck || !head || !childHead) return;
    // A small lift of the child's muzzle and a softer bend at the adult poll.
    change(childHead, q => q.multiply(correction.setFromAxisAngle(up, weight * .25)));
    change(head, q => q.multiply(correction.setFromAxisAngle(up, weight * .12)));
    childHead.updateWorldMatrix(true, false);
    head.updateWorldMatrix(true, false);
    goal.copy(offset).applyMatrix4(childHead.matrixWorld);
    pivot.setFromMatrixPosition(neck.matrixWorld);
    before.copy(offset).applyMatrix4(head.matrixWorld).sub(pivot).normalize();
    after.copy(goal).sub(pivot).normalize();
    local.setFromRotationMatrix(new T.Matrix4().extractRotation(neck.parent.matrixWorld)).invert();
    before.applyQuaternion(local);
    after.applyQuaternion(local);
    delta.setFromUnitVectors(before, after);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(delta.w)));
    correction.identity().slerp(delta, weight * Math.min(1, 1.02 / Math.max(.001, angle)));
    change(neck, q => q.premultiply(correction));
  }
  return { pose, restore };
}
