// Post-traitement : occlusion ambiante (option), étalonnage froid et désaturé, vignette, grain de pellicule.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { G } from './state.js';

// appliqué en linéaire HDR, avant le tone mapping
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) },
    sat: { value: 0.9 }, contrast: { value: 1.08 },
    shadowTint: { value: new THREE.Vector3(0.95, 0.98, 1.05) }, highTint: { value: new THREE.Vector3(1.05, 1.0, 0.93) },
    vignette: { value: 0.42 }, grain: { value: 0.035 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, sat, contrast, vignette, grain; uniform vec2 res;
    uniform vec3 shadowTint, highTint; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat);                                   // couleurs ternes
      float t = smoothstep(0.02, 0.6, l);
      c *= mix(shadowTint, highTint, t);                          // ombres bleutées, lumières légèrement chaudes
      c = pow(max(c, 0.0), vec3(contrast)) * (1.0 + (contrast - 1.0) * 0.6);
      vec2 d = vUv - 0.5; d.x *= res.x / res.y;
      c *= 1.0 - vignette * smoothstep(0.35, 1.05, length(d));     // vignette
      float g = hash(vUv * res + fract(time * 7.13) * 91.7) - 0.5;
      c += g * grain * (0.35 + l);                                // grain de pellicule
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function initPost(renderer, scene, camera, quality) {
  if (quality === 'low') return null;
  const w = innerWidth, h = innerHeight;
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null;
  if (quality === 'high') {
    ao = new GTAOPass(scene, camera, w, h);
    ao.updateGtaoMaterial({ radius: 2.2, distanceExponent: 1.4, thickness: 2, scale: 1.2, samples: 12 });
    ao.blendIntensity = 0.85;
    composer.addPass(ao);
  }
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  const resize = () => {
    composer.setSize(innerWidth, innerHeight);
    grade.uniforms.res.value.set(innerWidth, innerHeight);
  };
  resize(); addEventListener('resize', resize);
  G.post = { composer, grade, ao };
  return G.post;
}

export function renderPost(dt) {
  const P = G.post;
  if (!P || G.opts.gfx === 'low') { G.renderer.render(G.scene, G.camera); return; }
  P.grade.uniforms.time.value += dt;
  P.composer.render(dt);
}
