import { prairieMap } from '../prairie-maps.js';

export function horseMaterial(T) {
  const coatMap = prairieMap(T, 'bay-coat');
  if (coatMap) coatMap.wrapS = coatMap.wrapT = T.MirroredRepeatWrapping;
  return new T.ShaderMaterial({
    vertexColors: true, skinning: true, side: T.DoubleSide, lights: true, fog: true,
    uniforms: {
      ...T.UniformsUtils.merge([T.UniformsLib.lights, T.UniformsLib.fog]),
      clock: { value: 0 }, pace: { value: 0 }, blink: { value: 0 },
      fibreMap: { value: coatMap },
    },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      #include <shadowmap_pars_vertex>
      attribute vec4 motion;
      uniform float clock, pace, blink;
      varying vec4 pigment;
      varying vec3 surfaceNormal, toCamera;
      varying vec2 fibreUV;
      varying float hairCoverage;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        if (motion.w > .5) {
          float wave = sin(3.2 * clock - motion.y);
          float drift = sin(1.73 * clock - motion.y * 1.24);
          float b = motion.x * (.032 + pace * .084);
          transformed.x += b * (wave + .46 * drift);
          transformed.y += b * (.32 * drift + pace * 1.35) * motion.z;
          transformed.z -= b * (drift * .28 + pace * 1.7) * motion.z;
        } else if (motion.w < -.5) {
          transformed.xy += blink * motion.xy;
        }
        // Ventilation expands the rib cage, strongest behind the elbow.
        float barrel = exp(-3.*position.z*position.z - 6.*(position.y-2.59)*(position.y-2.59));
        transformed.x += position.x * barrel * (.013+.013*pace) * sin(clock*(1.9+pace));
        #include <skinning_vertex>
        #include <project_vertex>
        #include <worldpos_vertex>
        #include <shadowmap_vertex>
        #include <fog_vertex>
        surfaceNormal = normalize(transformedNormal);
        toCamera = -mvPosition.xyz;
        pigment = vec4(color, motion.w);
        // The hair lies down the legs and wraps the barrel from withers to flank.
        float flank = position.z + .46 * position.x;
        vec2 body = vec2(flank, position.y + .23 * flank + .12 * sin(flank*1.6 + position.y));
        vec2 shaft = vec2(position.y, position.x + .64*position.z);
        float legs = 1. - smoothstep(1.32,2.18,position.y);
        float switchHair = step(.5,motion.w) * (1. - smoothstep(-1.6,-.9,position.z));
        fibreUV = mix(body, shaft, max(legs,switchHair)) * vec2(.71,.92);
        float muzzle = smoothstep(2.92,3.4,position.z) * (1.-smoothstep(3.94,4.24,position.y));
        hairCoverage = smoothstep(.12,.34,position.y) * (1.-.97*muzzle);
        if (motion.w > 1.) {
          float along = sqrt(max(0.,motion.x/.66));
          float across = (motion.y - 3.4*along)/4.7;
          fibreUV = vec2(along*.75,across*2.8+.06*sin(along*2.+across*3.));
        }
      }
    `,
    fragmentShader: `
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      #include <fog_pars_fragment>
      varying vec4 pigment;
      varying vec3 surfaceNormal, toCamera;
      varying vec2 fibreUV;
      varying float hairCoverage;
      uniform sampler2D fibreMap;

      void main() {
        vec3 n = normalize(surfaceNormal) * (gl_FrontFacing ? 1. : -1.);
        vec3 v = normalize(toCamera);
        vec3 l = normalize(vec3(-.5,.82,-.34)), key = vec3(1.,.87,.72);
        #if NUM_DIR_LIGHTS > 0
          l = directionalLights[0].direction;
          key = directionalLights[0].color;
        #endif
        float up = inverseTransformDirection(n, viewMatrix).y, sun = dot(l,n);
        vec3 ambient = mix(vec3(.18,.143,.124), vec3(.57,.64,.70), up*.5+.5);
        #if NUM_HEMI_LIGHTS > 0
          ambient += .22 * mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, up*.5+.5);
        #endif
        float wrap = max(0.,(sun+.12)/1.12);
        key *= getShadowMask();
        vec3 light = ambient + .75 * key * wrap;
        #if NUM_DIR_LIGHTS > 1
          light += .45 * directionalLights[1].color * max(0.,dot(directionalLights[1].direction,n));
        #endif
        float hair = clamp(pigment.a,0.,1.);
        // R is albedo, G the cross-fibre gradient and B the larger whorls.
        // Mip filtering eases detail off the distant herd. The neutral branch
        // also leaves the horse visible while the optional image decodes.
        vec3 texel = texture2D(fibreMap,fibreUV).rgb;
        vec3 fibre = (texel - .5) * step(.003,texel.g);
        // The ends of the mane strand out from the opaque mass.
        if (pigment.a > 1.65 && texel.r < (pigment.a-1.65)*1.78) discard;
        fibre *= hairCoverage;
        vec3 base = pigment.rgb * (1. + fibre.r * mix(.40,.58,hair) + fibre.b*.23);
        vec3 h = normalize(l+v);
        float nh = max(0.,dot(n,h)), facing = max(0.,dot(n,v));
        float rough = mix(15.,45.,hair);
        float sheen = pow(nh,rough) * max(.0,sun) * (.036 + .022*hair + fibre.g*.24);
        float grazing = pow(1.-facing,3.5) * smoothstep(-.28,.65,sun);
        vec3 coat = base * light + key * (sheen + grazing * (.021 + .023*hair));
        vec3 eye = pigment.rgb * (ambient + key * (.30 + .32*wrap));
        eye += .034 * key * pow(nh,102.) * max(sun,0.);
        gl_FragColor = vec4(mix(coat, eye, clamp(-pigment.a,0.,1.)),1.);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        #include <fog_fragment>
      }
    `,
  });
}
