export type Branch = 'blade' | 'guard' | 'aether';
export interface SkillNode { id: string; name: string; desc: string; branch: Branch; tier: number; max: number; req?: string; active?: string; minLevel?: number }
export const BRANCH_NAMES: Record<Branch, string> = { blade: 'Caminho da Lâmina', guard: 'Caminho da Guarda', aether: 'Caminho do Éter' };
export const SKILL_TREE: SkillNode[] = [
  { id: 'b_sharp', name: 'Fio Afiado', desc: '+8% de dano por nível.', branch: 'blade', tier: 0, max: 3 },
  { id: 'b_crit', name: 'Olho do Predador', desc: '+5% de chance crítica por nível.', branch: 'blade', tier: 1, max: 3, req: 'b_sharp' },
  { id: 'b_finisher', name: 'Combo Estendido', desc: 'Após o último golpe leve, aperte Ataque Pesado para um finalizador giratório devastador.', branch: 'blade', tier: 1, max: 1, req: 'b_sharp' },
  { id: 'b_gale', name: 'Vendaval Cortante', desc: 'HABILIDADE: avança como um relâmpago cortando todos no caminho.', branch: 'blade', tier: 2, max: 1, req: 'b_crit', active: 'gale' },
  { id: 'b_wrath', name: 'Ira do Sobrevivente', desc: '+25% de dano quando a vida estiver abaixo de 50%.', branch: 'blade', tier: 2, max: 1, req: 'b_finisher' },
  { id: 'b_cyclone', name: 'Ciclone de Aço', desc: 'HABILIDADE: um turbilhão de cortes que puxa e dilacera inimigos ao redor.', branch: 'blade', tier: 3, max: 1, req: 'b_gale', active: 'cyclone', minLevel: 8 },
  { id: 'b_dance', name: 'Dança das Mil Lâminas', desc: 'SUPREMA: o tempo para e você desfere cortes instantâneos em todos os inimigos próximos.', branch: 'blade', tier: 4, max: 1, req: 'b_cyclone', active: 'dance', minLevel: 15 },
  { id: 'g_iron', name: 'Pele de Ferro', desc: '+10% de vida máxima por nível.', branch: 'guard', tier: 0, max: 3 },
  { id: 'g_parry', name: 'Aparar Preciso', desc: 'Aumenta a janela de parry em 50ms por nível.', branch: 'guard', tier: 1, max: 2, req: 'g_iron' },
  { id: 'g_counter', name: 'Retaliação', desc: 'Contra-ataques após parry causam +50% de dano e restauram 10% de vida.', branch: 'guard', tier: 1, max: 1, req: 'g_iron' },
  { id: 'g_breath', name: 'Fôlego de Ferro', desc: '+15% de regeneração de vigor por nível.', branch: 'guard', tier: 2, max: 3, req: 'g_parry' },
  { id: 'g_bastion', name: 'Bastião', desc: 'HABILIDADE: postura inquebrável por 4s, aparando automaticamente todos os golpes.', branch: 'guard', tier: 2, max: 1, req: 'g_counter', active: 'bastion' },
  { id: 'g_second', name: 'Segunda Chance', desc: 'Ao sofrer um golpe fatal, sobrevive com 30% de vida (recarga de 5 minutos).', branch: 'guard', tier: 3, max: 1, req: 'g_breath', minLevel: 10 },
  { id: 'g_fortress', name: 'Fortaleza Etérea', desc: 'SUPREMA: escudo etéreo que absorve dano, cura 40% da vida e repele inimigos.', branch: 'guard', tier: 4, max: 1, req: 'g_second', active: 'fortress', minLevel: 15 },
  { id: 'a_affinity', name: 'Afinidade Etérea', desc: '+12% de dano de habilidades por nível.', branch: 'aether', tier: 0, max: 3 },
  { id: 'a_time', name: 'Tempo Fraturado', desc: 'Esquiva perfeita: câmera lenta dura +60% e o próximo golpe é crítico.', branch: 'aether', tier: 1, max: 1, req: 'a_affinity' },
  { id: 'a_cool', name: 'Fluxo Contínuo', desc: '-10% de recarga das habilidades por nível.', branch: 'aether', tier: 1, max: 3, req: 'a_affinity' },
  { id: 'a_moon', name: 'Queda Lunar', desc: 'HABILIDADE: salta aos céus e despenca criando uma cratera etérea.', branch: 'aether', tier: 2, max: 1, req: 'a_cool', active: 'moonfall' },
  { id: 'a_siphon', name: 'Sifão', desc: 'Golpes restauram vigor e geram +30% de energia suprema.', branch: 'aether', tier: 2, max: 1, req: 'a_time' },
  { id: 'a_storm', name: 'Lâminas Espectrais', desc: 'HABILIDADE: invoca 5 lâminas espectrais que perseguem inimigos.', branch: 'aether', tier: 3, max: 1, req: 'a_moon', active: 'spectral', minLevel: 10 },
  { id: 'a_judgement', name: 'Julgamento Celeste', desc: 'SUPREMA: uma chuva de espadas de luz devasta a área.', branch: 'aether', tier: 4, max: 1, req: 'a_storm', active: 'judgement', minLevel: 15 },
];
export interface ActiveSkill { id: string; name: string; cd: number; stamina: number; ult?: boolean; icon: string; color: number }
export const ACTIVE_SKILLS: Record<string, ActiveSkill> = {
  wave: { id: 'wave', name: 'Onda Etérea', cd: 6, stamina: 15, icon: '〜', color: 0x40e0ff },
  gale: { id: 'gale', name: 'Vendaval Cortante', cd: 8, stamina: 20, icon: '➤', color: 0x9fe8ff },
  cyclone: { id: 'cyclone', name: 'Ciclone de Aço', cd: 12, stamina: 25, icon: '❂', color: 0xffd070 },
  bastion: { id: 'bastion', name: 'Bastião', cd: 18, stamina: 10, icon: '⛨', color: 0xffc040 },
  moonfall: { id: 'moonfall', name: 'Queda Lunar', cd: 11, stamina: 25, icon: '☾', color: 0xa0a0ff },
  spectral: { id: 'spectral', name: 'Lâminas Espectrais', cd: 14, stamina: 20, icon: '✧', color: 0x80ffe0 },
  dance: { id: 'dance', name: 'Dança das Mil Lâminas', cd: 0, stamina: 0, ult: true, icon: '✺', color: 0xffffff },
  fortress: { id: 'fortress', name: 'Fortaleza Etérea', cd: 0, stamina: 0, ult: true, icon: '◈', color: 0xffd070 },
  judgement: { id: 'judgement', name: 'Julgamento Celeste', cd: 0, stamina: 0, ult: true, icon: '☀', color: 0xfff0a0 },
};
