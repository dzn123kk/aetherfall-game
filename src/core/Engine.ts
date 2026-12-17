import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { settings } from './Settings';

// Final grading pass: vignette, color grade, radial blur for slow motion, shockwave distortion.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.35 },
    uSlow: { value: 0 },
    uWaveCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uWaveRadius: { value: -1 },
    uWaveStrength: { value: 0 },
    uDamage: { value: 0 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uSat: { value: 1.12 },
    uAspect: { value: 1 },
    uUnderwater: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `
  uniform sampler2D tDiffuse; uniform float uTime,uVignette,uSlow,uWaveRadius,uWaveStrength,uDamage,uSat,uAspect,uUnderwater;
  uniform vec2 uWaveCenter; uniform vec3 uTint; varying vec2 vUv;
  void main(){
    vec2 uv=vUv;
    if(uWaveRadius>0.0){
      vec2 d=uv-uWaveCenter; d.x*=uAspect; float dist=length(d);
      float ring=1.0-smoothstep(0.0,0.06,abs(dist-uWaveRadius));
      uv-= normalize(d+1e-5)*ring*uWaveStrength*vec2(1.0/uAspect,1.0);
    }
    if(uUnderwater>0.0){ uv.x+=sin(uv.y*30.0+uTime*2.0)*0.003*uUnderwater; }
    vec3 col;
    if(uSlow>0.0){
      vec2 dir=uv-0.5; col=vec3(0.0); float tot=0.0;
      for(int i=0;i<6;i++){ float s=1.0-float(i)*0.012*uSlow; col+=texture2D(tDiffuse,0.5+dir*s).rgb; tot+=1.0; }
      col/=tot;
      float g=dot(col,vec3(0.299,0.587,0.114)); col=mix(col,vec3(g)*vec3(0.85,0.95,1.15),0.35*uSlow);
    } else col=texture2D(tDiffuse,uv).rgb;
    float l=dot(col,vec3(0.299,0.587,0.114)); col=mix(vec3(l),col,uSat); col*=uTint;
    if(uUnderwater>0.0) col=mix(col,col*vec3(0.35,0.7,0.95),uUnderwater*0.8);
    vec2 v=vUv-0.5; float vig=1.0-dot(v,v)*uVignette*2.2; col*=vig;
    col=mix(col,vec3(0.7,0.05,0.05),uDamage*smoothstep(0.15,0.75,length(v)));
    gl_FragColor=vec4(col,1.0);
  }`,
};

export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  composer!: EffectComposer;
  bloom!: UnrealBloomPass;
  grade!: ShaderPass;
  renderPass!: RenderPass;
  canvas: HTMLCanvasElement;
  usePost = true;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    this.canvas = this.renderer.domElement;
    this.canvas.id = 'game-canvas';
    container.appendChild(this.canvas);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 3000);
    this.buildComposer();
    this.applySettings();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }
  buildComposer() {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader as any);
    this.composer.addPass(this.grade);
  }
  applySettings() {
    this.renderer.shadowMap.enabled = settings.shadows;
    this.bloom.enabled = settings.bloom;
    this.usePost = settings.postFx || settings.bloom;
    this.resize();
    this.scene.traverse((o: any) => { if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach((mm: any) => (mm.needsUpdate = true)); } });
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio, 2) * settings.renderScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w * pr * 0.5, h * pr * 0.5);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.grade.uniforms.uAspect.value = w / h;
  }
  render(time: number) {
    this.grade.uniforms.uTime.value = time;
    if (this.usePost) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
