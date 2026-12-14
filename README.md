# STADIUM DEX

Álbum de figurinhas dos estádios do mundo, em pixel art retrô. Marque os estádios que você já visitou, registre os jogos a que assistiu e desbloqueie conquistas. PWA mobile-first, funciona offline e não precisa de login.

## Rodando

```bash
npm install
npm run dev        # desenvolvimento
npm run build      # build de produção em dist/
npm run preview    # serve o build (testar PWA/offline)
```

Para rodar dentro de uma página do Claude (iframe em sandbox): `npm run build:artifact` gera `dist-artifact/` sem service worker, com rotas em memória, backup por copiar/colar e fontes do Google Fonts.

O build é estático e usa `HashRouter` e `base: './'`, então pode ser publicado em qualquer hospedagem estática (GitHub Pages, Netlify, Vercel, S3…). O PWA (instalação e offline) exige HTTPS.

## Telas

| Aba | O que faz |
| --- | --- |
| **Álbum** | Navegação em três níveis: **continente → país → estádios**. A capa mostra os 6 continentes com o progresso de cada um e as últimas figurinhas coladas; a busca global (nome, apelido, cidade, time, país) continua no topo. |
| **Continente** | Lista de países com bandeira, coladas/total e barra de progresso. Busca, ordem A-Z / mais estádios / meu progresso e filtro "só onde já fui". |
| **País** | Figurinhas numeradas (#0001…) agrupadas por cidade, com filtros tenho/faltam e ordem por cidade, maiores, A-Z ou mais antigos. Figurinha não colada aparece como silhueta "?". A rolagem é guardada ao abrir um estádio e voltar. |
| **Estádio** | Figurinha grande, botão **COLAR FIGURINHA**, data da primeira visita, anotações, ficha técnica (capacidade atual com a fonte, inauguração, última reforma ou obra em andamento, mandantes), opção **corrigir dados** (nome, cidade, capacidade, inauguração; vale só no seu álbum), links para OpenStreetMap/Wikidata e jogos registrados ali. |
| **Novo jogo** | Estádio, data, mandante × visitante, placar, para quem torceu, competição, nota (1–5★) e anotações. Registrar um jogo cola a figurinha automaticamente. |
| **Jogos** | Diário em formato de ingresso, agrupado por ano, com totais (jogos, gols, estádios, V-E-D do seu time). |
| **Mapa** | Mapa-múndi em pixel art (canvas em baixa resolução ampliado sem suavização). Estádios visitados em dourado. Dá para arrastar, dar zoom com pinça/roda, escolher regiões e tocar num ponto. |
| **Troféus** | Progresso por continente, recordes (maior, mais antigo, lugares somados), 59 conquistas em 6 categorias (Coleção, Viagem, Estádios, Jogos, Torcida, Diário) com filtro e barra de progresso, e países visitados. Ao desbloquear uma conquista aparece um aviso em qualquer tela. |
| **Menu** | Instalar o app, exportar/importar backup JSON (somar ou substituir), adicionar estádio manualmente e apagar dados. |

Raridade pela capacidade: ★★★★ 80 mil+ · ★★★ 50 mil+ · ★★ 25 mil+ · ★ comum.

## Dataset

`public/data/stadiums.json` é gerado a partir do Wikidata (CC0) e da Wikipedia em inglês (CC BY-SA) por `scripts/fetch-stadiums.mjs`:

```bash
npm run data                                              # capacidade >= 5.000
NODE_USE_ENV_PROXY=1 node scripts/fetch-stadiums.mjs 15000  # outro corte
```

- **ID estável:** o QID do Wikidata (ex.: `Q155174` = Maracanã). Regerar o dataset não perde o progresso de ninguém. Estádios manuais usam `custom-…`.
- **Tipos incluídos:** estádio e as subclasses futebol, beisebol, rúgbi union/league, futebol americano, coberto, all-seater, modular, atletismo e "ball game venue", além de multiuso, olímpico e nacional (que no Wikidata não descendem de "stadium"; é o caso do San Siro). Ficam de fora estádios demolidos (P576, estado de uso "demolido"), fechados (P3999 ou campos `closed`/`demolished` da ficha da Wikipedia sem `reopened`), extintos, propostos, inacabados ou em construção, touradas, velódromos e ginásios cobertos.
- **Resultado atual:** 4.886 estádios (1,3 MB): Europa 1.842, Ásia 1.055, América do Norte 824, América do Sul 609, África 465, Oceania 91. 3.554 com capacidade da ficha da Wikipedia; 57 em obras ou em construção.
- **Campos:** `id, name, aka[], city, country, countryCode, continent, capacity, capSrc, teams[], lat, lng, opened, renovation?, works?`.
- **Capacidade atual:** o Wikidata guarda o histórico (o Morumbi tem 120 mil de 1970), então o script lê o campo `capacity` da ficha (infobox) do artigo na Wikipedia em inglês, que reflete reduções e reformas, preferindo o valor marcado como atual. Sem ficha, usa a declaração vigente do Wikidata (rank preferido, sem data de fim, a mais recente). `capSrc` diz a origem (`wp`/`wd`).
- **Reformas:** campos `renovated`/`expanded`/`reopened` da ficha viram `renovation` (último período, ex.: `2019–2024`) e `works: true` quando a obra está em andamento ou a inauguração ainda está prevista (selo OBRAS na figurinha). Um campo `closed`/`demolished` só descarta o estádio se nenhum campo posterior (opened, rebuilt, renovated, expanded, reopened) tiver ano igual ou maior; assim o Parc des Princes ("demolished 1967", reconstruído em 1972) continua.
- **Nome:** o rótulo em pt-BR/pt (ou outra língua de reserva). `aka` guarda o nome em inglês e apelidos, para a busca achar "Maracanã" mesmo com o nome oficial "Estádio Jornalista Mário Filho".
- **Cidade:** sobe a hierarquia administrativa (P131) até a cidade, município ou vila mais próxima, para mostrar "São Paulo" em vez do bairro.
- **Continente:** vem do país (P30). Países transcontinentais (Rússia, Turquia, Egito…) são decididos pela coordenada.
- **Acréscimos manuais:** `scripts/extra-stadiums.json` lista estádios que o Wikidata ainda não descreve por completo (ex.: a Raiffeisen Arena do LASK, em Linz, sem capacidade cadastrada). O gerador sempre os inclui, se a consulta não os trouxer. `scripts/overrides.json` corrige nomes desatualizados (o San Paolo virou Diego Armando Maradona) e acrescenta apelidos para a busca (Montjuïc).
- As consultas são divididas em lotes porque o endpoint SPARQL tem limite de 60 s.

## Logo

O emblema é uma figurinha 32×32 em pixel art (estádio à noite com refletores, "DEX" na legenda e o canto descolando), desenhada em código em `scripts/logo-sprite.mjs`. `node scripts/make-icons.mjs` (usa Playwright) gera a partir dele:

- `public/icons/logo.svg`: emblema usado no cabeçalho do app;
- `public/icons/*.png`: ícones do PWA (192, 512, maskable), apple-touch e favicon;
- `public/logo.png` e `public/logo-transparent.png`: logotipo horizontal 1600×560 (emblema + STADIUM DEX);
- `public/logo-square.png`: emblema 1024×1024.

## Dados do usuário

Tudo fica em `localStorage` (`stadium-dex:save:v1`):

```ts
{ version: 1, visits: { [stadiumId]: { stuckAt, date?, note? } }, games: Game[], customStadiums: Stadium[], edits: { [stadiumId]: { name?, city?, capacity?, opened? } } }
```

O backup exportado é esse mesmo JSON. Na importação dá para **somar** (mescla sem apagar nada) ou **substituir**.

## Conta (versão publicada no Claude)

Na página publicada no Claude (`npm run build:artifact`), o álbum é salvo na conta do Claude de quem abre a página (`src/lib/cloud.ts`, capacidades `db` + `user`). Cada pessoa tem uma área privada `data/users/<id>/` que ninguém mais lê, nem o dono da página. Os dados ficam divididos em documentos pequenos (`visits-0…7`, `games-<ano>`, `custom`, `edits`), e só os documentos alterados são regravados. Na primeira conexão, o que estava salvo só no navegador entra na conta. Quem recebe a página compartilhada precisa de acesso de Colaborador para salvar.

O app instalável (`npm run build`) não tem conta: salva no `localStorage`, com backup em JSON.

## App no celular (GitHub Pages)

Cada push na `main` roda `.github/workflows/deploy.yml`, que gera o app e publica `dist/` na branch `gh-pages`.
Com o Pages servindo essa branch (Settings → Pages → Deploy from a branch → `gh-pages`), o app fica em
`https://laskf2m.github.io/stadium-dex/`. No celular: abrir o endereço → **Adicionar à tela de início** (iPhone: Compartilhar;
Android: menu ⋮ → Instalar app). Depois da primeira abertura funciona sem internet (o service worker guarda o app e os 4.886 estádios).
Os dados ficam só no aparelho; para trazer o que está na conta do Claude, use **Menu → Backup** (copiar lá, colar aqui).

## Busca aproximada

`src/lib/fuzzy.ts`: a pessoa escreve o que lembra e aparecem os mais parecidos, sem internet.
Tolera erro de digitação (distância de edição), escrita pelo som (`mounjuwik` → Montjuïc), palavra pela metade,
palavras grudadas (`hardrock`), siglas e apelidos de times (`sp`, `psg`, `barca`, `timão`) e placar em qualquer formato (`3x1`, `3 a 1`).
- **Meus Jogos**: busca em times, placar (nos dois sentidos), competição, estádio, cidade, ano/mês, resultado e anotação.
- **Álbum** e **escolher estádio** (registro de jogo): primeiro o que bate exato; se vier pouco, "mais parecidos"
  (`src/lib/search.ts`, índice por vocabulário: ~20 ms por busca nos 4.886 estádios).

## Ler lista de jogos

**Meus Jogos → LER LISTA**: a pessoa cola os jogos do jeito que lembra
(`2025: São Paulo x Corinthians 3x1 ✅ (Morumbi) / Flamengo x Inter 1x1 (Maracanã)`) e o app
procura cada um numa base de **118 mil partidas reais** (`public/data/matches/<ano>.json`, um arquivo por ano,
guardado pro uso offline), achando data, competição, fase, pênaltis e estádio. Sem IA externa: `src/lib/reader.ts`
entende o texto (ano no começo da linha, “ / ” entre jogos, placar, estádio entre parênteses, “(p. PSG)”, ✅/❌) e
compara times com a busca aproximada (apelidos, siglas, seleções em português ou inglês). O que não está na base
vira um formulário pra completar; nada é salvo sem data (ou "só sei o ano").

Base gerada por `node scripts/fetch-matches.mjs` (precisa do git):
- [openfootball/football.json](https://github.com/openfootball/football.json): ligas desde 2010 (Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Brasileirão, Libertadores, MLS…), domínio público
- [openfootball/champions-league](https://github.com/openfootball/champions-league): Champions, Europa e Conference League, domínio público
- [openfootball/worldcup.json](https://github.com/openfootball/worldcup.json): Mundial de Clubes, domínio público
- [martj42/international_results](https://github.com/martj42/international_results): seleções desde 2000 (Copa, Copa América, Euro, eliminatórias, amistosos), CC0

Não cobre estaduais (Paulistão etc.), copas nacionais da maioria dos países nem amistosos de clubes.

## Conta no app instalado (Firebase)

Com `src/lib/firebase-config.ts` preenchido, o Menu mostra **CONTA**: Entrar com Google ou com e-mail e senha.
O mesmo motor de sincronização da versão do Claude (`runSync` em `src/lib/cloud.ts`) guarda tudo em
`users/<uid>/data/` no Firestore, com cópia local (funciona sem internet e sobe quando volta).
Regras de acesso em `firestore.rules` (cada pessoa só lê e escreve os próprios documentos).
Teste local com o emulador: `VITE_FIREBASE_EMULATOR=1 VITE_FIREBASE_CONFIG='{"apiKey":"x","projectId":"demo-x","appId":"1"}' npm run build`.

## Stack

React 19 + Vite + TypeScript, Tailwind 3 (paleta Sweetie 16), Press Start 2P + VT323 auto-hospedadas via `@fontsource`, `vite-plugin-pwa` (Workbox, dataset em cache para uso offline), `world-atlas` + `topojson-client` para o mapa.
