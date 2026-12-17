import * as THREE from 'three';
import { NPCDef } from '../data/story';
import { buildHumanoid } from './Models';
import { HumanoidRig } from './Rig';
import { glow } from '../world/Materials';
import { dampAngle } from '../core/math';

export class NPC {
  rig: HumanoidRig;
  root: THREE.Group;
  pos = new THREE.Vector3();
  home = new THREE.Vector3();
  facing = 0;
  target = new THREE.Vector3();
  wait = 2;
  marker: THREE.Mesh;
  markerKind: '' | 'quest' | 'turnin' | 'shop' = '';
  talking = false;
  t = Math.random() * 10;
  constructor(public def: NPCDef, x: number, y: number, z: number, scene: THREE.Scene) {
    this.rig = buildHumanoid(def.spec, def.spec.height ?? 1);
    this.root = this.rig.root;
    this.pos.set(x, y, z); this.home.copy(this.pos); this.target.copy(this.pos);
    this.facing = Math.random() * 6.28;
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glow(0xffd040));
    this.marker.scale.y = 1.6; this.marker.position.y = 2.45; this.marker.visible = false;
    this.root.add(this.marker);
    scene.add(this.root);
    this.root.position.copy(this.pos);
  }
  setMarker(kind: '' | 'quest' | 'turnin' | 'shop') {
    this.markerKind = kind;
    this.marker.visible = kind !== '';
    const c = kind === 'quest' ? 0xffd040 : kind === 'turnin' ? 0x60ff80 : 0x80c8ff;
    (this.marker.material as THREE.MeshBasicMaterial) = glow(c) as THREE.MeshBasicMaterial;
  }
  update(dt: number, ground: (x: number, z: number) => number, playerPos: THREE.Vector3, wanders: boolean) {
    this.t += dt;
    const dP = this.pos.distanceTo(playerPos);
    let speed = 0;
    if (this.talking || dP < 4) {
      this.facing = dampAngle(this.facing, Math.atan2(playerPos.x - this.pos.x, playerPos.z - this.pos.z), 6, dt);
    } else if (wanders) {
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.5) {
        this.wait -= dt;
        if (this.wait <= 0) {
          const a = Math.random() * 6.28, r = Math.random() * 7;
          this.target.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
          this.wait = 3 + Math.random() * 6;
        }
      } else {
        speed = 1.3;
        this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 5, dt);
        this.pos.x += Math.sin(this.facing) * speed * dt; this.pos.z += Math.cos(this.facing) * speed * dt;
      }
    }
    this.pos.y = ground(this.pos.x, this.pos.z);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.facing;
    if (this.marker.visible) { this.marker.rotation.y += dt * 2; this.marker.position.y = 2.45 + Math.sin(this.t * 2) * 0.1; }
    const near = dP < 60;
    this.root.visible = dP < 160;
    if (near) {
      this.rig.armR.active = false; this.rig.armL.active = false;
      this.rig.pose(dt, speed > 0 ? 'move' : 'idle', speed, this.t, 0);
      if (this.talking) { const tg = this.rig.targets.get(this.rig.upperArmR); if (tg) tg[0] = -0.6 + Math.sin(this.t * 3) * 0.3; }
      this.rig.apply(dt, 10, speed, this.t);
    }
  }
  dispose() {
    this.root.removeFromParent();
  }
}
