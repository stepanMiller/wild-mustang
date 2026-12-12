/** Match the emergency procedural art to Veter's new silhouette and markings. */
export function decorateHeroFallback(THREE, horse) {
  const { head, neck, body } = horse.userData;
  if (!head || horse.userData.heroAppearance) return;
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x241c1a).convertSRGBToLinear() });
  // The old blaze is the only pale mesh near the centre of the upper muzzle.
  for (const child of head.children) {
    if (child.isMesh && Math.abs(child.position.x) < .02 && Math.abs(child.position.y - .2) < .02
        && Math.abs(child.position.z - .4) < .02) child.material = body.material;
  }
  for (const child of neck.children) {
    if (child.isMesh && Math.abs(child.position.y - 1.62) < .02 && Math.abs(child.position.z - .72) < .02) {
      child.visible = false;
    }
  }
  const lock = new THREE.Mesh(new THREE.ConeGeometry(.12, .60, 5), dark);
  lock.name = 'VeterLeftForelock';
  lock.position.set(.13, .18, .39);
  lock.rotation.z = Math.PI + .29;
  lock.rotation.x = -.22;
  head.add(lock);
  const muzzleLine = new THREE.Mesh(new THREE.TorusGeometry(.19, .018, 4, 20), dark);
  muzzleLine.name = 'VeterMuzzleLine';
  muzzleLine.position.set(0, -.16, .88);
  muzzleLine.scale.set(1, .65, 1);
  head.add(muzzleLine);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.19, -1.70), new THREE.Vector3(0, 2.45, -.95),
    new THREE.Vector3(0, 2.515, 0), new THREE.Vector3(0, 2.48, .65), new THREE.Vector3(0, 2.30, 1.12),
  ]);
  const stripe = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, .055, 4, false), dark);
  stripe.name = 'VeterDorsalStripe';
  horse.add(stripe);
  horse.userData.heroAppearance = 'left-forelock-dark-markings';
}
