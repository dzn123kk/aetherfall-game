import * as THREE from 'three';
import { WORLD_HALF, LOCAL_WATERS, WATERFALLS } from '../data/world';
import { sharedUniforms } from './Materials';

const waterVert = `
uniform float uTime; varying vec3 vWorld; varying float vWave;
void main(){
  vec3 p = position;
  vec4 w = modelMatrix * vec4(p,1.0);
  float wave = sin(w.x*0.08 + uTime*1.1)*0.18 + sin(w.z*0.11 + uTime*0.9)*0.14 + sin((w.x+w.z)*0.21 + uTime*1.7)*0.06;
  w.y += wave; vWave = wave; vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const waterFrag = `
uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSky; uniform vec3 uDeep; uniform vec3 uShallow; uniform sampler2D uHeight; uniform float uHalf; uniform float uLevel; uniform float uNight;
uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
varying vec3 vWorld; varying float vWave;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 uv = (vWorld.xz + uHalf) / (uHalf*2.0);
  float th = texture2D(uHeight, uv).r;
  float depth = max(uLevel - th, 0.0);
  vec2 p = vWorld.xz*0.35;
  float n1 = noise(p + vec2(uTime*0.4, uTime*0.3)), n2 = noise(p*1.7 - vec2(uTime*0.35, -uTime*0.2));
  vec3 nrm = normalize(vec3((n1-0.5)*0.5 + (n2-0.5)*0.35, 1.0, (n2-0.5)*0.5 - (n1-0.5)*0.3));
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(V, nrm), 0.0), 4.0);
  vec3 base = mix(uShallow, uDeep, smoothstep(0.0, 9.0, depth));
  vec3 col = mix(base, uSky, 0.15 + fres*0.65);
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(nrm, H), 0.0), 220.0) * 3.0 * (1.0-uNight);
  col += vec3(1.0,0.95,0.85)*spec;
  float foam = smoothstep(0.9, 0.0, depth) * (0.55 + 0.45*sin(uTime*2.0 + depth*12.0 + n1*6.0));
  foam += smoothstep(0.7,1.0, n1*n2*2.2) * 0.12;
  col = mix(col, vec3(0.95,0.98,1.0), clamp(foam,0.0,1.0)*0.8);
  col *= mix(1.0, 0.35, uNight);
  float alpha = mix(0.55, 0.92, smoothstep(0.0, 4.0, depth)) + fres*0.1;
  float fd = length(cameraPosition - vWorld);
  float ff = smoothstep(fogNear, fogFar, fd);
  col = mix(col, fogColor, ff);
  gl_FragColor = vec4(col, clamp(alpha,0.0,1.0));
}`;

export class Water {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  locals: THREE.Mesh[] = [];
  falls: THREE.Mesh[] = [];
  fallMat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, heightTex: THREE.Texture) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: waterVert, fragmentShader: waterFrag, transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: sharedUniforms.uTime, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color(0.5, 0.7, 0.9) },
        uDeep: { value: new THREE.Color(0.02, 0.18, 0.32) }, uShallow: { value: new THREE.Color(0.15, 0.62, 0.65) },
        uHeight: { value: heightTex }, uHalf: { value: WORLD_HALF }, uLevel: { value: 0 }, uNight: { value: 0 },
      }]),
    });
    this.mat.uniforms.uTime = sharedUniforms.uTime;
    this.mat.uniforms.uHeight.value = heightTex;
    const g = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 200, 200);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    for (const w of LOCAL_WATERS) {
      const m = this.mat.clone();
      m.uniforms.uTime = sharedUniforms.uTime;
      m.uniforms.uHeight.value = heightTex;
      m.uniforms.uLevel.value = w.level;
      const lg = new THREE.CircleGeometry(w.r + 1, 40); lg.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(lg, m); mesh.position.set(w.x, w.level, w.z); mesh.renderOrder = 2;
      scene.add(mesh); this.locals.push(mesh);
    }
    this.fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: sharedUniforms.uTime },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
        void main(){ float n = noise(vec2(vUv.x*18.0, vUv.y*6.0 + uTime*3.5)); float n2 = noise(vec2(vUv.x*40.0, vUv.y*12.0 + uTime*5.0));
          vec3 c = mix(vec3(0.3,0.65,0.8), vec3(0.95,1.0,1.0), smoothstep(0.35,0.9,n*0.6+n2*0.5));
          float a = 0.75 * smoothstep(0.0,0.08,vUv.x) * smoothstep(1.0,0.92,vUv.x);
          gl_FragColor = vec4(c, a); }`,
    });
    for (const f of WATERFALLS) {
      const fg = new THREE.PlaneGeometry(f.width, f.topH + 6, 1, 1);
      const m = new THREE.Mesh(fg, this.fallMat);
      m.position.set(f.x, (f.topH - 1.2) / 2 - 2, f.z);
      m.rotation.y = f.dir;
      m.rotateX(-0.12);
      scene.add(m); this.falls.push(m);
    }
  }
  update(sunDir: THREE.Vector3, sky: THREE.Color, night: number) {
    for (const m of [this.mesh, ...this.locals]) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uSunDir.value.copy(sunDir); u.uSky.value.copy(sky); u.uNight.value = night;
    }
  }
  setVisible(v: boolean) { this.mesh.visible = v; this.locals.forEach((l) => (l.visible = v)); this.falls.forEach((f) => (f.visible = v)); }
}
