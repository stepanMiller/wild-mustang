// Reuse each mip chain across chapters, quality changes and the weather system.
const maps = new Map();

export function prairieMap(THREE, name) {
  if (typeof document === 'undefined') return null;
  if (maps.has(name)) return maps.get(name);
  const path = 'assets/prairie/' + name + '.webp';
  const url = import.meta.env.BASE_URL + path;
  const texture = new THREE.TextureLoader().load(url);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  maps.set(name, texture);
  return texture;
}

export function daylightMap(THREE) {
  const map = prairieMap(THREE, 'daylight');
  if (map) {
    map.wrapS = THREE.MirroredRepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
  }
  return map;
}

// Project the same distant sky and mesas by viewing direction in both weather
// systems. The two mirrored hemispheres meet continuously behind the camera.
export const DAYLIGHT_DOME = `
  vec3 daylightDome(sampler2D plate, vec3 ray, float drift) {
    float bearing = atan(ray.x, ray.z) * .31830989 + .37 + drift;
    float elevation = asin(clamp(ray.y, -1.0, 1.0));
    float latitude = .058 + elevation * 1.17;
    // Fold before sampling: across atan's branch cut the sampler otherwise
    // sees a two-texture jump and selects a blurry mip down the entire sky.
    float u = 1. - abs(mod(bearing, 2.) - 1.);
    vec3 sky = texture2D(plate, vec2(u, clamp(latitude,.005,.994))).rgb;
    return mix(sky, vec3(.22,.38,.55), smoothstep(.74,1.22,elevation));
  }
`;
