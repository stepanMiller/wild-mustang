// Vertex-painted skin with a wrapped key light and a warmer grazing light.
// Diffuse and rim directions come from the scene, including sunset changes.
export function horseMaterial(T) {
  return new T.ShaderMaterial({
    vertexColors: true, skinning: true, side: T.DoubleSide, lights: true, fog: true,
    uniforms: {
      ...T.UniformsUtils.merge([T.UniformsLib.lights, T.UniformsLib.fog]),
      clock: { value: 0 }, pace: { value: 0 }, blink: { value: 0 },
    },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      attribute vec4 motion;
      uniform float clock, pace, blink;
      varying vec4 pigment;
      varying vec3 surfaceNormal, toCamera;
      varying vec2 brush;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        if (motion.w > .5) {
          float wave = sin(4.1 * clock - motion.y);
          float drift = sin(2.7 * clock - motion.y * 1.4);
          float flutter = motion.x * (.063 + pace * .088);
          transformed.x += flutter * (wave + .43 * drift);
          transformed.y += flutter * (.58 * drift + pace * 1.84) * motion.z;
          transformed.z -= flutter * (drift * .36 + pace * 1.6) * motion.z;
        } else if (motion.w < -.5) {
          transformed.xy += blink * motion.xy;
        }
        #include <skinning_vertex>
        #include <project_vertex>
        #include <fog_vertex>
        surfaceNormal = normalize(transformedNormal);
        toCamera = -mvPosition.xyz;
        pigment = vec4(color, motion.w);
        brush = vec2(position.z + .45 * position.x, position.y - .37 * position.z);
        brush.y += .083 * sin(brush.x * 4.7 + position.y * 1.4);
      }
    `,
    fragmentShader: `
      #include <common>
      #include <lights_pars_begin>
      #include <fog_pars_fragment>
      varying vec4 pigment;
      varying vec3 surfaceNormal, toCamera;
      varying vec2 brush;
      void main() {
        vec3 n = normalize(surfaceNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 v = normalize(toCamera);
        vec3 l = normalize(vec3(-.5, .82, -.34));
        vec3 key = vec3(1.,.75,.54);
        #if NUM_DIR_LIGHTS > 0
          l = directionalLights[0].direction;
          key = directionalLights[0].color;
        #endif
        float up = inverseTransformDirection(n, viewMatrix).y;
        float facing = max(0.0, dot(n,v));
        float sun = dot(l,n);
        float diffuse = smoothstep(-.44, 1., sun);
        float edge = 1.0 - facing;
        float rim = edge * edge * smoothstep(-.25,1., sun + up * .52);
        vec3 shade = mix(vec3(.31,.24,.35), vec3(.6,.64,.78), up*.5+.5);
        vec3 light = shade + key * (.77 * diffuse);
        vec3 coat = pigment.rgb * light;
        float hair = clamp(pigment.a, 0., 1.);
        // Low-contrast brushwork is anchored to the rest pose. Fade it
        // before the strokes become smaller than the camera can resolve.
        float grain = sin(dot(brush,vec2(17.,62.)) + 2. * sin(dot(brush,vec2(-7.,21.))));
        float strokes = sin(dot(brush,vec2(21.,124.)) + 1.3 * grain);
        coat *= 1. + (.048 * grain + .047 * strokes) * (1. - smoothstep(4.,12.,length(toCamera)));
        float velvet = pow(max(dot(n,normalize(l+v)),0.), 18.);
        coat += vec3(.063,.032,.03) * velvet * (1.-.66*hair);
        coat += vec3(.009,.009,.021) * (.5+.5*up) * hair;
        coat += vec3(.73,.24,.052) * rim * (1. + hair*.38);
        coat += vec3(.033,.014,.028) * edge * edge;
        vec3 eye = pigment.rgb * (.86 + .53 * diffuse);
        gl_FragColor = vec4(mix(coat, eye, clamp(-pigment.a,0.,1.)), 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        #include <fog_fragment>
      }
    `,
  });
}
