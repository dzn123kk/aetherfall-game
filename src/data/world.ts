// Static world layout data: regions, settlements, landmarks, dungeon entrances, waypoints.
export const WORLD_HALF = 1024;
export interface RegionDef { id: number; key: string; name: string; subtitle: string; cx: number; cz: number; fog: number[]; sky: number[]; music: string; level: [number, number]; weather: string[] }
export const REGIONS: RegionDef[] = [
  { id: 0, key: 'vale', name: 'Vale Verdejante', subtitle: 'Onde a Ordem caiu', cx: 0, cz: 0, fog: [0.72, 0.84, 0.92], sky: [0.38, 0.62, 0.95], music: 'vale', level: [1, 8], weather: ['clear', 'clear', 'cloudy', 'rain'] },
  { id: 1, key: 'frost', name: 'Picos de Gelofrio', subtitle: 'O reino dos jarls congelados', cx: 0, cz: -640, fog: [0.82, 0.88, 0.95], sky: [0.55, 0.7, 0.92], music: 'frost', level: [8, 16], weather: ['snow', 'clear', 'snow', 'blizzard'] },
  { id: 2, key: 'desert', name: 'Dunas de Solcinza', subtitle: 'Areias que guardam prisões', cx: 640, cz: 0, fog: [0.95, 0.85, 0.68], sky: [0.5, 0.68, 0.92], music: 'desert', level: [16, 24], weather: ['clear', 'clear', 'sandstorm', 'clear'] },
  { id: 3, key: 'marsh', name: 'Pântanos de Lumebruma', subtitle: 'Terra amaldiçoada de Duskhollow', cx: 0, cz: 640, fog: [0.45, 0.5, 0.48], sky: [0.38, 0.45, 0.52], music: 'marsh', level: [24, 32], weather: ['fog', 'rain', 'fog', 'storm'] },
  { id: 4, key: 'ruins', name: 'Ruínas de Altocéu', subtitle: 'Santuário da Primeira Luz', cx: -640, cz: 0, fog: [0.85, 0.82, 0.9], sky: [0.45, 0.6, 0.98], music: 'ruins', level: [32, 40], weather: ['clear', 'cloudy', 'clear', 'rain'] },
];
export type StampType = 'flatten' | 'plateau' | 'pool' | 'island';
export interface Stamp { x: number; z: number; r: number; type: StampType; h?: number; r2?: number }
export const SPIRE = { x: 0, z: 0 };
export interface Settlement { id: string; name: string; x: number; z: number; r: number; region: number; style: string; houses: number }
export const SETTLEMENTS: Settlement[] = [
  { id: 'elderbrook', name: 'Vila de Elderbrook', x: 190, z: 170, r: 55, region: 0, style: 'vale', houses: 9 },
  { id: 'frosthold', name: 'Frosthold', x: -130, z: -560, r: 50, region: 1, style: 'frost', houses: 8 },
  { id: 'qadira', name: 'Oásis de Qadira', x: 560, z: 150, r: 55, region: 2, style: 'desert', houses: 9 },
  { id: 'gloomwater', name: 'Gloomwater', x: 200, z: 590, r: 48, region: 3, style: 'marsh', houses: 8 },
  { id: 'skyreach', name: 'Posto de Altocéu', x: -560, z: -160, r: 50, region: 4, style: 'ruins', houses: 7 },
];
export interface DungeonEntrance { id: string; x: number; z: number; region: number }
export const DUNGEON_ENTRANCES: DungeonEntrance[] = [
  { id: 'temple', x: -220, z: 240, region: 0 },
  { id: 'crystal', x: 170, z: -770, region: 1 },
  { id: 'prison', x: 790, z: -130, region: 2 },
  { id: 'castle', x: -60, z: 735, region: 3 },
  { id: 'sanctuary', x: -810, z: 70, region: 4 },
  { id: 'labyrinth', x: 70, z: -250, region: 0 },
  { id: 'spire', x: 0, z: 0, region: 0 },
];
export interface Waypoint { id: string; name: string; x: number; z: number }
export const WAYPOINTS: Waypoint[] = [
  { id: 'wp_elder', name: 'Santuário de Elderbrook', x: 225, z: 140 },
  { id: 'wp_lake', name: 'Margem da Espiral', x: 120, z: -60 },
  { id: 'wp_temple', name: 'Bosque do Templo', x: -190, z: 205 },
  { id: 'wp_falls', name: 'Cascata dos Ecos', x: -150, z: -130 },
  { id: 'wp_frost', name: 'Portões de Frosthold', x: -95, z: -525 },
  { id: 'wp_crystal', name: 'Passo Cristalino', x: 140, z: -720 },
  { id: 'wp_qadira', name: 'Oásis de Qadira', x: 520, z: 120 },
  { id: 'wp_prison', name: 'Cânion de Khar', x: 750, z: -95 },
  { id: 'wp_gloom', name: 'Píer de Gloomwater', x: 165, z: 560 },
  { id: 'wp_castle', name: 'Ponte de Duskhollow', x: -40, z: 690 },
  { id: 'wp_sky', name: 'Posto de Altocéu', x: -530, z: -130 },
  { id: 'wp_sanct', name: 'Escadaria da Primeira Luz', x: -770, z: 60 },
  { id: 'wp_ruinfalls', name: 'Terraços Cantantes', x: -600, z: 230 },
  { id: 'wp_lab', name: 'Portal do Labirinto', x: 95, z: -230 },
];
export interface Waterfall { x: number; z: number; topH: number; dir: number; width: number }
export const WATERFALLS: Waterfall[] = [
  { x: -200, z: -150, topH: 38, dir: 0, width: 10 },
  { x: -620, z: 260, topH: 70, dir: Math.PI / 2, width: 12 },
  { x: 30, z: -470, topH: 55, dir: Math.PI, width: 8 },
];
export const STAMPS: Stamp[] = [
  ...SETTLEMENTS.map((s) => ({ x: s.x, z: s.z, r: s.r + 15, type: 'flatten' as StampType })),
  ...DUNGEON_ENTRANCES.filter((d) => d.id !== 'spire').map((d) => ({ x: d.x, z: d.z, r: 26, type: 'flatten' as StampType })),
  ...WAYPOINTS.map((w) => ({ x: w.x, z: w.z, r: 8, type: 'flatten' as StampType })),
  { x: -60, z: 780, r: 75, type: 'flatten' }, // castle grounds
  { x: 620, z: 190, r: 45, type: 'pool', h: -5 }, // oasis
  // waterfall plateaus + pools (plateau behind fall, pool in front)
  ...WATERFALLS.flatMap((w) => {
    const bx = w.x - Math.sin(w.dir) * 40, bz = w.z - Math.cos(w.dir) * 40;
    const px = w.x + Math.sin(w.dir) * 22, pz = w.z + Math.cos(w.dir) * 22;
    return [
      { x: bx, z: bz, r: 42, type: 'plateau' as StampType, h: w.topH, r2: 35 },
      { x: px, z: pz, r: 20, type: 'pool' as StampType, h: -4 },
    ];
  }),
];
export const LOCAL_WATERS = WATERFALLS.map((w) => ({ x: w.x - Math.sin(w.dir) * 40, z: w.z - Math.cos(w.dir) * 40, r: 36, level: w.topH - 1.2 }));
