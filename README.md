# SmartDex

Pokédex web multijogo. Você escolhe o jogo uma vez e toda a aplicação passa a mostrar os dados
daquela versão: golpes por nível, TMs e TRs, evoluções, fraquezas, locais de encontro e o seu
progresso de capturas.

Suporta os **41 jogos da linha principal**, de Red/Green (Japão, 1996) a Legends: Z-A (2025),
organizados por geração, cada um com sua(s) Pokédex (regional, DLC, áreas e Nacional da época) e seu
próprio progresso. A biblioteca também oferece coleções manuais para Pokémon HOME e Pokémon GO.

## Funcionalidades

- **Biblioteca de jogos** (`/` e `/jogos`): os jogos com Pokémon obtidos ficam em destaque, na ordem
  da atualização mais recente da coleção. A lista completa tem cards por geração com ilustração,
  progresso `obtidos / total` da Pokédex padrão, porcentagem, busca por nome e filtro por geração.
- **Pokédex por jogo**: todas as Pokédex do jogo (ex.: Kanto e Nacional em FireRed; Galar, Isle of
  Armor e Crown Tundra em Sword) e, quando existirem, os compatíveis fora delas.
- **Busca instantânea** por nome ou número (regional ou nacional) e **busca global** com atalho para
  qualquer Pokémon.
- **Filtros**: capturados, faltando, tipo (até 2 combinados), ordem numérica ou alfabética e
  **exclusivos de versão** ("Só em Sword" / "Só em Shield"). Os filtros ficam salvos por jogo.
- **Exclusivos de versão**: derivados dos encontros por versão da PokéAPI (ignorando trocas com NPC e
  o Friend Safari). Cards e páginas mostram "Exclusivo de X" ou "Só em Y". Indisponível quando a
  PokéAPI não tem encontros do jogo (Scarlet/Violet, BDSP, ORAS).
- **Pokédex e Living Dex**: registrar um Pokémon também o marca como disponível. Use **Tenho agora**
  para atualizar a posse, mantendo o registro da Pokédex.
- **Pokémon HOME e Pokémon GO**: listas por espécie com busca, filtros de obtidos e faltantes,
  progresso e backup no SmartDex. O HOME usa a Pokédex Nacional da PokéAPI e o GO usa os lançamentos
  registrados pelo PvPoke, complementados com lançamentos confirmados pela equipe do jogo. Na tela
  do HOME, **Limpar progresso** apaga as marcações locais dessa coleção após confirmação.
- **Comparar coleções** (`/comparar`): veja em uma lista os Pokémon registrados na origem que faltam
  na Pokédex selecionada do destino. Ajuste a Living Dex em cada linha e selecione os Pokémon
  disponíveis para registrar a transferência em lote. O registro da Pokédex de origem é preservado.
  Em comparações compatíveis, **Intermediar pelo Pokémon HOME** envia o lote ao HOME primeiro.
  Selecione o HOME como origem para registrar a segunda etapa e atualizar o jogo de destino.
- **Página do Pokémon**: arte oficial, tipos, altura, peso, habilidades, texto da Pokédex do jogo,
  formas regionais, atributos base, golpes (nível, TM, TR, Egg Moves, tutor), cadeia evolutiva com
  condições em português, fraquezas/resistências/imunidades e locais de encontro (incluindo Max
  Raids).
- **Backup**: exportação e importação em JSON validado, com opção de mesclar ou substituir.
- **Tema claro/escuro**, layout mobile-first com navegação inferior, foco visível, leitor de tela e
  `prefers-reduced-motion`.

## Como rodar

Requisitos: **Node.js 20.9+** (o projeto usa 22, veja `.nvmrc`) e **pnpm 10**.

```bash
nvm use        # opcional, usa a versão do .nvmrc
pnpm install
pnpm dev       # http://localhost:3000
```

### Scripts

| Comando              | O que faz                                                         |
| -------------------- | ----------------------------------------------------------------- |
| `pnpm dev`           | Servidor de desenvolvimento                                       |
| `pnpm build`         | Build de produção                                                 |
| `pnpm start`         | Servidor de produção (após o build)                               |
| `pnpm typecheck`     | Gera os tipos de rotas do Next e roda `tsc --noEmit`              |
| `pnpm lint`          | ESLint                                                            |
| `pnpm test`          | Testes (Vitest)                                                   |
| `pnpm check`         | typecheck + lint + testes                                         |
| `pnpm format`        | Prettier                                                          |
| `pnpm data:generate` | Regenera os catálogos em `src/data/generated`                   |

Use `pnpm data:generate --collections` para atualizar apenas as listas de HOME e GO.

## Stack

Next.js 16 (App Router, Cache Components, Partial Prefetching) · React 19 · TypeScript strict ·
Tailwind CSS 4 · shadcn/ui (Radix) · Lucide · Zustand · IndexedDB (`idb`) · Zod · Vitest + Testing
Library.

TanStack Query não foi necessário: os dados remotos são buscados em Server Components com
`"use cache"`, e o estado do cliente é local (IndexedDB + Zustand).

## Arquitetura

```
PokéAPI ──► adapters (puros, testados) ──► domínio (src/types/domain.ts) ──► data access ──► UI
```

```
src/
├── app/                      # Rotas: /, /jogos, /[game], /[game]/pokemon/[slug], /[game]/progresso, /[game]/ajustes
├── components/
│   ├── layout/               # Shell: sidebar, header e navegação inferior, seletor de jogo, busca global
│   ├── pokemon/              # Peças visuais compartilhadas (badge de tipo, arte)
│   ├── providers/            # Tema, toasts, hidratação dos stores
│   └── ui/                   # shadcn/ui
├── data/generated/           # Catálogos gerados por scripts/generate-data.ts (versionados)
├── features/
│   ├── games/config.ts       # Configuração central: 41 jogos, grupos de versão, Pokédex, mecânicas
│   ├── library/              # Biblioteca de jogos: dados, cobertura, filtros e cards
│   ├── pokedex/              # Catálogo, filtros/busca (puros) e a tela da Pokédex
│   ├── pokemon/              # Carregamento do detalhe, tipos e componentes da página
│   └── collection/           # Progresso, backup e telas de Progresso/Ajustes
├── lib/
│   ├── api/pokeapi/          # Cliente REST, schemas Zod, adapters e resolvers por geração
│   ├── storage/db.ts         # IndexedDB versionado
│   └── labels.ts             # Rótulos pt-BR
├── stores/                   # Zustand: coleção, preferências, sinais de UI
└── types/domain.ts           # Modelo de domínio
```

### Decisões principais

- **Configuração central de jogos** (`src/features/games/config.ts`): Pokédex regionais, DLCs, grupos
  de versão dos golpes, versões dos encontros, tipos de máquina (TM/TR) e geração. Componentes nunca
  testam o id do jogo diretamente.
- **Catálogo gerado offline**: listar uma Pokédex via REST exigiria centenas de requisições. O script
  `scripts/generate-data.ts` faz poucas consultas em lote (GraphQL da PokéAPI + REST de `pokedex`) e
  grava JSON compacto e versionado. A página da Pokédex é 100% estática.
- **Detalhes sob demanda**: a página do Pokémon busca `pokemon`, `pokemon-species`, `evolution-chain`,
  `encounters` e `ability` no servidor, adapta para o domínio e guarda o resultado com
  `"use cache"` + `cacheLife("weeks")`. Os iniciais são pré-renderizados; os demais geram um shell
  instantâneo e o conteúdo é cacheado após a primeira visita.
- **Nada de gerações misturadas**: golpes são filtrados pelos grupos de versão do jogo; poder,
  precisão, PP e tipo dos golpes, tipos e atributos dos Pokémon e a tabela de tipos são resolvidos
  para a geração do jogo a partir do histórico da PokéAPI.
- **Evoluções por jogo**: a PokéAPI registra cada método no grupo de versão em que ele surgiu ou
  mudou. O SmartDex escolhe, para cada forma de origem, o registro mais recente até o jogo
  selecionado e avisa quando ele vem de um jogo anterior.
- **Categorias de disponibilidade separadas**: `regional` (Pokédex base), `dlc` (só em Pokédex de
  DLC) e `outside-dex` (compatível com o jogo, mas fora de todas as Pokédex: transferência, eventos
  etc.).
- **Persistência**: IndexedDB com esquema versionado (`DB_VERSION`), backup JSON com
  `schemaVersion` e validação Zod. Nenhuma escrita acontece antes de carregar os dados salvos, para
  não sobrescrevê-los.
- **Lista leve**: a grade renderiza 48 cards por vez e carrega mais perto do fim da página, com
  `content-visibility: auto`. Com Cache Components, o Next preserva a página anterior via
  `<Activity>`, então rolagem e filtros voltam intactos.

## Dados e limitações conhecidas

A cobertura da PokéAPI varia por jogo e é **medida** pelo gerador (`library.json`). Cards e páginas
mostram "Dados parciais" e avisos por seção em vez de preencher lacunas. Principais lacunas hoje:
sem golpes em Legends: Z-A; sem locais em BDSP, Legends: Arceus, Scarlet/Violet e Z-A; números de
máquina incompletos em BDSP; evoluções herdadas de jogos anteriores em vários títulos. As capas são
ilustrações com artes oficiais da PokéAPI (não há fonte licenciada de box art).

- Fonte: [PokéAPI](https://pokeapi.co). Nomes de Pokémon, golpes, habilidades e itens ficam em inglês,
  como nos jogos Sword/Shield; a interface é em português.
- Locais de encontro vêm da PokéAPI e podem estar incompletos para alguns métodos. Quando não há
  dados, a página diz isso em vez de preencher.
- O progresso é por **espécie e por coleção**. No controle manual do HOME, uma espécie conta uma
  vez no progresso, mesmo quando você marca várias formas regionais.
- O progresso fica no navegador; use **Ajustes → Backup** para levar a outro aparelho.

## Atualizar os dados

```bash
pnpm data:generate
pnpm test        # inclui verificações de integridade do catálogo
```

## Adicionar um jogo

1. Adicione o grupo de versões em `VERSION_GROUPS` e o jogo na lista de `src/features/games/config.ts`.
2. Rode `pnpm data:generate` (gera catálogos, `library.json` com a cobertura e o registro
   `catalogs.ts`).
3. Rode `pnpm check` e `pnpm build`.

## Deploy

Compatível com a Vercel sem configuração extra (`pnpm build`). Não há variáveis de ambiente.

---

Projeto de fãs, sem afiliação com Nintendo, Game Freak, Creatures ou The Pokémon Company.
