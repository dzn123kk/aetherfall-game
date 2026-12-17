import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import { settings } from '../core/Settings';

const skyVert = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`;
const skyFrag = `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uNight; uniform float uTime; uniform float uCloud; uniform vec3 uMoonDir; uniform float uCorrupt;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=0.5;} return s; }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(max(h,0.0), 0.55));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 18.0 + pow(sd, 14.0) * 0.35 + pow(sd, 3.0)*0.12) * (1.0 - uNight*0.9);
  // stars
  if (uNight > 0.01 && d.y > 0.0) {
    vec2 sp = d.xz / (d.y + 0.3) * 160.0;
    float st = step(0.996, hash(floor(sp))) * (0.6 + 0.4*sin(uTime*3.0 + hash(floor(sp))*40.0));
    col += vec3(st) * uNight * smoothstep(0.0, 0.25, d.y);
    // aurora-like aether ribbons
    float rib = fbm(vec2(d.x*3.0 + uTime*0.02, d.z*3.0));
    col += vec3(0.2,0.5,0.9) * smoothstep(0.55,0.8,rib) * uNight * 0.25 * smoothstep(0.1,0.5,d.y);
  }
  // moon
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.85,0.9,1.0) * (smoothstep(0.9993,0.9996,md) * 1.4 + pow(md, 60.0)*0.15) * uNight;
  // clouds
  if (d.y > 0.0) {
    vec2 cp = d.xz / (d.y + 0.15) * 1.6 + vec2(uTime*0.006, uTime*0.003);
    float c = fbm(cp);
    float cov = mix(0.62, 0.38, uCloud);
    float cm = smoothstep(cov, cov + 0.25, c) * smoothstep(0.0, 0.2, d.y);
    vec3 cc = mix(vec3(1.0), uHorizon*0.9, 0.35) * mix(1.0, 0.25, uNight) * mix(1.0,0.55,uCloud);
    cc += uSunColor * pow(sd, 6.0) * 0.4 * (1.0-uNight);
    col = mix(col, cc, cm * 0.85);
  }
  col = mix(col, col*vec3(1.1,0.6,1.2), uCorrupt*0.4);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  time = 9; // hours
  dayLengthSec = 1200; // real seconds per full day
  sunDir = new THREE.Vector3();
  fogColor = new THREE.Color();
  night = 0;
  cloud = 0.2;
  regionFog = new THREE.Color(0.72, 0.84, 0.92);
  regionSky = new THREE.Color(0.38, 0.62, 0.95);
  fogDensityMul = 1;
  corrupt = 0;
  indoor = false;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() },
        uSunColor: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: { value: 0 }, uCloud: { value: 0.2 }, uMoonDir: { value: new THREE.Vector3() }, uCorrupt: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    scene.add(this.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.applyShadowSettings();
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a6a3a, 0.9);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.15);
    scene.add(this.ambient);
    scene.fog = new THREE.Fog(0xbcd, 80, 900);
  }
  applyShadowSettings() {
    const s = this.sun.shadow;
    s.mapSize.set(settings.shadowRes, settings.shadowRes);
    const ext = 60;
    s.camera.left = -ext; s.camera.right = ext; s.camera.top = ext; s.camera.bottom = -ext;
    s.camera.near = 1; s.camera.far = 400;
    s.camera.updateProjectionMatrix();
    if (s.map) { s.map.dispose(); (s as any).map = null; }
  }
  setRegion(fog: number[], sky: number[]) { this.regionFog.setRGB(fog[0], fog[1], fog[2]); this.regionSky.setRGB(sky[0], sky[1], sky[2]); }

  update(dt: number, center: THREE.Vector3, scene: THREE.Scene, elapsed: number, viewDist: number) {
    if (!this.indoor) this.time = (this.time + dt * 24 / this.dayLengthSec) % 24;
    const t = this.time;
    const ang = ((t - 6) / 24) * Math.PI * 2; // 6h sunrise, 12h zenith
    this.sunDir.set(Math.cos(ang) * 0.75, Math.sin(ang), 0.45).normalize();
    const sunH = this.sunDir.y;
    this.night = smoothstep(0.08, -0.18, sunH);
    const dusk = smoothstep(0.35, 0.0, Math.abs(sunH)) * (1 - this.night * 0.6);
    const u = this.mat.uniforms;
    const top = new THREE.Color().copy(this.regionSky).lerp(new THREE.Color(0.02, 0.03, 0.09), this.night);
    const hor = new THREE.Color().copy(this.regionFog).lerp(new THREE.Color(1.0, 0.55, 0.3), dusk * 0.7).lerp(new THREE.Color(0.06, 0.08, 0.16), this.night);
    const cloudDark = this.cloud * 0.45;
    top.multiplyScalar(1 - cloudDark); hor.lerp(new THREE.Color(0.55, 0.58, 0.62).multiplyScalar(1 - this.night * 0.85), this.cloud * 0.5);
    u.uTop.value.copy(top); u.uHorizon.value.copy(hor);
    u.uSunDir.value.copy(this.sunDir);
    u.uMoonDir.value.copy(this.sunDir).multiplyScalar(-1);
    const sunCol = new THREE.Color(1, 0.96, 0.88).lerp(new THREE.Color(1, 0.55, 0.25), dusk);
    u.uSunColor.value.copy(sunCol);
    u.uNight.value = this.night; u.uTime.value = elapsed; u.uCloud.value = this.cloud; u.uCorrupt.value = this.corrupt;
    this.mesh.position.copy(center);

    // lights
    const lightDir = this.night > 0.5 ? this.sunDir.clone().multiplyScalar(-1) : this.sunDir;
    this.sun.position.copy(center).addScaledVector(lightDir, 200);
    this.sun.target.position.copy(center);
    const dayI = clamp(sunH * 3, 0, 1) * (1 - this.cloud * 0.55);
    this.sun.intensity = this.indoor ? 0 : lerp(0.35 * (1 - this.cloud * 0.5), 2.6, dayI) * (this.night > 0.5 ? 1 : clamp(sunH * 4 + 0.2, 0, 1));
    this.sun.color.copy(this.night > 0.5 ? new THREE.Color(0.6, 0.7, 1.0) : sunCol);
    this.hemi.intensity = this.indoor ? 0.4 : lerp(0.35, 1.0, 1 - this.night) * (1 - this.cloud * 0.2);
    this.hemi.color.copy(top).lerp(new THREE.Color(1, 1, 1), 0.5);
    this.ambient.intensity = this.indoor ? 0.18 : 0.12 + this.night * 0.1;
    // fog
    this.fogColor.copy(hor);
    const fog = scene.fog as THREE.Fog;
    if (!this.indoor) {
      fog.color.copy(this.fogColor);
      const far = Math.max(180, viewDist) / this.fogDensityMul;
      fog.far = far; fog.near = Math.min(far * 0.15, 60 / this.fogDensityMul);
    }
  }
}
