import type { HumanSpec } from '../entities/Models';

export interface NPCDef { id: string; name: string; title: string; role: 'quest' | 'smith' | 'alchemist' | 'merchant' | 'enchanter' | 'villager' | 'innkeeper' | 'arena' | 'tailor'; settlement: string; dx: number; dz: number; spec: HumanSpec; lines: string[]; minChapter?: number; maxChapter?: number; shop?: string }
export const NPCS: NPCDef[] = [
  { id: 'lyra', name: 'Lyra Vennick', title: 'Arquivista da Ordem', role: 'quest', settlement: 'elderbrook', dx: 30, dz: -24, spec: { skin: 0xf4dcc8, hair: 0xc84a5a, hairStyle: 'long', coat: 0x3a5a8a, coat2: 0xf0e8d8, trim: 0xe0c060, cape: 0x2a3a5a, eyes: 0x4a8a5a }, lines: ['Os arquivos da Ordem guardam mais segredos do que eu gostaria.', 'Cinco Corações. Cinco reinos. Uma esperança.', 'Você se parece tanto com os cavaleiros dos retratos...'] },
  { id: 'corvin', name: 'Mestre Corvin', title: 'Ferreiro', role: 'smith', settlement: 'elderbrook', dx: -14, dz: 10, spec: { skin: 0xd8a888, hair: 0x8a8a8a, hairStyle: 'short', beard: 0x9a9a9a, coat: 0x5a3a2a, coat2: 0x8a6a4a, bulk: 1.3, pants: 0x3a2a1a }, lines: ['Aço bom não mente. Pessoas, sim.', 'Traga minério e eu faço essa lâmina cantar.', 'Forjei espadas para a Ordem por trinta anos.'] },
  { id: 'mira', name: 'Mira', title: 'Alquimista', role: 'alchemist', settlement: 'elderbrook', dx: 12, dz: 16, spec: { skin: 0xf0d0b0, hair: 0x5a3a2a, hairStyle: 'bun', coat: 0x4a7a4a, coat2: 0xe8e0c8 }, lines: ['Ervas verdejantes curam quase tudo. Quase.', 'Cuidado com os cogumelos azuis do pântano!'] },
  { id: 'bram', name: 'Bram', title: 'Mercador', role: 'merchant', settlement: 'elderbrook', dx: 0, dz: -12, spec: { skin: 0xe0b898, hair: 0x3a2a1a, coat: 0x8a5a2a, coat2: 0xd8c8a8, bulk: 1.25, helmet: 'hood' }, lines: ['Preços justos para heróis! Quase justos.', 'Os bandidos andam ousados nas estradas.'], shop: 'general' },
  { id: 'vesper', name: 'Irmão Vesper', title: 'Peregrino Errante', role: 'villager', settlement: 'elderbrook', dx: -28, dz: -20, spec: { skin: 0xe8c8b0, hair: 0xc8c8d0, hairStyle: 'short', coat: 0x5a4a6a, coat2: 0x8a7a9a, helmet: 'hood', beard: 0xc8c8d0 }, lines: ['A luz do Éter guia os perdidos... e os que se perdem de propósito.', 'Cada Coração que você recupera aquece este velho coração.'] },
  { id: 'tess', name: 'Tess', title: 'Encantadora', role: 'enchanter', settlement: 'elderbrook', dx: -22, dz: 22, spec: { skin: 0xf0d8c0, hair: 0x2a2a4a, hairStyle: 'spiky', coat: 0x4a3a7a, coat2: 0xb8a8e8, trim: 0x80e0ff }, lines: ['Essências elementais podem despertar qualquer lâmina.', 'Mestre Corvin diz que eu tenho mãos de faísca!'], minChapter: 1 },
  { id: 'ingrid', name: 'Jarl Ingrid', title: 'Senhora de Frosthold', role: 'quest', settlement: 'frosthold', dx: 0, dz: -18, spec: { skin: 0xf0e0d8, hair: 0xf0e8c8, hairStyle: 'long', coat: 0x3a5a7a, armor: 0xa8c0d8, cape: 0xe8f0ff, trim: 0xc0d8f0 }, lines: ['Frosthold não se ajoelha. Nem para o gelo, nem para a corrupção.', 'Meu irmão era o melhor de nós.'] },
  { id: 'olaf', name: 'Olaf', title: 'Ferreiro do Norte', role: 'smith', settlement: 'frosthold', dx: 16, dz: 8, spec: { skin: 0xe8c8b0, hair: 0xc86a2a, beard: 0xc86a2a, coat: 0x5a4a3a, bulk: 1.4 }, lines: ['Aço do norte não quebra no frio!'] },
  { id: 'sigrun', name: 'Sigrun', title: 'Mercadora', role: 'merchant', settlement: 'frosthold', dx: -14, dz: 6, spec: { skin: 0xf0e0d0, hair: 0xe8d8a8, hairStyle: 'bun', coat: 0x6a4a3a, coat2: 0xd8c8b8 }, lines: ['Peles, provisões, coragem engarrafada.'], shop: 'general' },
  { id: 'sefa', name: 'Rainha-Mercadora Sefa', title: 'Senhora de Qadira', role: 'quest', settlement: 'qadira', dx: 0, dz: -20, spec: { skin: 0xb88a6a, hair: 0x1a1a1a, hairStyle: 'long', coat: 0xc84a2a, coat2: 0xf0d890, trim: 0xffd060, helmet: 'crown' }, lines: ['Em Qadira, tudo tem um preço. Até a verdade.', 'A prisão de Khar foi construída pela sua Ordem, sabia?'] },
  { id: 'hakim', name: 'Hakim', title: 'Mercador de Especiarias', role: 'merchant', settlement: 'qadira', dx: 14, dz: 10, spec: { skin: 0xa87a5a, helmet: 'turban', coat: 0xd8b880, coat2: 0x2a6a8a, bulk: 1.2 }, lines: ['Sedas, especiarias e lâminas raras!'], shop: 'rare' },
  { id: 'zahra', name: 'Zahra', title: 'Alquimista do Deserto', role: 'alchemist', settlement: 'qadira', dx: -14, dz: 10, spec: { skin: 0xb88a6a, hair: 0x2a1a1a, hairStyle: 'bun', coat: 0x2a6a8a, coat2: 0xf0d890 }, lines: ['O Cardo Solar queima a língua e cura a alma.'] },
  { id: 'brina', name: 'Mãe Brina', title: 'Curandeira do Brejo', role: 'quest', settlement: 'gloomwater', dx: 0, dz: -16, spec: { skin: 0xd8c0a8, hair: 0xd8d8d8, hairStyle: 'long', coat: 0x3a4a3a, coat2: 0x5a4a5a, helmet: 'hood' }, lines: ['A névoa sussurra nomes, criança. O seu também.', 'Morwen era doce, um dia.'] },
  { id: 'fenn', name: 'Fenn', title: 'Comerciante do Píer', role: 'merchant', settlement: 'gloomwater', dx: 14, dz: 8, spec: { skin: 0xc8b098, hair: 0x4a3a2a, coat: 0x3a4a3a, helmet: 'hood' }, lines: ['Tudo que flutua, eu vendo.'], shop: 'general' },
  { id: 'idris', name: 'Capitã Idris', title: 'Guarda de Altocéu', role: 'quest', settlement: 'skyreach', dx: 0, dz: -16, spec: { skin: 0x9a6a4a, hair: 0x1a1a1a, hairStyle: 'short', coat: 0xf0e8d8, armor: 0xffe8a0, cape: 0x4a8ad8, trim: 0x40e0ff }, lines: ['Os autômatos acordaram no dia em que você chegou. Coincidência?', 'A Primeira Luz não pertence a ninguém.'] },
  { id: 'aren', name: 'Aren', title: 'Forjador Celeste', role: 'smith', settlement: 'skyreach', dx: 14, dz: 8, spec: { skin: 0xe8d0b8, hair: 0xf0d080, hairStyle: 'spiky', coat: 0xd8d0c0, armor: 0xf0e8d0, trim: 0x40e0ff }, lines: ['O aço celeste lembra de cada golpe.'] },
  { id: 'nyla', name: 'Nyla', title: 'Encantadora Celeste', role: 'enchanter', settlement: 'skyreach', dx: -14, dz: 8, spec: { skin: 0xf0e0d0, hair: 0x80e0ff, hairStyle: 'long', coat: 0x4a8ad8, coat2: 0xf0f0ff }, lines: ['O Éter responde a quem o escuta.'] },
  { id: 'kaia', name: 'Kaia', title: 'Mestra da Arena', role: 'arena', settlement: 'elderbrook', dx: 34, dz: 6, spec: { skin: 0xc89878, hair: 0xe8e0d8, hairStyle: 'spiky', coat: 0x8a2a2a, coat2: 0x2a2a2a, armor: 0xb0a090, trim: 0xffb040, scarf: 0xffb040, pads: true }, lines: ['A Arena dos Ecos não perdoa. Por isso ela ensina.', 'Cada onda vencida rende Fichas. Fichas compram estilo.', 'Seus amigos também podem tentar — veja quem vai mais longe!'] },
  { id: 'lio', name: 'Lio', title: 'Alfaiate da Ordem', role: 'tailor', settlement: 'elderbrook', dx: -34, dz: 2, spec: { skin: 0xf0d8c0, hair: 0x6a3aa0, hairStyle: 'short', coat: 0x6a3aa0, coat2: 0xf0e0ff, trim: 0xffd060, cape: 0x3a1a60 }, lines: ['Um cavaleiro sem estilo é só um homem com uma espada.', 'Tenho trajes para cada lenda que você vencer.'] },
  { id: 'villager_1', name: 'Aldeã', title: 'Moradora', role: 'villager', settlement: 'elderbrook', dx: 25, dz: 25, spec: { skin: 0xf0d0b8, hair: 0xa86a3a, hairStyle: 'bun', coat: 0x8a6a4a, coat2: 0xe8d8c0 }, lines: ['Dizem que a Espiral no lago brilha mais a cada noite.', 'Obrigada por proteger Elderbrook!'] },
  { id: 'villager_2', name: 'Pescador', title: 'Morador', role: 'villager', settlement: 'gloomwater', dx: -18, dz: 14, spec: { skin: 0xc8a888, coat: 0x4a5a4a, helmet: 'hood' }, lines: ['Os peixes fugiram. Os mortos, não.'] },
  { id: 'villager_3', name: 'Caçador', title: 'Morador', role: 'villager', settlement: 'frosthold', dx: 4, dz: 18, spec: { skin: 0xe8c8b0, hair: 0x6a4a2a, beard: 0x6a4a2a, coat: 0x6a5a4a }, lines: ['Os lobos do norte têm olhos de gelo vivo.'] },
  { id: 'villager_4', name: 'Viajante', title: 'Moradora', role: 'innkeeper', settlement: 'qadira', dx: 4, dz: 20, spec: { skin: 0xb88a6a, hair: 0x2a1a1a, hairStyle: 'long', coat: 0xf0d890, coat2: 0xc84a2a }, lines: ['Descanse à sombra, viajante. O sol de Solcinza não perdoa.'] },
  { id: 'villager_5', name: 'Escriba', title: 'Morador', role: 'villager', settlement: 'skyreach', dx: 4, dz: 18, spec: { skin: 0xe8d0b8, hair: 0x8a8a8a, coat: 0xf0e8d8, helmet: 'hood' }, lines: ['Os terraços cantam quando o vento sopra do oeste.'] },
];

export interface DLine { s: string; t: string; choices?: { t: string; next?: number; action?: string }[] }
export const DIALOGUES: Record<string, DLine[]> = {
  intro: [
    { s: 'Lyra', t: 'Ei... ei! Você está vivo. Pelos Ancestrais, achei que o lago tinha levado você.' },
    { s: 'Lyra', t: 'Esse manto... esse selo. Você é da Ordem da Lâmina Etérea. Mas a Ordem caiu há sete anos, na Espiral Partida.' },
    { s: '{player}', t: 'Eu... lembro de fogo. De uma luz violeta. E de alguém gritando para eu correr.' },
    { s: 'Lyra', t: 'Meu nome é Lyra Vennick. Fui arquivista da Ordem. Desde a queda, a corrupção se espalha pelos cinco reinos.' },
    { s: 'Lyra', t: 'Vá até Elderbrook, a vila a sudeste. Procure Mestre Corvin, o ferreiro. Ele forjava as espadas da Ordem.' },
  ],
  corvin_meet: [
    { s: 'Mestre Corvin', t: 'Esse selo... Não pode ser. Eu achava que todos tinham morrido na Espiral.' },
    { s: 'Mestre Corvin', t: 'Sua lâmina está gasta, garoto, mas sua postura é de cavaleiro. Mostre-me se ainda sabe usá-la.' },
    { s: 'Mestre Corvin', t: 'Espinhosos rondam os campos a oeste da vila. Derrote três deles e eu saberei que você é quem diz ser.' },
    { s: 'Mestre Corvin', t: 'Lembre-se: golpes leves encadeiam combos, segure o ataque pesado para carregar. Bloqueie no instante exato para aparar. Esquive no último segundo e o tempo desacelerará para você.' },
  ],
  corvin_raid: [
    { s: 'Mestre Corvin', t: 'Bom trabalho! Mas... está ouvindo isso? Sinos! Bandidos atacam Elderbrook!' },
    { s: 'Mestre Corvin', t: 'Defenda a vila! Mostre a esses vermes o que é um cavaleiro da Ordem!' },
  ],
  lyra_ch1: [
    { s: 'Lyra', t: 'Você salvou Elderbrook. As pessoas já falam do "cavaleiro do lago".' },
    { s: 'Lyra', t: 'Escute. Encontrei nos arquivos algo terrível: a Ordem não guardava apenas espadas. Guardava cinco relíquias — os Corações de Éter.' },
    { s: 'Lyra', t: 'Juntos, eles selam algo antigo sob a Espiral. Uma corrupção que existia antes dos reinos. Quando a Ordem caiu, os Corações foram espalhados.' },
    { s: 'Lyra', t: 'O primeiro está no Templo de Verdância, a sudoeste. Mas o Guardião do Bosque, Thalor, que o protegia... algo o mudou.' },
    { s: '{player}', t: 'Então eu vou buscá-lo.', choices: [{ t: 'Eu vou recuperar os Corações.', next: 5 }, { t: 'Por que eu? Por que agora?', next: 6 }] },
    { s: 'Lyra', t: 'Que a luz do Éter guie sua lâmina. E... volte vivo. Por favor.' },
    { s: 'Lyra', t: 'Porque você é o último. E porque a corrupção está acordando — dá para ver na Espiral, brilhando mais forte a cada noite. Vá, e volte vivo.' },
  ],
  vesper_ch1: [
    { s: 'Irmão Vesper', t: 'Ah, um cavaleiro da Ordem! Que alegria inesperada para um velho peregrino.' },
    { s: 'Irmão Vesper', t: 'O Templo de Verdância... sim, conheço. Os guardiões de pedra respondem a pressões e chamas. Observe os padrões antes de agir.' },
    { s: 'Irmão Vesper', t: 'E se encontrar os Corações... guarde-os bem. Muitos os desejam.' },
  ],
  lyra_heart1: [
    { s: 'Lyra', t: 'O Coração da Vida! Está pulsando... como se estivesse vivo.' },
    { s: 'Lyra', t: 'Thalor apenas protegia a floresta. A corrupção o consumiu por estar perto do Coração sem o selo da Ordem.' },
    { s: 'Lyra', t: 'Os outros quatro estão nos reinos vizinhos: Gelofrio ao norte, Solcinza a leste, Lumebruma ao sul e Altocéu a oeste. Use os santuários de teletransporte para viajar.' },
    { s: 'Lyra', t: 'Mestre Corvin pode aprimorar suas armas, e Tess, a aprendiz dele, aprendeu a encantá-las. Prepare-se bem.' },
  ],
  ingrid_meet: [
    { s: 'Jarl Ingrid', t: 'Um cavaleiro da Ordem em Frosthold. Os velhos diriam que é um presságio.' },
    { s: 'Jarl Ingrid', t: 'Meu irmão, Hrimvald, desceu às Cavernas Cristalinas para proteger o Coração de Gelo. Voltou... diferente. Ele agora comanda nossos próprios guerreiros contra nós.' },
    { s: 'Jarl Ingrid', t: 'Os Cavaleiros da Geada eram meu povo. Liberte cinco deles do tormento. Depois, desça às cavernas.' },
  ],
  ingrid_go: [
    { s: 'Jarl Ingrid', t: 'Eles estão em paz agora. Obrigada.' },
    { s: 'Jarl Ingrid', t: 'As Cavernas Cristalinas ficam ao nordeste, além do passo. Se meu irmão ainda estiver lá dentro... dê a ele um fim digno.' },
  ],
  ingrid_end: [
    { s: 'Jarl Ingrid', t: 'Então acabou. Hrimvald está livre.' },
    { s: 'Jarl Ingrid', t: 'Antes de cair, ele sussurrou um nome, não foi? "Aldric". O Grão-Mestre da sua Ordem.' },
    { s: '{player}', t: 'Aldric morreu na Espiral. Todos morreram.' },
    { s: 'Jarl Ingrid', t: 'Os mortos não sussurram nos ouvidos dos vivos, cavaleiro. Leve o Coração. E tome cuidado em quem confia.' },
  ],
  sefa_meet: [
    { s: 'Sefa', t: 'O cavaleiro dos Corações. As notícias correm mais rápido que camelos.' },
    { s: 'Sefa', t: 'O Coração da Chama está na Prisão de Khar, sob as areias. Prisão que a SUA Ordem construiu, aliás. O guardião, um Colosso de bronze, ainda obedece às ordens antigas.' },
    { s: 'Sefa', t: 'A entrada está selada. Uma Sentinela de Bronze patrulha as dunas carregando a chave-sigilo. Destrua-a e a prisão se abrirá.' },
  ],
  sefa_end: [
    { s: 'Sefa', t: 'Você voltou da prisão. E pelo seu rosto, viu os registros.' },
    { s: '{player}', t: 'A Ordem prendia pessoas tocadas pela corrupção... e fazia experimentos nelas. Por ordem de Aldric.' },
    { s: 'Sefa', t: 'Nenhuma ordem é pura, cavaleiro. A pergunta é o que você fará com essa verdade.' },
    { s: 'Sefa', t: 'Leve o Coração. Qadira lhe deve isso. E... dizem que uma rainha morta governa os pântanos do sul. Uma rainha que serviu Aldric.' },
  ],
  brina_meet: [
    { s: 'Mãe Brina', t: 'A névoa me disse que você viria. Ela também disse que você trará dor.' },
    { s: 'Mãe Brina', t: 'Morwen, a Rainha Oca, foi tenente da sua Ordem. Fugiu da Espiral com um fragmento de corrupção no peito e transformou Duskhollow em seu túmulo.' },
    { s: 'Mãe Brina', t: 'Seus soldados ocos não deixam ninguém se aproximar do castelo. Derrube seis deles e a ponte ficará livre.' },
  ],
  brina_end: [
    { s: 'Mãe Brina', t: 'Morwen descansa. O pântano respira de novo.' },
    { s: 'Mãe Brina', t: 'Mas você carrega uma pergunta nos olhos. Pergunte à moça dos arquivos. Ela sabe mais do que diz.' },
  ],
  lyra_truth: [
    { s: '{player}', t: 'Morwen disse algo antes de morrer. Que Aldric está vivo. E que você é filha dele.' },
    { s: 'Lyra', t: '...' },
    { s: 'Lyra', t: 'É verdade. Aldric Vennick é meu pai. Eu não sabia que ele estava vivo, juro pelo Éter. Eu só sabia... o que ele fez.' },
    { s: 'Lyra', t: 'Foi ele quem abriu a Espiral. Ele queria o poder da corrupção para si. A Ordem lutou contra ele — e morreu por isso.', choices: [{ t: 'Você deveria ter me contado.', next: 4 }, { t: 'Você não é seu pai.', next: 5 }] },
    { s: 'Lyra', t: 'Eu sei. Tive medo de que você me olhasse como está olhando agora. Me perdoe... e me deixe ajudar a terminar isso.' },
    { s: 'Lyra', t: 'Obrigada. Eu... precisava ouvir isso. Vamos terminar o que a Ordem começou.' },
    { s: 'Lyra', t: 'O último Coração está no Santuário da Primeira Luz, em Altocéu. Depois disso, poderemos selar a Espiral para sempre.' },
  ],
  idris_meet: [
    { s: 'Capitã Idris', t: 'Os autômatos de Altocéu despertaram. Atacam qualquer um que se aproxime do Santuário da Primeira Luz.' },
    { s: 'Capitã Idris', t: 'Dizem que a Sentinela Aurelion os comanda. Ela protege o último Coração há mil anos.' },
    { s: 'Capitã Idris', t: 'Suba até os Terraços Cantantes, onde a cascata cai. De lá, a escadaria do santuário fica a oeste.' },
  ],
  idris_end: [
    { s: 'Capitã Idris', t: 'Aurelion caiu? Então os autômatos voltarão a dormir.' },
    { s: 'Capitã Idris', t: 'Um peregrino passou por aqui há pouco. Irmão Vesper. Disse que esperaria por você na Espiral. Estranho... ele sabia exatamente quando você voltaria.' },
  ],
  aurelion_words: [
    { s: 'Aurelion', t: 'Portador... ouça. Os Corações não são chaves para um selo. São as correntes da própria fera.' },
    { s: 'Aurelion', t: 'Quem reunir os cinco poderá libertá-la... ou tornar-se ela. Não os leve à Espiral.' },
  ],
  spire_betrayal: [
    { s: 'Irmão Vesper', t: 'Você conseguiu. Os cinco Corações, reunidos pela primeira vez em sete anos.' },
    { s: '{player}', t: 'Vesper? O que você faz aqui?' },
    { s: 'Irmão Vesper', t: 'Espero. Como esperei por sete longos anos, desde que a sua preciosa Ordem me impediu de terminar o que comecei.' },
    { s: 'Aldric', t: 'Meu nome é Aldric Vennick. E eu agradeço, cavaleiro. Você fez o que nenhum servo meu conseguiu.' },
    { s: 'Aldric', t: 'Os Corações agora respondem ao seu portador. E na Espiral... a corrupção responde a MIM. Venha. Termine sua jornada lá dentro.' },
  ],
  finale: [
    { s: 'Lyra', t: 'Acabou... Vael\'Zhar se desfez. Os Corações estão limpos, brilhando como deveriam.' },
    { s: 'Lyra', t: 'Meu pai... ele escolheu o próprio fim. Mas você escolheu salvar o mundo, mesmo depois de tudo.' },
    { s: '{player}', t: 'A Ordem caiu porque esqueceu por que existia. Talvez seja hora de reconstruí-la.' },
    { s: 'Lyra', t: 'Então que comece com você, Grão-Mestre. Os cinco reinos estão em dívida. E o Labirinto Abissal ainda respira sob a terra...' },
  ],
};

export interface QStage { text: string; kind: 'talk' | 'kill' | 'collect' | 'reach' | 'dungeon' | 'boss' | 'counter' | 'waypoints' | 'upgrade' | 'labfloor' | 'shards' | 'raid'; target?: string; count?: number; x?: number; z?: number; r?: number; npc?: string; dialogue?: string }
export interface QuestDef { id: string; type: 'main' | 'side' | 'daily'; name: string; giver?: string; desc: string; chapter?: number; stages: QStage[]; rewards: { xp: number; gold: number; items?: [string, number][]; gear?: string }; req?: { chapter?: number; quest?: string } }
export const QUESTS: QuestDef[] = [
  { id: 'mq_0', type: 'main', name: 'Prólogo: Cinzas da Ordem', desc: 'Você despertou às margens do lago da Espiral. Descubra onde está e quem ainda resta.', chapter: 0,
    stages: [
      { text: 'Fale com Mestre Corvin em Elderbrook', kind: 'talk', npc: 'corvin', dialogue: 'corvin_meet' },
      { text: 'Derrote 3 Espinhosos a oeste da vila', kind: 'kill', target: 'thornling', count: 3 },
      { text: 'Retorne a Mestre Corvin', kind: 'talk', npc: 'corvin', dialogue: 'corvin_raid' },
      { text: 'Defenda Elderbrook do ataque bandido', kind: 'raid', count: 6 },
      { text: 'Fale com Lyra', kind: 'talk', npc: 'lyra', dialogue: 'lyra_ch1' },
    ], rewards: { xp: 300, gold: 200, items: [['potion', 3]] } },
  { id: 'mq_1', type: 'main', name: 'Capítulo I: O Bosque que Sangra', desc: 'O primeiro Coração de Éter repousa no Templo de Verdância, guardado por Thalor, o Guardião do Bosque.', chapter: 1, req: { quest: 'mq_0' },
    stages: [
      { text: 'Fale com Irmão Vesper em Elderbrook', kind: 'talk', npc: 'vesper', dialogue: 'vesper_ch1' },
      { text: 'Encontre o Templo de Verdância (sudoeste)', kind: 'reach', x: -220, z: 240, r: 25 },
      { text: 'Conquiste o Templo de Verdância', kind: 'dungeon', target: 'temple' },
      { text: 'Leve o Coração da Vida até Lyra', kind: 'talk', npc: 'lyra', dialogue: 'lyra_heart1' },
    ], rewards: { xp: 900, gold: 600, items: [['potion_big', 2], ['lab_key', 1]] } },
  { id: 'mq_2', type: 'main', name: 'Capítulo II: Gelo e Sangue', desc: 'Em Frosthold, a Jarl Ingrid enfrenta o próprio irmão, corrompido pelo Coração de Gelo.', chapter: 2, req: { quest: 'mq_1' },
    stages: [
      { text: 'Viaje até Frosthold e fale com Jarl Ingrid', kind: 'talk', npc: 'ingrid', dialogue: 'ingrid_meet' },
      { text: 'Liberte 5 Cavaleiros da Geada', kind: 'kill', target: 'rime_knight', count: 5 },
      { text: 'Fale com Jarl Ingrid', kind: 'talk', npc: 'ingrid', dialogue: 'ingrid_go' },
      { text: 'Conquiste as Cavernas Cristalinas', kind: 'dungeon', target: 'crystal' },
      { text: 'Retorne a Jarl Ingrid', kind: 'talk', npc: 'ingrid', dialogue: 'ingrid_end' },
    ], rewards: { xp: 2000, gold: 1200, items: [['ore_silver', 4]] } },
  { id: 'mq_3', type: 'main', name: 'Capítulo III: A Prisão sob as Areias', desc: 'O Coração da Chama está preso nas profundezas de Khar, uma prisão construída pela própria Ordem.', chapter: 3, req: { quest: 'mq_2' },
    stages: [
      { text: 'Fale com a Rainha-Mercadora Sefa em Qadira', kind: 'talk', npc: 'sefa', dialogue: 'sefa_meet' },
      { text: 'Destrua a Sentinela de Bronze nas dunas', kind: 'kill', target: 'brass_sentinel', count: 1 },
      { text: 'Conquiste a Prisão de Khar', kind: 'dungeon', target: 'prison' },
      { text: 'Retorne a Sefa', kind: 'talk', npc: 'sefa', dialogue: 'sefa_end' },
    ], rewards: { xp: 4000, gold: 2400, items: [['aether_shard', 2]] } },
  { id: 'mq_4', type: 'main', name: 'Capítulo IV: A Rainha Oca', desc: 'Nos pântanos de Lumebruma, Morwen, a antiga tenente da Ordem, governa um castelo de mortos.', chapter: 4, req: { quest: 'mq_3' },
    stages: [
      { text: 'Fale com Mãe Brina em Gloomwater', kind: 'talk', npc: 'brina', dialogue: 'brina_meet' },
      { text: 'Derrote 6 Soldados Ocos', kind: 'kill', target: 'hollow_soldier', count: 6 },
      { text: 'Conquiste o Castelo de Duskhollow', kind: 'dungeon', target: 'castle' },
      { text: 'Fale com Mãe Brina', kind: 'talk', npc: 'brina', dialogue: 'brina_end' },
      { text: 'Confronte Lyra em Elderbrook', kind: 'talk', npc: 'lyra', dialogue: 'lyra_truth' },
    ], rewards: { xp: 7000, gold: 4000, items: [['aether_shard', 3]] } },
  { id: 'mq_5', type: 'main', name: 'Capítulo V: A Primeira Luz', desc: 'O último Coração repousa no Santuário da Primeira Luz, guardado pela Sentinela Aurelion.', chapter: 5, req: { quest: 'mq_4' },
    stages: [
      { text: 'Fale com a Capitã Idris no Posto de Altocéu', kind: 'talk', npc: 'idris', dialogue: 'idris_meet' },
      { text: 'Suba aos Terraços Cantantes', kind: 'reach', x: -620, z: 240, r: 40 },
      { text: 'Conquiste o Santuário da Primeira Luz', kind: 'dungeon', target: 'sanctuary' },
      { text: 'Retorne à Capitã Idris', kind: 'talk', npc: 'idris', dialogue: 'idris_end' },
    ], rewards: { xp: 11000, gold: 6000, items: [['potion_big', 5]] } },
  { id: 'mq_6', type: 'main', name: 'Capítulo VI: A Espiral Partida', desc: 'Com os cinco Corações reunidos, só resta a Espiral — onde tudo começou.', chapter: 6, req: { quest: 'mq_5' },
    stages: [
      { text: 'Vá até a ilha da Espiral Partida, no centro do lago', kind: 'reach', x: 0, z: 0, r: 40 },
      { text: 'Conquiste a Espiral Partida', kind: 'dungeon', target: 'spire' },
    ], rewards: { xp: 30000, gold: 20000, items: [['abyss_core', 2]] } },
  // ---------- side quests ----------
  { id: 'sq_herbs', type: 'side', name: 'Ervas para Mira', giver: 'mira', desc: 'Mira precisa de Ervas Verdejantes para suas poções.', stages: [{ text: 'Colete 5 Ervas Verdejantes', kind: 'collect', target: 'herb_green', count: 5 }, { text: 'Entregue a Mira', kind: 'talk', npc: 'mira' }], rewards: { xp: 150, gold: 120, items: [['potion', 3]] } },
  { id: 'sq_wolves', type: 'side', name: 'Lobos no Pasto', giver: 'villager_1', desc: 'Lobos atacam os rebanhos de Elderbrook.', stages: [{ text: 'Derrote 6 Lobos do Vale', kind: 'kill', target: 'vale_wolf', count: 6 }, { text: 'Avise a aldeã', kind: 'talk', npc: 'villager_1' }], rewards: { xp: 250, gold: 200, items: [['stew', 3]] } },
  { id: 'sq_brute', type: 'side', name: 'O Bruto da Colina', giver: 'bram', desc: 'Um bruto corrompido saqueia as caravanas de Bram.', req: { chapter: 1 }, stages: [{ text: 'Derrote um Bruto Corrompido', kind: 'kill', target: 'brute', count: 1 }, { text: 'Fale com Bram', kind: 'talk', npc: 'bram' }], rewards: { xp: 500, gold: 400, gear: 'rare_weapon' } },
  { id: 'sq_smith', type: 'side', name: 'Lâmina Renascida', giver: 'corvin', desc: 'Corvin quer ver você cuidando bem do seu aço.', req: { chapter: 1 }, stages: [{ text: 'Aprimore qualquer arma até +3', kind: 'upgrade', count: 3 }, { text: 'Mostre a Corvin', kind: 'talk', npc: 'corvin' }], rewards: { xp: 400, gold: 300, items: [['ore_iron', 6]] } },
  { id: 'sq_cartographer', type: 'side', name: 'O Cartógrafo', giver: 'lyra', desc: 'Lyra quer redesenhar o mapa dos santuários da Ordem.', req: { chapter: 1 }, stages: [{ text: 'Ative 8 santuários de teletransporte', kind: 'waypoints', count: 8 }, { text: 'Fale com Lyra', kind: 'talk', npc: 'lyra' }], rewards: { xp: 1200, gold: 800, items: [['ess_aether', 1]] } },
  { id: 'sq_furs', type: 'side', name: 'Peles para o Inverno', giver: 'sigrun', desc: 'Frosthold precisa de peles antes da nevasca.', req: { chapter: 2 }, stages: [{ text: 'Colete 8 Couros Curtidos', kind: 'collect', target: 'hide', count: 8 }, { text: 'Entregue a Sigrun', kind: 'talk', npc: 'sigrun' }], rewards: { xp: 900, gold: 700, items: [['elixir_stam', 2]] } },
  { id: 'sq_wraiths', type: 'side', name: 'Espectros na Nevasca', giver: 'villager_3', desc: 'Espectros de gelo assombram as trilhas de caça.', req: { chapter: 2 }, stages: [{ text: 'Derrote 4 Espectros de Gelo', kind: 'kill', target: 'ice_wraith', count: 4 }, { text: 'Fale com o caçador', kind: 'talk', npc: 'villager_3' }], rewards: { xp: 1200, gold: 800, items: [['ess_frost', 2]] } },
  { id: 'sq_raiders', type: 'side', name: 'Caravana Perdida', giver: 'hakim', desc: 'Saqueadores roubaram a caravana de Hakim.', req: { chapter: 3 }, stages: [{ text: 'Derrote 6 Saqueadores das Dunas', kind: 'kill', target: 'sand_raider', count: 6 }, { text: 'Fale com Hakim', kind: 'talk', npc: 'hakim' }], rewards: { xp: 2000, gold: 1500, items: [['ess_flame', 2]] } },
  { id: 'sq_scarabs', type: 'side', name: 'Escaravelhos de Bronze', giver: 'villager_4', desc: 'Escaravelhos mecânicos destroem os poços do oásis.', req: { chapter: 3 }, stages: [{ text: 'Derrote 4 Escaravelhos de Bronze', kind: 'kill', target: 'scarab', count: 4 }, { text: 'Fale com a viajante', kind: 'talk', npc: 'villager_4' }], rewards: { xp: 2200, gold: 1500, items: [['ore_silver', 4]] } },
  { id: 'sq_brina', type: 'side', name: 'O Remédio de Brina', giver: 'brina', desc: 'Mãe Brina precisa de Musgo Sombrio para curar os doentes.', req: { chapter: 4 }, stages: [{ text: 'Colete 5 Musgos Sombrios', kind: 'collect', target: 'herb_shadow', count: 5 }, { text: 'Entregue a Brina', kind: 'talk', npc: 'brina' }], rewards: { xp: 3000, gold: 2000, items: [['potion_big', 3]] } },
  { id: 'sq_hounds', type: 'side', name: 'Cães da Tumba', giver: 'villager_2', desc: 'Cães tumulares cercam o píer à noite.', req: { chapter: 4 }, stages: [{ text: 'Derrote 5 Cães Tumulares', kind: 'kill', target: 'grave_hound', count: 5 }, { text: 'Fale com o pescador', kind: 'talk', npc: 'villager_2' }], rewards: { xp: 3200, gold: 2000, items: [['ess_shadow', 2]] } },
  { id: 'sq_echoes', type: 'side', name: 'Ecos de Altocéu', giver: 'villager_5', desc: 'Fragmentos de Eco flutuam pelos cinco reinos. O escriba quer estudá-los.', req: { chapter: 1 }, stages: [{ text: 'Colete 15 Fragmentos de Eco', kind: 'shards', count: 15 }, { text: 'Fale com o escriba', kind: 'talk', npc: 'villager_5' }], rewards: { xp: 4000, gold: 3000, items: [['ess_aether', 2], ['aether_shard', 2]] } },
  { id: 'sq_automata', type: 'side', name: 'Autômatos Rebeldes', giver: 'aren', desc: 'Autômatos vigilantes atacam os forjadores de Altocéu.', req: { chapter: 5 }, stages: [{ text: 'Derrote 5 Autômatos Vigilantes', kind: 'kill', target: 'sentinel', count: 5 }, { text: 'Fale com Aren', kind: 'talk', npc: 'aren' }], rewards: { xp: 5000, gold: 3500, items: [['aether_shard', 3]] } },
  { id: 'sq_abyss', type: 'side', name: 'O Labirinto Abissal', giver: 'tess', desc: 'Tess sente uma ressonância vinda do Portal do Labirinto, ao norte da Espiral.', req: { chapter: 1 }, stages: [{ text: 'Alcance o andar 5 do Labirinto Abissal', kind: 'labfloor', count: 5 }, { text: 'Fale com Tess', kind: 'talk', npc: 'tess' }], rewards: { xp: 3000, gold: 2500, items: [['abyss_core', 1], ['ess_aether', 2]] } },
];
export interface DailyTemplate { id: string; name: string; kind: QStage['kind']; target?: string; count: number; xp: number; gold: number }
export const DAILY_TEMPLATES: DailyTemplate[] = [
  { id: 'd_kill', name: 'Caçada Diária: derrote inimigos', kind: 'counter', target: 'kills', count: 12, xp: 1, gold: 1 },
  { id: 'd_chests', name: 'Tesouros Esquecidos: abra baús', kind: 'counter', target: 'chests', count: 3, xp: 1.2, gold: 1.5 },
  { id: 'd_elites', name: 'Caçador de Elites', kind: 'counter', target: 'eliteKills', count: 2, xp: 1.6, gold: 1.6 },
  { id: 'd_parry', name: 'Mestre da Aparada: realize parries', kind: 'counter', target: 'parries', count: 6, xp: 1.2, gold: 1 },
  { id: 'd_dodge', name: 'Dança das Sombras: esquivas perfeitas', kind: 'counter', target: 'perfectDodges', count: 6, xp: 1.2, gold: 1 },
  { id: 'd_lab', name: 'Profundezas: avance andares no Labirinto', kind: 'counter', target: 'labFloors', count: 2, xp: 2, gold: 2 },
  { id: 'd_herbs', name: 'Coletor: colete ervas', kind: 'counter', target: 'herbs', count: 6, xp: 1, gold: 1 },
  { id: 'd_skills', name: 'Arte da Lâmina: use habilidades', kind: 'counter', target: 'skillsUsed', count: 12, xp: 1, gold: 1 },
  { id: 'd_breaks', name: 'Quebra-Guardas: quebre posturas', kind: 'counter', target: 'postureBreaks', count: 4, xp: 1.4, gold: 1.2 },
];
