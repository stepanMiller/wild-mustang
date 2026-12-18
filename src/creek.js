import { daylightMap, DAYLIGHT_DOME } from './prairie-maps.js';
import * as THREE from 'three';

// Mean surface shared by the channel mesh and grounded contact effects.
export function creekHeight(z, waterY) {
  const fordDistance=Math.min(Math.abs(z+6),Math.abs(z-60));
  return waterY+.31*(1-THREE.MathUtils.smoothstep(fordDistance,4,12));
}

export function createCreek({size, riverX, riverWidth, heightAt, waterY, clock, sky}) {
  const positions=[], depth=[], indices=[];
  const rows=240, columns=8;
  for(let i=0;i<=rows;i++) {
    const z=size*(i/rows-.5), center=riverX(z), width=riverWidth(z);
    // A thin sheet of water runs over each raised, walkable ford.
    const surface=creekHeight(z,waterY);
    for(let j=0;j<=columns;j++) {
      const x=center+width*(2*j/columns-1);
      positions.push(x,surface-waterY,z);
      depth.push(Math.max(0,surface-heightAt(x,z)));
      if(i<rows && j<columns) {
        const k=i*(columns+1)+j, next=k+columns+1;
        indices.push(k,next,k+1,k+1,next,next+1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('channelDepth',new THREE.Float32BufferAttribute(depth,1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material=new THREE.MeshPhongMaterial({
    color:0xffffff, specular:0x829c93, shininess:48, transparent:true, depthWrite:false
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.uCreekTime=clock;
    shader.uniforms.uLightDir=sky.sunDir;
    shader.uniforms.uEveningSky=sky.paintedSky;
    shader.uniforms.uDusk=sky.dusk;
    shader.uniforms.uNight=sky.night;
    shader.uniforms.uCreekSky={value:daylightMap(THREE)};
    const declarations='varying vec2 vFlow; varying float vDepth; uniform float uCreekTime;\n';
    shader.vertexShader=declarations+'attribute float channelDepth;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vFlow=position.xz;
      vDepth=channelDepth;
      transformed.y+=.018*sin(position.z*1.6+position.x*.65+uCreekTime*.9);
    `);
    shader.fragmentShader=declarations+'uniform vec3 uLightDir; uniform sampler2D uCreekSky, uEveningSky; uniform float uDusk, uNight;\n'+DAYLIGHT_DOME+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float deep=smoothstep(.04,1.10,vDepth);
      float t=uCreekTime;
      float phase=vFlow.y*2.7+vFlow.x*.6-t*1.7+.67*sin(vFlow.x*1.3+vFlow.y*.35);
      float crossWave=vFlow.x*3.7-vFlow.y*.8+t*1.2;
      float fine=sin(vFlow.y*7.1+vFlow.x*2.3-t*2.8);
      float lod=1.0-smoothstep(15.,65.,length(vViewPosition));
      vec3 n=normalize(vec3(.067*cos(crossWave),1.,.11*cos(phase)+.025*fine*lod));
      vec3 eye=normalize(cameraPosition-vec3(vFlow.x,${waterY.toFixed(3)},vFlow.y));
      float fresnel=.08+.77*pow(1.-clamp(dot(eye,n),0.,1.),3.);
      vec3 reflected=reflect(-eye,n);
      vec3 sky=pow(daylightDome(uCreekSky,reflected,0.),vec3(2.2));
      if(uDusk>.5){
        float bearing=atan(reflected.x,-reflected.z)-.62;
        float theta=atan(sin(bearing),cos(bearing));
        vec2 uv=vec2(.5+.5*sin(theta*.5+.19*sin(theta)),clamp(.255+asin(reflected.y)*.94,.003,.997));
        sky=pow(texture2D(uEveningSky,uv).rgb,vec3(2.2));
        sky*=mix(vec3(1.),vec3(.19,.29,.48),uNight);
      }
      float spec=pow(max(dot(reflected,uLightDir),0.),160.);
      vec3 bed=mix(vec3(.24,.25,.165),vec3(.047,.145,.14),deep);
      diffuseColor.rgb=mix(bed,sky,fresnel)+vec3(1.5,1.17,.79)*spec;
      diffuseColor.a=mix(.39,.84,deep)+.14*fresnel;
    `);
  };
  const creek=new THREE.Mesh(geometry,material);
  creek.name='spring-creek';
  creek.position.y=waterY;
  creek.renderOrder=2;
  return creek;
}
