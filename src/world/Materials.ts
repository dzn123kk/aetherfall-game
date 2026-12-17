import * as THREE from 'three';

export const sharedUniforms = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uPlayerPos: { value: new THREE.Vector3() },
};

let gradient: THREE.DataTexture | null = null;
export function toonGradient() {
  if (gradient) return gradient;
  const data = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 235, 235, 235, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter; gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const toonCache = new Map<string, THREE.Material>();
/** Stylized cel-shaded material with rim light. */
export function toon(color: number | string, opts: { emissive?: number; emissiveIntensity?: number; rim?: number; vertexColors?: boolean; transparent?: boolean; opacity?: number; side?: THREE.Side; wind?: boolean; flat?: boolean } = {}) {
  const key = JSON.stringify([color, opts]);
  const c = toonCache.get(key);
  if (c) return c;
  const m = new THREE.MeshToonMaterial({
    color: new THREE.Color(color as any), gradientMap: toonGradient(), vertexColors: !!opts.vertexColors,
    emissive: new THREE.Color(opts.emissive ?? 0x000000), emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: !!opts.transparent, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide,
  });
  const rim = opts.rim ?? 0.35;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = sharedUniforms.uTime;
    sh.uniforms.uWind = sharedUniforms.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader;
    if (opts.wind) {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
      #endif
        float sway = max(0.0, position.y) * uWind;
        transformed.x += sin(uTime*1.6 + ip.x*0.21 + ip.z*0.13 + position.y*0.5)*sway*0.05;
        transformed.z += cos(uTime*1.3 + ip.z*0.17 + ip.x*0.07)*sway*0.04;`);
    }
    if (rim > 0) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        float rimF = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.5);
        rimF = smoothstep(0.25, 0.6, rimF);
        outgoingLight += rimF * ${rim.toFixed(3)} * (diffuseColor.rgb * 0.7 + vec3(0.18));
        #include <opaque_fragment>`);
    }
  };
  m.customProgramCacheKey = () => key;
  toonCache.set(key, m);
  return m;
}

const glowCache = new Map<string, THREE.Material>();
export function glow(color: number, opacity = 1, additive = true) {
  const key = color + '_' + opacity + '_' + additive;
  if (glowCache.has(key)) return glowCache.get(key)!;
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, toneMapped: false });
  glowCache.set(key, m);
  return m;
}

/** Procedural grayscale detail texture for terrain/rock surfaces. */
export function detailTexture(size = 256, seed = 1) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const base = new Float32Array(size * size);
  for (let i = 0; i < base.length; i++) base[i] = rnd();
  // tileable blur octaves
  const sample = (x: number, y: number) => base[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (const sc of [16, 8, 4, 2]) {
      const fx = Math.floor(x / sc) * sc, fy = Math.floor(y / sc) * sc;
      const tx = (x - fx) / sc, ty = (y - fy) / sc;
      const a = sample(fx, fy), b = sample(fx + sc, fy), c = sample(fx, fy + sc), d = sample(fx + sc, fy + sc);
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      v += ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy) * (sc / 30);
    }
    const g = Math.max(0, Math.min(255, 175 + (v - 0.5) * 120 + (rnd() - 0.5) * 18));
    const i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = g; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
