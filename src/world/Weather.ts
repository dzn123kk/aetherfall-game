import * as THREE from 'three';
import { RNG } from '../core/math';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'blizzard' | 'sandstorm' | 'fog';
export const WEATHER_NAMES: Record<WeatherKind, string> = { clear: 'Céu limpo', cloudy: 'Nublado', rain: 'Chuva', storm: 'Tempestade', snow: 'Neve', blizzard: 'Nevasca', sandstorm: 'Tempestade de areia', fog: 'Névoa' };

export class Weather {
  kind: WeatherKind = 'clear';
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  count = 3000;
  vel: Float32Array;
  timer = 120;
  intensity = 0;
  targetIntensity = 0;
  flash = 0;
  lightning: THREE.PointLight;
  rng = new RNG(99);
  onThunder: (() => void) | null = null;
  constructor(scene: THREE.Scene) {
    this.geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) { pos[i * 3] = (Math.random() - 0.5) * 80; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * 80; this.vel[i] = 0.7 + Math.random() * 0.6; }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.PointsMaterial({ color: 0xaaccff, size: 0.12, transparent: true, opacity: 0.6, depthWrite: false });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.lightning = new THREE.PointLight(0xccddff, 0, 600);
    scene.add(this.lightning);
  }
  set(kind: WeatherKind) {
    this.kind = kind;
    this.targetIntensity = kind === 'clear' || kind === 'cloudy' || kind === 'fog' ? 0 : 1;
    const c = kind === 'snow' || kind === 'blizzard' ? 0xffffff : kind === 'sandstorm' ? 0xd8b070 : 0xaaccff;
    this.mat.color.setHex(c);
    this.mat.size = kind === 'snow' || kind === 'blizzard' ? 0.25 : kind === 'sandstorm' ? 0.18 : 0.1;
  }
  cloudiness() { return { clear: 0.1, cloudy: 0.6, rain: 0.85, storm: 1, snow: 0.7, blizzard: 1, sandstorm: 0.5, fog: 0.6 }[this.kind]; }
  fogMul() { return { clear: 1, cloudy: 1.2, rain: 1.8, storm: 2.4, snow: 1.8, blizzard: 4, sandstorm: 4, fog: 4.5 }[this.kind]; }
  update(dt: number, center: THREE.Vector3, regionWeather: string[], indoor: boolean) {
    this.timer -= dt;
    if (this.timer <= 0) { this.timer = 150 + this.rng.range(0, 200); this.set(this.rng.pick(regionWeather) as WeatherKind); }
    this.intensity += (this.targetIntensity - this.intensity) * Math.min(1, dt * 0.5);
    this.points.visible = !indoor && this.intensity > 0.02;
    this.mat.opacity = 0.6 * this.intensity;
    if (this.points.visible) {
      const pos = this.geo.attributes.position.array as Float32Array;
      const snow = this.kind === 'snow' || this.kind === 'blizzard';
      const sand = this.kind === 'sandstorm';
      const fall = snow ? 4 : sand ? 2 : 28;
      const wind = this.kind === 'blizzard' ? 14 : sand ? 22 : this.kind === 'storm' ? 6 : 1.5;
      for (let i = 0; i < this.count; i++) {
        let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        y -= fall * this.vel[i] * dt;
        x += wind * dt * this.vel[i] + (snow ? Math.sin(y + i) * dt : 0);
        if (y < 0) y += 40;
        if (x > 40) x -= 80; if (x < -40) x += 80;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      }
      this.geo.attributes.position.needsUpdate = true;
      this.points.position.set(center.x, center.y - 10, center.z);
    }
    // lightning
    this.flash = Math.max(0, this.flash - dt * 4);
    if (!indoor && this.kind === 'storm' && Math.random() < dt * 0.12) {
      this.flash = 1;
      this.lightning.position.set(center.x + this.rng.range(-200, 200), center.y + 150, center.z + this.rng.range(-200, 200));
      setTimeout(() => this.onThunder?.(), 400 + Math.random() * 1200);
    }
    this.lightning.intensity = this.flash * 6000;
  }
}
