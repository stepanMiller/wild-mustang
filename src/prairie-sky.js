import { daylightMap, DAYLIGHT_DOME } from './prairie-maps.js';

export function createPrairieSky(THREE) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3() }, clouds: { value: daylightMap(THREE) },
      drift: { value: 0 }, night: { value: 0 }, dusk: { value: 0 }, paintedSky: { value: null },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 zenith, horizon, sunDir;
      uniform float drift, dusk, night;
      uniform sampler2D clouds, paintedSky;
      ${DAYLIGHT_DOME}
      void main() {
        vec3 ray = normalize(direction);
        float sun = max(dot(ray, sunDir), 0.);
        vec3 plate = pow(daylightDome(clouds, ray, drift),vec3(2.2));
        float haze = .28 * exp(-max(ray.y,0.)*10.);
        vec3 sky = mix(plate, horizon, haze) * mix(vec3(1.), zenith + vec3(.49,.38,.23), .12);
        sky += vec3(.32,.15,.038)*pow(sun,18.) + vec3(.73,.47,.18)*pow(sun,340.);
        sky = mix(sky,vec3(3.8,3.2,2.3),smoothstep(.99989,.99995,sun));
        if (dusk > .001) {
          // A fixed scenic horizon, projected by view direction. Blend a narrow
          // rear seam only. All nearer layers move with the player in 3D.
          float bearing = atan(ray.x, -ray.z) - .62;
          float theta = atan(sin(bearing),cos(bearing));
          float u = .5 + .5 * sin(theta*.5 + .19*sin(theta));
          float v = clamp(.255 + asin(clamp(ray.y,-1.,1.))*.94,.003,.997);
          vec3 mountains = texture2D(paintedSky, vec2(u,v)).rgb;
          if(abs(theta)>2.7){
            vec3 opposite = texture2D(paintedSky, vec2(1.-u,v)).rgb;
            mountains = mix(mountains,opposite,.5*smoothstep(2.70,3.14159,abs(theta)));
          }
          vec3 painted = pow(mountains,vec3(2.2));
          sky = mix(sky,painted,dusk);
        }
        if (night > .5) {
          // Keep the ridges of the evening painting. A cooler sky, moon and
          // fine specks of light stay fixed in world space during a turn.
          float high = smoothstep(.015,.39,ray.y);
          vec3 tint = mix(vec3(.41,.44,.72),vec3(.09,.19,.46),high);
          sky = sky * tint + vec3(.009,.015,.046) * (.5+high);
          if(ray.y>.055) {
            vec2 tile = vec2(atan(ray.x,ray.z)*.15915494,asin(ray.y)*.15915494) * 225.;
            vec2 cell = floor(tile);
            vec3 hash = fract(cell.xyx * vec3(.1031,.1030,.0973));
            hash += dot(hash,hash.yzx + 33.33);
            vec3 star = fract((hash.xxy + hash.yzz)*hash.zyx);
            float d = length(fract(tile)-.15-.70*star.xy);
            float blink = .74+.26*sin(drift*18000.+star.y*49.);
            float sparkle = 1.-smoothstep(.007,.062+star.x*.036,d);
            sky += vec3(.78,.89,1.)*blink*smoothstep(.15,.32,ray.y)*step(.91,star.z)*(sparkle+.105*exp(-d*10.));
            float moon = length(ray-normalize(vec3(.2,.272,1.)));
            sky += vec3(.49,.65,1.)*(.25*exp(-moon*10.)+.27*exp(-moon*39.));
            if(moon < .039) {
              vec2 lunar = (ray.xy-normalize(vec3(.2,.272,1.)).xy)/.038;
              float relief = .5+.5*sin(lunar.x*9.+sin(lunar.y*11.))*sin(lunar.y*8.-lunar.x*4.);
              float glow = .88+.10*relief-.16*lunar.x+.07*lunar.y;
              vec3 pearl = vec3(1.,.938,.793)*glow + vec3(.09,.07,.065);
              sky = mix(sky,pearl,1.-smoothstep(.037,.039,moon));
            }
          }
        }
        gl_FragColor = vec4(sky, 1.);
        if (dusk < .5) {
          #include <tonemapping_fragment>
        }
        #include <encodings_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 20), material);
  sky.frustumCulled = false;
  sky.renderOrder = 3;
  return sky;
}
