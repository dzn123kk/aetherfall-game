# AETHERFALL

RPG de ação 3D de mundo aberto que roda direto no navegador (PC e celular com a tela deitada).
Feito com TypeScript, Three.js e Vite. Todos os modelos, efeitos, sons e músicas são gerados por código.

## Jogar

Depois de publicado pelo GitHub Pages, o jogo fica em `https://<seu-usuario>.github.io/<nome-do-repositorio>/`.
Mande esse link para seus amigos.

## O que tem no jogo

- Mundo aberto com 5 regiões, vilas, ruínas, ciclo de dia e noite, clima, escalada, nado e montaria.
- Combate com espada: combos, ataques carregados e aéreos, bloqueio, parry, esquiva perfeita, quebra de postura, **execuções** e **medidor de estilo (D → SSS)** que aumenta dano, XP e ouro.
- Masmorras com armadilhas, enigmas, salas secretas e 7 chefes com várias fases. Labirinto procedural diário.
- **Arena dos Ecos**: ondas infinitas, chefes a cada 10 ondas e Fichas da Arena.
- **Guarda-roupa**: 14 trajes, penteados, cores de cabelo, rastros de lâmina e auras.
- **Online**: crie uma sala, passe o código e jogue com até 5 amigos (avatares, golpes, chat e emotes).
- Missões principais, secundárias e diárias, conquistas, forja, alquimia, encantamentos, lojas, Novo Jogo+ e recompensa diária.

## Controles (PC)

| Ação | Tecla |
| --- | --- |
| Mover / correr | WASD / Shift segurado |
| Ataque leve / pesado | Clique esquerdo / direito |
| Esquiva | Shift |
| Bloquear / parry | Q |
| Habilidades | E, R, T |
| Travar alvo | Botão do meio ou Tab |
| Menu | Esc ou P |
| Chat online | Enter |

As teclas podem ser trocadas em Ajustes. No celular aparecem joystick e botões na tela.

## Online

O modo online usa WebRTC (PeerJS). Por padrão a conexão inicial usa o servidor público gratuito do PeerJS;
depois disso os jogadores se conectam direto entre si. Cada aparelho simula o próprio mundo: vocês veem uns aos outros,
os golpes de cada um acertam os inimigos próximos na tela dos outros, e há chat e emotes.

Para usar um servidor PeerJS próprio, abra o jogo com `?peer=host:porta`.

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm run build    # gera dist/
```

Testes (Playwright, com o Chromium do sistema):

```bash
npx vite build
node tests/smoke.mjs
node tests/flow.mjs
node tests/features.mjs
# online: precisa de um servidor PeerJS em 127.0.0.1:9000 (pacote "peer")
node tests/online.mjs
```

## Publicação

O workflow `.github/workflows/deploy.yml` compila o jogo e envia o resultado para a branch `gh-pages` a cada push na `main`.
Em **Settings → Pages**, a fonte deve ser **Deploy from a branch → gh-pages / (root)**.
