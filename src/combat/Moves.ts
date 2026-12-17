import { WeaponType } from '../data/items';

const D = Math.PI / 180;
/** A swing arc in character space. Angles in radians; a=0 is forward, + is toward character's right (in tilted plane). */
export interface Swing { a0: number; a1: number; tilt: number; h: number; hand: 'R' | 'L' | 'both' }
export interface AttackDef {
  id: string; windup: number; active: number; recover: number;
  dmg: number; posture: number; range: number; arc: number; lunge: number;
  hitstop: number; knock: number; stamina: number;
  swings: Swing[];
  spin?: number; launch?: boolean; aoe?: number; wave?: boolean; multi?: number; slam?: boolean;
  shake?: number; unblockable?: boolean; air?: boolean; cancel?: number; heavy?: boolean;
}
const A = (id: string, o: Partial<AttackDef> & { swings: Swing[] }): AttackDef => ({
  id, windup: 0.12, active: 0.12, recover: 0.25, dmg: 1, posture: 10, range: 2.6, arc: 120 * D, lunge: 1.2, hitstop: 0.05, knock: 1, stamina: 0, cancel: 0.5, ...o,
});
const SW = (a0: number, a1: number, tilt = 0, h = 1.3, hand: Swing['hand'] = 'R'): Swing => ({ a0: a0 * D, a1: a1 * D, tilt: tilt * D, h, hand });

export interface WeaponStyle {
  type: WeaponType; speed: number; reach: number; postureMul: number; blockMul: number; moveMul: number; bladeLen: number;
  combo: AttackDef[]; heavy: AttackDef; charged: AttackDef[]; air: AttackDef[]; plunge: AttackDef; finisher: AttackDef; sprint: AttackDef; counter: AttackDef;
  desc: string;
}
const plunge = (mul: number) => A('plunge', { windup: 0.05, active: 0.2, recover: 0.35, dmg: 2.2 * mul, posture: 40, range: 4.5, arc: 360 * D, lunge: 0, hitstop: 0.12, knock: 4, aoe: 4.5, slam: true, shake: 0.8, swings: [SW(110, -40, 90, 1.5, 'both')], heavy: true });

export const STYLES: Record<WeaponType, WeaponStyle> = {
  katana: {
    type: 'katana', speed: 1.15, reach: 1.0, postureMul: 1, blockMul: 1, moveMul: 1, bladeLen: 1.15,
    desc: 'Rápida e precisa. Combos longos de 5 golpes, críticos elevados e saque-relâmpago carregado.',
    combo: [
      A('k1', { swings: [SW(110, -90, 15)], dmg: 0.8 }),
      A('k2', { swings: [SW(-100, 100, -20)], dmg: 0.85 }),
      A('k3', { swings: [SW(120, -50, 80)], dmg: 0.9, arc: 70 * D, range: 2.9 }),
      A('k4', { swings: [SW(-60, 80, -45), SW(80, -90, 20)], dmg: 0.6, multi: 2, active: 0.2 }),
      A('k5', { windup: 0.2, active: 0.14, recover: 0.45, swings: [SW(150, -150, 5)], dmg: 1.8, posture: 30, spin: Math.PI * 2, arc: 360 * D, range: 3.2, hitstop: 0.09, knock: 3, shake: 0.4, lunge: 2.5 }),
    ],
    heavy: A('kh', { windup: 0.28, active: 0.12, recover: 0.4, swings: [SW(130, -70, 60)], dmg: 1.6, posture: 28, stamina: 14, hitstop: 0.09, knock: 2.5, range: 3, lunge: 2, heavy: true, shake: 0.3 }),
    charged: [
      A('kc1', { windup: 0.05, active: 0.12, recover: 0.4, swings: [SW(100, -100, 0)], dmg: 2.0, posture: 35, lunge: 6, range: 3.2, stamina: 20, hitstop: 0.1, heavy: true, shake: 0.4 }),
      A('kc2', { windup: 0.05, active: 0.18, recover: 0.5, swings: [SW(100, -100, 0), SW(-100, 100, 30)], dmg: 1.7, multi: 2, posture: 50, lunge: 9, range: 3.4, stamina: 25, hitstop: 0.12, heavy: true, shake: 0.6, wave: true }),
      A('kc3', { windup: 0.05, active: 0.25, recover: 0.6, swings: [SW(150, -150, 0), SW(-120, 120, 40), SW(120, -60, 85)], dmg: 1.6, multi: 3, posture: 70, lunge: 12, range: 3.6, stamina: 30, hitstop: 0.16, heavy: true, shake: 1, wave: true }),
    ],
    air: [A('ka1', { swings: [SW(100, -90, 20)], dmg: 0.8, air: true, lunge: 0.3 }), A('ka2', { swings: [SW(-90, 100, -20)], dmg: 0.8, air: true, lunge: 0.3 }), A('ka3', { swings: [SW(130, -60, 85)], dmg: 1.2, air: true, lunge: 0.3, knock: 3 })],
    plunge: plunge(1),
    finisher: A('kf', { windup: 0.15, active: 0.25, recover: 0.4, swings: [SW(170, -170, 0), SW(-170, 170, 10)], spin: Math.PI * 4, dmg: 1.2, multi: 3, posture: 40, arc: 360 * D, range: 3.4, stamina: 18, hitstop: 0.06, shake: 0.5, heavy: true }),
    sprint: A('ks', { windup: 0.08, active: 0.14, recover: 0.35, swings: [SW(110, -110, 10)], dmg: 1.3, lunge: 5, range: 3, posture: 20 }),
    counter: A('kco', { windup: 0.04, active: 0.12, recover: 0.3, swings: [SW(-120, 120, -30), SW(120, -120, 30)], dmg: 3, multi: 2, posture: 60, lunge: 3, hitstop: 0.14, shake: 0.6, heavy: true }),
  },
  dual: {
    type: 'dual', speed: 1.35, reach: 0.85, postureMul: 0.75, blockMul: 0.8, moveMul: 1.05, bladeLen: 0.85,
    desc: 'Duas lâminas velozes. Combos de 6 golpes, giros devastadores e grande mobilidade.',
    combo: [
      A('d1', { swings: [SW(100, -80, 10, 1.3, 'R')], dmg: 0.55, range: 2.2 }),
      A('d2', { swings: [SW(-100, 80, -10, 1.3, 'L')], dmg: 0.55, range: 2.2 }),
      A('d3', { swings: [SW(90, -90, 30, 1.3, 'R'), SW(-90, 90, 30, 1.3, 'L')], dmg: 0.45, multi: 2, active: 0.16, range: 2.3 }),
      A('d4', { swings: [SW(170, -170, 0, 1.2, 'R'), SW(-10, 340, 0, 1.2, 'L')], spin: Math.PI * 2, dmg: 0.5, multi: 2, arc: 360 * D, active: 0.2, range: 2.6 }),
      A('d5', { swings: [SW(-40, 60, -70, 1.3, 'R'), SW(40, -60, -70, 1.3, 'L')], dmg: 0.7, launch: true, range: 2.3 }),
      A('d6', { windup: 0.15, active: 0.2, recover: 0.4, swings: [SW(120, -40, 88, 1.4, 'R'), SW(-120, 40, 88, 1.4, 'L')], dmg: 1.4, multi: 1, posture: 25, hitstop: 0.09, knock: 3, shake: 0.4, lunge: 2.2 }),
    ],
    heavy: A('dh', { windup: 0.2, active: 0.3, recover: 0.35, swings: [SW(170, -170, 0, 1.2, 'R'), SW(-10, 340, 0, 1.2, 'L')], spin: Math.PI * 4, dmg: 0.6, multi: 4, arc: 360 * D, range: 2.8, stamina: 14, heavy: true }),
    charged: [
      A('dc1', { windup: 0.05, active: 0.4, recover: 0.4, swings: [SW(170, -170, 0, 1.2, 'R'), SW(-10, 340, 0, 1.2, 'L')], spin: Math.PI * 6, dmg: 0.6, multi: 5, arc: 360 * D, range: 3, stamina: 20, heavy: true, lunge: 4 }),
      A('dc2', { windup: 0.05, active: 0.55, recover: 0.45, swings: [SW(170, -170, 0, 1.2, 'R'), SW(-10, 340, 0, 1.2, 'L')], spin: Math.PI * 8, dmg: 0.55, multi: 7, arc: 360 * D, range: 3.6, stamina: 25, heavy: true, lunge: 6, wave: true }),
      A('dc3', { windup: 0.05, active: 0.7, recover: 0.5, swings: [SW(170, -170, 0, 1.2, 'R'), SW(-10, 340, 0, 1.2, 'L')], spin: Math.PI * 10, dmg: 0.55, multi: 9, arc: 360 * D, range: 4.2, stamina: 30, heavy: true, lunge: 8, wave: true, shake: 0.6 }),
    ],
    air: [A('da1', { swings: [SW(100, -80, 10, 1.3, 'R')], dmg: 0.55, air: true, lunge: 0.2 }), A('da2', { swings: [SW(-100, 80, -10, 1.3, 'L')], dmg: 0.55, air: true, lunge: 0.2 }), A('da3', { swings: [SW(170, -170, 0, 1.2, 'R'), SW(-10, 340, 0, 1.2, 'L')], spin: Math.PI * 2, dmg: 0.5, multi: 2, arc: 360 * D, air: true, lunge: 0.2 })],
    plunge: plunge(0.85),
    finisher: A('df', { windup: 0.1, active: 0.35, recover: 0.4, swings: [SW(120, -120, 45, 1.3, 'R'), SW(-120, 120, -45, 1.3, 'L')], dmg: 0.6, multi: 5, posture: 30, stamina: 16, range: 2.8, hitstop: 0.04, lunge: 2, heavy: true }),
    sprint: A('ds', { windup: 0.06, active: 0.2, recover: 0.3, swings: [SW(170, -170, 0, 1.2, 'R'), SW(-10, 340, 0, 1.2, 'L')], spin: Math.PI * 2, dmg: 0.8, multi: 2, arc: 360 * D, lunge: 5 }),
    counter: A('dco', { windup: 0.03, active: 0.25, recover: 0.3, swings: [SW(-120, 120, -30, 1.3, 'L'), SW(120, -120, 30, 1.3, 'R')], dmg: 1.4, multi: 4, posture: 50, lunge: 3, hitstop: 0.1, shake: 0.5, heavy: true }),
  },
  long: {
    type: 'long', speed: 1.0, reach: 1.1, postureMul: 1.15, blockMul: 1.3, moveMul: 1, bladeLen: 1.3,
    desc: 'Equilibrada e sólida. Melhor bloqueio, golpes com bom alcance e estocadas poderosas.',
    combo: [
      A('l1', { swings: [SW(110, -80, 20, 1.3, 'both')], dmg: 0.95, range: 2.9 }),
      A('l2', { swings: [SW(-90, 110, -25, 1.3, 'both')], dmg: 1.0, range: 2.9 }),
      A('l3', { windup: 0.16, swings: [SW(5, 0, 0, 1.25, 'both')], dmg: 1.2, arc: 40 * D, range: 3.8, lunge: 2.5, posture: 18 }),
      A('l4', { windup: 0.22, active: 0.14, recover: 0.5, swings: [SW(150, -60, 88, 1.5, 'both')], dmg: 1.9, posture: 32, hitstop: 0.1, knock: 3, shake: 0.5, range: 3.3, aoe: 2.5, slam: true }),
    ],
    heavy: A('lh', { windup: 0.3, active: 0.14, recover: 0.45, swings: [SW(140, -80, 70, 1.5, 'both')], dmg: 1.7, posture: 32, stamina: 14, hitstop: 0.1, knock: 3, range: 3.3, lunge: 1.6, heavy: true, shake: 0.4 }),
    charged: [
      A('lc1', { windup: 0.05, active: 0.14, recover: 0.45, swings: [SW(5, 0, 0, 1.25, 'both')], dmg: 2.2, arc: 40 * D, range: 4.5, lunge: 5, posture: 40, stamina: 20, hitstop: 0.11, heavy: true, shake: 0.4 }),
      A('lc2', { windup: 0.05, active: 0.16, recover: 0.5, swings: [SW(150, -60, 88, 1.5, 'both')], dmg: 2.8, range: 4, posture: 55, stamina: 25, hitstop: 0.13, heavy: true, wave: true, aoe: 3, slam: true, shake: 0.7 }),
      A('lc3', { windup: 0.05, active: 0.2, recover: 0.6, swings: [SW(160, -160, 0, 1.3, 'both')], spin: Math.PI * 2, dmg: 3.4, arc: 360 * D, range: 5, posture: 80, stamina: 30, hitstop: 0.16, heavy: true, wave: true, shake: 1 }),
    ],
    air: [A('la1', { swings: [SW(110, -80, 20, 1.3, 'both')], dmg: 0.9, air: true, lunge: 0.3 }), A('la2', { swings: [SW(-90, 110, -25, 1.3, 'both')], dmg: 0.9, air: true, lunge: 0.3 })],
    plunge: plunge(1.15),
    finisher: A('lf', { windup: 0.15, active: 0.2, recover: 0.45, swings: [SW(160, -160, 0, 1.3, 'both')], spin: Math.PI * 2, dmg: 2.0, arc: 360 * D, range: 3.6, posture: 40, stamina: 16, hitstop: 0.1, shake: 0.5, heavy: true }),
    sprint: A('lsp', { windup: 0.08, active: 0.14, recover: 0.4, swings: [SW(5, 0, 0, 1.25, 'both')], dmg: 1.6, arc: 40 * D, range: 4, lunge: 6, posture: 25 }),
    counter: A('lco', { windup: 0.04, active: 0.14, recover: 0.35, swings: [SW(150, -60, 88, 1.5, 'both')], dmg: 3.4, posture: 80, lunge: 2, hitstop: 0.16, shake: 0.7, heavy: true }),
  },
  great: {
    type: 'great', speed: 0.78, reach: 1.3, postureMul: 1.7, blockMul: 1.5, moveMul: 0.92, bladeLen: 1.75,
    desc: 'Lenta e devastadora. Imensa quebra de postura, golpes que não são interrompidos e ondas de choque.',
    combo: [
      A('g1', { windup: 0.2, active: 0.16, recover: 0.35, swings: [SW(120, -100, 15, 1.3, 'both')], dmg: 1.4, posture: 22, range: 3.3, hitstop: 0.08, knock: 2 }),
      A('g2', { windup: 0.22, active: 0.16, recover: 0.4, swings: [SW(-110, 120, -20, 1.3, 'both')], dmg: 1.5, posture: 24, range: 3.3, hitstop: 0.08, knock: 2 }),
      A('g3', { windup: 0.32, active: 0.18, recover: 0.6, swings: [SW(160, -40, 89, 1.6, 'both')], dmg: 2.6, posture: 45, range: 3.6, hitstop: 0.13, knock: 4, aoe: 3.5, slam: true, shake: 0.8, wave: true }),
    ],
    heavy: A('gh', { windup: 0.4, active: 0.2, recover: 0.55, swings: [SW(170, -170, 0, 1.3, 'both')], spin: Math.PI * 2, dmg: 2.2, arc: 360 * D, posture: 40, stamina: 18, range: 3.8, hitstop: 0.12, knock: 4, heavy: true, shake: 0.6 }),
    charged: [
      A('gc1', { windup: 0.05, active: 0.18, recover: 0.6, swings: [SW(160, -40, 89, 1.6, 'both')], dmg: 3.2, posture: 60, range: 4, aoe: 4, slam: true, stamina: 22, hitstop: 0.15, heavy: true, shake: 0.9 }),
      A('gc2', { windup: 0.05, active: 0.2, recover: 0.65, swings: [SW(160, -40, 89, 1.6, 'both')], dmg: 4.2, posture: 85, range: 4.5, aoe: 5.5, slam: true, stamina: 28, hitstop: 0.18, heavy: true, wave: true, shake: 1.1 }),
      A('gc3', { windup: 0.05, active: 0.25, recover: 0.75, swings: [SW(160, -40, 89, 1.6, 'both')], dmg: 5.5, posture: 120, range: 5, aoe: 7.5, slam: true, stamina: 34, hitstop: 0.22, heavy: true, wave: true, shake: 1.5 }),
    ],
    air: [A('ga1', { swings: [SW(130, -60, 70, 1.4, 'both')], dmg: 1.4, air: true, lunge: 0.2, posture: 25 })],
    plunge: plunge(1.5),
    finisher: A('gf', { windup: 0.3, active: 0.35, recover: 0.6, swings: [SW(170, -170, 0, 1.3, 'both')], spin: Math.PI * 4, dmg: 1.6, multi: 3, arc: 360 * D, range: 4, posture: 50, stamina: 24, hitstop: 0.1, shake: 0.7, heavy: true }),
    sprint: A('gsp', { windup: 0.15, active: 0.16, recover: 0.5, swings: [SW(150, -50, 85, 1.5, 'both')], dmg: 2.2, range: 3.6, lunge: 4, posture: 40, aoe: 3, slam: true, shake: 0.5 }),
    counter: A('gco', { windup: 0.05, active: 0.2, recover: 0.45, swings: [SW(170, -170, 0, 1.3, 'both')], spin: Math.PI * 2, dmg: 4.5, arc: 360 * D, posture: 110, hitstop: 0.18, shake: 1, heavy: true }),
  },
};
