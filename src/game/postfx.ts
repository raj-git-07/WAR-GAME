import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const TacticalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDamage: { value: 0 },
    uBoost: { value: 0 },
    uSpeedBlur: { value: 0 },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.06 },
    uVignette: { value: 0.28 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uDamage;
    uniform float uBoost;
    uniform float uSpeedBlur;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle chromatic aberration burst when taking damage or boosting
      float ab = (uDamage * 0.0085 + uBoost * 0.0028) * dist;
      vec2 offset = centered * ab;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      // Ultra-fast 4-tap radial motion blur for high-speed supercar & nitro boost!
      if (uSpeedBlur > 0.02) {
        vec2 blurDir = centered * (uSpeedBlur * 0.018 * dist);
        vec3 acc = col * 0.4;
        acc += texture2D(tDiffuse, vUv - blurDir * 0.6).rgb * 0.22;
        acc += texture2D(tDiffuse, vUv - blurDir * 1.2).rgb * 0.16;
        acc += texture2D(tDiffuse, vUv - blurDir * 1.8).rgb * 0.12;
        acc += texture2D(tDiffuse, vUv - blurDir * 2.4).rgb * 0.1;
        col = acc;
      }

      // Mild cinematic contrast & saturation
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);

      // Dynamic tactical vignette + damage red pulse / boost cyan edge
      float vig = smoothstep(0.38, 0.92, dist);
      col *= (1.0 - vig * uVignette);
      col = mix(col, vec3(0.85, 0.08, 0.06), vig * uDamage * 0.55);
      col = mix(col, vec3(0.12, 0.65, 0.98), vig * uBoost * 0.22);

      // Ultra-subtle film grain
      float grain = (rand(vUv * 420.0 + fract(uTime)) - 0.5) * 0.018;
      col += grain;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class PostFxPipeline {
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private gradePass: ShaderPass;
  public enabled = true;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    width: number,
    height: number
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      0.28,
      0.55,
      0.88
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(TacticalGradeShader);
    this.composer.addPass(this.gradePass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  setSize(width: number, height: number) {
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
  }

  setMood(isNight: boolean, isDesert: boolean) {
    if (isNight) {
      this.bloomPass.strength = 0.52;
      this.bloomPass.threshold = 0.68;
      this.bloomPass.radius = 0.62;
      this.gradePass.uniforms.uSaturation.value = 1.12;
      this.gradePass.uniforms.uContrast.value = 1.08;
      this.gradePass.uniforms.uVignette.value = 0.36;
    } else if (isDesert) {
      this.bloomPass.strength = 0.32;
      this.bloomPass.threshold = 0.86;
      this.bloomPass.radius = 0.5;
      this.gradePass.uniforms.uSaturation.value = 1.14;
      this.gradePass.uniforms.uContrast.value = 1.06;
      this.gradePass.uniforms.uVignette.value = 0.28;
    } else {
      this.bloomPass.strength = 0.24;
      this.bloomPass.threshold = 0.92;
      this.bloomPass.radius = 0.45;
      this.gradePass.uniforms.uSaturation.value = 1.06;
      this.gradePass.uniforms.uContrast.value = 1.05;
      this.gradePass.uniforms.uVignette.value = 0.24;
    }
  }

  render(elapsed: number, damageFlash: number, boosting: boolean, speedBlur = 0) {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.gradePass.uniforms.uTime.value = elapsed;
    this.gradePass.uniforms.uDamage.value = Math.min(1, damageFlash);
    this.gradePass.uniforms.uBoost.value = boosting ? 1 : 0;
    this.gradePass.uniforms.uSpeedBlur.value = Math.max(0, Math.min(1, speedBlur));
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
  }
}
