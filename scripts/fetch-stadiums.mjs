#!/usr/bin/env node
// Gera public/data/stadiums.json a partir do Wikidata (SPARQL).
// Uso: npm run data            (capacidade >= 5000)
//      NODE_USE_ENV_PROXY=1 node scripts/fetch-stadiums.mjs 15000
//
// ID estável: o próprio QID do Wikidata (ex.: "Q155174" = Maracanã). Ele nunca muda,
// então dá pra regenerar o dataset sem perder o progresso salvo dos usuários.
// Estádios adicionados manualmente no app usam o prefixo "custom-".

import { writeFile, mkdir } from 'node:fs/promises';
import fs from 'node:fs';

const MIN_CAPACITY = Number(process.argv[2] ?? 5000);
const ENDPOINT = 'https://query.wikidata.org/sparql';
const UA = 'StadiumDexBuilder/1.0 (dataset generator for a hobby app)';
const LANGS = 'pt-br,pt,en,es,fr,de,it,mul';

// Tipos de estádio conferidos no Wikidata (stadium e subclasses + multiuso/olímpico/nacional,
// que não descendem de Q483110).
// Fora: touradas, velódromos, ginásios cobertos e estádios em obras.
const TYPES = [
  'wd:Q483110', // stadium
  'wd:Q1154710', // association football venue
  'wd:Q595452', // baseball venue
  'wd:Q15303456', // rugby union venue
  'wd:Q45290083', // rugby league venue
  'wd:Q37985280', // American football venue
  'wd:Q625797', // domed stadium
  'wd:Q4728370', // all-seater stadium
  'wd:Q6889733', // modular stadium
  'wd:Q37025296', // athletics stadium
  'wd:Q11573504', // ball game venue
  'wd:Q1049757', // multi-purpose stadium (ex.: San Siro)
  'wd:Q589481', // Olympic stadium
  'wd:Q6634155', // national stadium
].join(' ');

// unfinished building, stadium under construction, defunct sports venue, proposed sports venue
const EXCLUDED_TYPES = 'wd:Q1570262 wd:Q138841901 wd:Q74539696 wd:Q20981001';
// Classes que contam como "cidade" ao subir a hierarquia P131.
const CITY_CLASSES = 'wd:Q515 wd:Q15284 wd:Q3957'; // city, municipality, town

async function sparql(query, attempt = 1) {
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ query }),
    });
  } catch (e) {
    if (attempt < 5) return retry(query, attempt, e.message);
    throw e;
  }
  const text = await res.text();
  if (!res.ok || !text.trimEnd().endsWith('}')) {
    if (attempt < 5) return retry(query, attempt, `HTTP ${res.status}`);
    throw new Error(`SPARQL HTTP ${res.status}: ${text.slice(0, 400)}`);
  }
  return JSON.parse(text).results.bindings;
}
async function retry(query, attempt, why) {
  const wait = 5000 * attempt;
  console.warn(`  ${why}, tentando de novo em ${wait / 1000}s…`);
  await new Promise((r) => setTimeout(r, wait));
  return sparql(query, attempt + 1);
}

const v = (b, k) => b[k]?.value;
const qid = (uri) => uri?.split('/').pop();
const isQidLabel = (s) => !s || /^Q\d+$/.test(s);
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
const values = (ids) => ids.map((id) => 'wd:' + id).join(' ');

function parseCoord(wkt) {
  const m = wkt?.match(/Point\(([-\d.eE]+) ([-\d.eE]+)\)/);
  if (!m) return null;
  return { lat: +(+m[2]).toFixed(5), lng: +(+m[1]).toFixed(5) };
}
const year = (d) => (d ? Number(d.slice(0, d.indexOf('-', 1))) : undefined);

// ─── 1) Dados brutos (sem rótulos: com rótulos a consulta passa do timeout de 60s) ───
console.log(`Consultando Wikidata (capacidade >= ${MIN_CAPACITY})…`);
const rows = await sparql(`
SELECT ?item ?cap ?coord ?country ?city ?opened ?inception WHERE {
  VALUES ?type { ${TYPES} }
  ?item wdt:P31 ?type ;
        wdt:P1083 ?cap .
  FILTER(?cap >= ${MIN_CAPACITY})
  FILTER NOT EXISTS { ?item wdt:P576 ?demolished }
  FILTER NOT EXISTS { ?item wdt:P3999 ?closedAt }
  FILTER NOT EXISTS { ?item wdt:P5817 wd:Q56556915 }
  FILTER NOT EXISTS { VALUES ?bad { ${EXCLUDED_TYPES} } ?item wdt:P31 ?bad }
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P131 ?city }
  OPTIONAL { ?item wdt:P1619 ?opened }
  OPTIONAL { ?item wdt:P571 ?inception }
}`);
const occRows = await sparql(`
SELECT ?item ?occ WHERE {
  VALUES ?type { ${TYPES} }
  ?item wdt:P31 ?type ; wdt:P1083 ?cap ; wdt:P466 ?occ .
  FILTER(?cap >= ${MIN_CAPACITY})
}`);
console.log(`  ${rows.length} linhas, ${occRows.length} vínculos com times`);

const map = new Map();
for (const b of rows) {
  const id = qid(v(b, 'item'));
  let s = map.get(id);
  if (!s) {
    s = { id, caps: new Set(), coords: [], countries: new Set(), years: new Set(), teams: new Set() };
    map.set(id, s);
  }
  s.caps.add(Math.round(Number(v(b, 'cap'))));
  const c = parseCoord(v(b, 'coord'));
  if (c && !s.coords.some((x) => x.lat === c.lat && x.lng === c.lng)) s.coords.push(c);
  if (v(b, 'country')) s.countries.add(qid(v(b, 'country')));
  const y = year(v(b, 'opened')) ?? year(v(b, 'inception'));
  if (y && y > 1700 && y < 2100) s.years.add(y);
}
for (const b of occRows) map.get(qid(v(b, 'item')))?.teams.add(qid(v(b, 'occ')));
const all = [...map.values()].filter((s) => s.coords.length && s.countries.size);
console.log(`  ${all.length} estádios únicos com país e coordenadas`);

// ─── 2) Nomes dos estádios + apelidos (pra busca achar "Maracanã", "San Siro"…) ───
console.log('Buscando nomes e apelidos…');
const names = new Map();
for (const part of chunk(all.map((s) => s.id), 300)) {
  const res = await sparql(`
SELECT ?x ?xLabel ?en ?alias WHERE {
  VALUES ?x { ${values(part)} }
  OPTIONAL { ?x rdfs:label ?en FILTER(lang(?en) = "en") }
  OPTIONAL { ?x skos:altLabel ?alias FILTER(lang(?alias) IN ("pt", "en", "es")) }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${LANGS}". }
}`);
  for (const b of res) {
    const id = qid(v(b, 'x'));
    const e = names.get(id) ?? { name: v(b, 'xLabel'), aka: new Set() };
    if (v(b, 'en')) e.aka.add(v(b, 'en'));
    if (v(b, 'alias')) e.aka.add(v(b, 'alias'));
    names.set(id, e);
  }
  process.stdout.write('.');
}
console.log();

// ─── 2b) Capacidade vigente no Wikidata ───
// Um estádio costuma ter várias capacidades (históricas e atual). Ignora as que têm data de
// fim no passado, prefere a classificação "preferida" e, depois, a mais recente; sem datas,
// fica com a menor (reduções por cadeiras/segurança são o caso comum).
console.log('Capacidades no Wikidata…');
const capStmts = new Map();
for (const part of chunk(all.map((s) => s.id), 300)) {
  const res = await sparql(`
SELECT ?x ?cap ?rank ?pit ?start ?end WHERE {
  VALUES ?x { ${values(part)} }
  ?x p:P1083 ?st . ?st ps:P1083 ?cap ; wikibase:rank ?rank .
  FILTER(?rank != wikibase:DeprecatedRank)
  OPTIONAL { ?st pq:P585 ?pit } OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
}`);
  for (const b of res) {
    const id = qid(v(b, 'x'));
    if (!capStmts.has(id)) capStmts.set(id, []);
    capStmts.get(id).push({
      cap: Math.round(Number(v(b, 'cap'))),
      preferred: v(b, 'rank').endsWith('PreferredRank'),
      date: v(b, 'pit') ?? v(b, 'start'),
      end: v(b, 'end'),
    });
  }
}
const THIS_YEAR = new Date().getFullYear();
function currentCapacity(stmts) {
  if (!stmts?.length) return null;
  let c = stmts.filter((s) => !s.end || year(s.end) >= THIS_YEAR);
  if (!c.length) c = stmts;
  if (c.some((s) => s.preferred)) c = c.filter((s) => s.preferred);
  const dated = c.filter((s) => s.date).sort((a, b) => b.date.localeCompare(a.date));
  if (dated.length) return dated[0].cap;
  return Math.min(...c.map((s) => s.cap));
}

// ─── 2c) Ficha técnica da Wikipedia (inglês): capacidade atual, reformas, inauguração ───
console.log('Fichas da Wikipedia…');
const enTitle = new Map(); // QID -> título
for (const part of chunk(all.map((s) => s.id), 300)) {
  const res = await sparql(`
SELECT ?x ?t WHERE { VALUES ?x { ${values(part)} }
  ?a schema:about ?x ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t }`);
  for (const b of res) enTitle.set(qid(v(b, 'x')), v(b, 't'));
}

/** Valor de um campo da infobox, respeitando {{ }} e [[ ]] aninhados. */
function infoboxField(text, name) {
  const m = new RegExp(`\\n\\s*\\|\\s*${name}\\s*=`, 'i').exec(text);
  if (!m) return null;
  let i = m.index + m[0].length;
  let depth = 0;
  let out = '';
  for (; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; out += two; i++; continue; }
    if (two === '}}' || two === ']]') {
      if (depth === 0) break; // fim da infobox
      depth--; out += two; i++; continue;
    }
    if (depth === 0 && text[i] === '\n' && /^\n\s*\|/.test(text.slice(i, i + 40))) break;
    out += text[i];
  }
  return out.trim();
}
function removeTemplate(text, name) {
  let i;
  while ((i = text.search(new RegExp(`\\{\\{\\s*${name}`, 'i'))) !== -1) {
    let depth = 0, j = i;
    for (; j < text.length; j++) {
      if (text.startsWith('{{', j)) { depth++; j++; }
      else if (text.startsWith('}}', j)) { depth--; j++; if (depth === 0) break; }
    }
    text = text.slice(0, i) + text.slice(j + 1);
  }
  return text;
}
function clean(raw) {
  let t = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  for (const n of ['Collapsible list', 'cn', 'citation needed', 'efn', 'sfn', 'refn']) t = removeTemplate(t, n);
  return t;
}
const NUM = /\d{1,3}(?:[,.  ]\d{3})+|\d{4,6}/g;
const toInt = (s) => Number(s.replace(/[^\d]/g, ''));
function parseCapacity(raw) {
  if (!raw) return null;
  const t = clean(raw);
  // "62,652 (current)" vence; senão, o primeiro número plausível
  const cur = t.match(new RegExp(`(${NUM.source})[^\\n|*]{0,15}\\((?:current|currently|present)`, 'i'));
  const nums = cur ? [cur[1]] : (t.match(NUM) ?? []);
  for (const n of nums) {
    const k = toInt(n);
    if (k >= 1000 && k <= 250000 && !(k >= 1800 && k <= 2100 && n.length === 4)) return k;
  }
  return null;
}
function parseRenovation(text) {
  const raw = ['renovated', 'expanded', 'reopened'].map((f) => infoboxField(text, f)).filter(Boolean).map(clean).join(', ');
  if (!raw) return {};
  const plain = raw.replace(/<br\s*\/?>/gi, ', ').replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[^}]*\}\}/g, '');
  const works = /present|ongoing|underway|current/i.test(plain);
  // último período, ex.: "2024–2026" ou "2023–present"
  const periods = plain.match(/\d{4}(?:\s*[–-]\s*(?:\d{2,4}|present))?/gi) ?? [];
  const last = periods
    .map((p) => p.replace(/\s+/g, '').replace('-', '–').replace(/present/i, 'hoje'))
    .sort((a, b) => Number(a.slice(0, 4)) - Number(b.slice(0, 4)))
    .pop();
  return { renovation: last, works };
}

/**
 * Fechado ou demolido segundo a ficha. Só vale se nenhum campo posterior (inauguração, reconstrução,
 * reforma, ampliação, reabertura) tiver ano igual ou maior: "demolished 1967" no Parc des Princes é
 * a estrutura antiga, reconstruída em 1972. Fechado para reforma recente conta como obra.
 */
function parseClosed(text) {
  const years = (fields) =>
    fields.flatMap((f) => {
      const raw = infoboxField(text, f);
      return raw ? [...clean(raw).matchAll(/\b(1[89]\d\d|20\d\d)\b/g)].map((m) => Number(m[1])) : [];
    });
  const now = new Date().getFullYear();
  const closedAt = Math.max(0, ...years(['closed', 'demolished']).filter((y) => y <= now));
  if (!closedAt) return { closed: false };
  const later = Math.max(0, ...years(['opened', 'rebuilt', 'renovated', 'expanded', 'reopened']));
  if (later >= closedAt) return { closed: false, closedForWorks: closedAt >= now - 6 && later >= now - 6 };
  return { closed: true };
}

const wiki = new Map(); // QID -> { capacity, renovation, works, opened }
{
  const titleToIds = new Map();
  for (const [id, t] of enTitle) {
    if (!titleToIds.has(t)) titleToIds.set(t, []);
    titleToIds.get(t).push(id);
  }
  const titles = [...titleToIds.keys()];
  let done = 0;
  for (const part of chunk(titles, 50)) {
    const u = new URL('https://en.wikipedia.org/w/api.php');
    const params = { action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0', titles: part.join('|'), format: 'json', formatversion: '2', redirects: '1', maxlag: '5' };
    Object.entries(params).forEach(([k, val]) => u.searchParams.set(k, val));
    let j;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const r = await fetch(u, { headers: { 'User-Agent': UA } });
        if (r.ok) { j = await r.json(); if (!j.error) break; }
      } catch { /* tenta de novo */ }
      await new Promise((res) => setTimeout(res, 3000 * attempt));
    }
    if (!j?.query) continue;
    // título pedido -> título final (normalização e redirecionamentos)
    const alias = new Map();
    for (const n of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) alias.set(n.to, [...(alias.get(n.to) ?? []), n.from]);
    const requested = (t) => { const out = [t]; for (const f of alias.get(t) ?? []) out.push(...requested(f)); return out; };
    for (const pg of j.query.pages ?? []) {
      const text = pg.revisions?.[0]?.slots?.main?.content;
      if (!text) continue;
      const capacity = parseCapacity(infoboxField(text, 'capacity'));
      const openedRaw = infoboxField(text, 'opened');
      const opened = openedRaw ? Number(clean(openedRaw).match(/\b(1[89]\d\d|20\d\d)\b/)?.[1]) || null : null;
      const { closed, closedForWorks } = parseClosed(text);
      const reno = parseRenovation(text);
      const info = { capacity, opened, closed, ...reno, works: reno.works || closedForWorks };
      for (const t of requested(pg.title)) for (const id of titleToIds.get(t) ?? []) wiki.set(id, info);
    }
    done += part.length;
    if (done % 1000 < 50) process.stdout.write(`${done} `);
  }
  console.log(`\n  ${wiki.size} fichas lidas, ${[...wiki.values()].filter((w) => w.capacity).length} com capacidade`);
}

// ─── 3) Cidade: sobe a hierarquia P131 até achar uma cidade/município ───
// As ~1000 subclasses de cidade/município/vila são buscadas uma vez e checadas localmente
// (calcular P279* no servidor para cada nó estoura o tempo).
console.log('Resolvendo cidades…');
const cityClasses = new Set(
  (await sparql(`SELECT DISTINCT ?c WHERE { VALUES ?root { ${CITY_CLASSES} } ?c wdt:P279* ?root }`)).map((b) =>
    qid(v(b, 'c')),
  ),
);
const cityQid = new Map();
for (const part of chunk(all.map((s) => s.id), 200)) {
  const res = await sparql(`
SELECT ?s ?a ?p ?t WHERE {
  VALUES ?s { ${values(part)} }
  ?s wdt:P131* ?a .
  OPTIONAL { ?a wdt:P131 ?p }
  OPTIONAL { ?a wdt:P31 ?t }
}`);
  const graph = new Map(); // estádio -> Map(entidade -> { isCity, parents })
  for (const b of res) {
    const s = qid(v(b, 's'));
    const a = qid(v(b, 'a'));
    if (!graph.has(s)) graph.set(s, new Map());
    const nodes = graph.get(s);
    const n = nodes.get(a) ?? { isCity: false, parents: new Set() };
    if (v(b, 'p')) n.parents.add(qid(v(b, 'p')));
    if (cityClasses.has(qid(v(b, 't')))) n.isCity = true;
    nodes.set(a, n);
  }
  for (const [s, nodes] of graph) {
    // BFS a partir do estádio: a primeira cidade encontrada é a mais próxima.
    const direct = [...(nodes.get(s)?.parents ?? [])];
    const seen = new Set([s]);
    let frontier = direct;
    let found;
    for (let depth = 0; depth < 8 && frontier.length && !found; depth++) {
      found = frontier.find((a) => nodes.get(a)?.isCity);
      const next = [];
      for (const a of frontier) {
        if (seen.has(a)) continue;
        seen.add(a);
        next.push(...(nodes.get(a)?.parents ?? []));
      }
      frontier = next;
    }
    // sem cidade na hierarquia: usa o nível administrativo direto
    const pick = found ?? direct[0];
    if (pick) cityQid.set(s, pick);
  }
  process.stdout.write('.');
}
console.log();

// ─── 4) Países (nome, ISO, continente) e times ───
console.log('Buscando países e times…');
const countries = new Map();
for (const part of chunk([...new Set(all.flatMap((s) => [...s.countries]))], 250)) {
  const res = await sparql(`
SELECT ?c ?cLabel ?iso ?contLabel WHERE {
  VALUES ?c { ${values(part)} }
  OPTIONAL { ?c wdt:P297 ?iso } OPTIONAL { ?c wdt:P30 ?cont }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${LANGS}". }
}`);
  for (const b of res) {
    const id = qid(v(b, 'c'));
    const e = countries.get(id) ?? { name: v(b, 'cLabel'), iso: undefined, continents: new Set() };
    e.iso ??= v(b, 'iso');
    if (v(b, 'contLabel')) e.continents.add(v(b, 'contLabel'));
    countries.set(id, e);
  }
}
const teamLabels = new Map(); // rótulos de times e cidades
for (const part of chunk([...new Set([...all.flatMap((s) => [...s.teams]), ...cityQid.values()])], 400)) {
  const res = await sparql(`
SELECT ?x ?xLabel WHERE { VALUES ?x { ${values(part)} }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${LANGS}". } }`);
  for (const b of res) teamLabels.set(qid(v(b, 'x')), v(b, 'xLabel'));
}

// ─── 5) Monta o JSON final ───
const CONTINENT_MAP = {
  'América do Sul': 'América do Sul',
  'América do Norte': 'América do Norte',
  'América Central': 'América do Norte',
  'Américas': 'América do Norte',
  'América': 'América do Norte',
  Europa: 'Europa',
  'Eurásia': 'Europa',
  'Ásia': 'Ásia',
  'África': 'África',
  Oceania: 'Oceania',
  'Austrália': 'Oceania',
  'Insulindia': 'Oceania',
};
const CONTINENT_PRIORITY = ['Europa', 'Ásia', 'África', 'América do Sul', 'América do Norte', 'Oceania'];

function pickContinent(conts, lat, lng) {
  if (conts.length <= 1) return conts[0];
  // Países transcontinentais (Rússia, Turquia, Cazaquistão, Egito…): decide pela posição.
  if (conts.includes('Europa') && conts.includes('Ásia')) return lng < 50 && lat > 40 ? 'Europa' : 'Ásia';
  if (conts.includes('África') && conts.includes('Ásia')) return lng > 32.5 ? 'Ásia' : 'África';
  return CONTINENT_PRIORITY.find((c) => conts.includes(c));
}

const norm = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const stadiums = [];
let closedCount = 0;
for (const s of all) {
  const n = names.get(s.id);
  if (!n || isQidLabel(n.name)) continue;
  const country = [...s.countries].map((c) => countries.get(c)).find((c) => c && !isQidLabel(c.name));
  if (!country) continue;
  const { lat, lng } = s.coords[0];
  const continent = pickContinent(
    [...new Set([...country.continents].map((c) => CONTINENT_MAP[c]).filter(Boolean))],
    lat,
    lng,
  );
  if (!continent) continue;
  const w = wiki.get(s.id);
  if (w?.closed) { closedCount++; continue; } // fechado ou demolido segundo a Wikipedia
  const wdCap = currentCapacity(capStmts.get(s.id)) ?? Math.max(...s.caps);
  const capacity = w?.capacity ?? wdCap;
  if (capacity < MIN_CAPACITY) continue; // capacidade atual abaixo do corte
  // apelidos úteis: diferentes do nome, sem duplicar por acento/caixa, até 4
  const seen = new Set([norm(n.name)]);
  const aka = [];
  for (const a of n.aka) {
    const k = norm(a);
    if (seen.has(k) || a.length > 60) continue;
    seen.add(k);
    aka.push(a);
    if (aka.length >= 4) break;
  }
  stadiums.push({
    id: s.id,
    name: n.name,
    ...(aka.length ? { aka } : {}),
    city: [teamLabels.get(cityQid.get(s.id))].find((l) => !isQidLabel(l)) ?? '',
    country: country.name,
    countryCode: country.iso ?? '',
    continent,
    capacity,
    capSrc: w?.capacity ? 'wp' : 'wd',
    teams: [...s.teams].map((t) => teamLabels.get(t)).filter((l) => !isQidLabel(l)).sort().slice(0, 6),
    lat,
    lng,
    opened: s.years.size ? Math.min(...s.years) : (w?.opened ?? null),
    ...(w?.renovation ? { renovation: w.renovation } : {}),
    // em obras: reforma em andamento ou inauguração prevista para depois deste ano
    ...(w?.works || (s.years.size ? Math.min(...s.years) : (w?.opened ?? 0)) > new Date().getFullYear() ? { works: true } : {}),
  });
}

// acréscimos manuais (scripts/extra-stadiums.json): estádios que o Wikidata ainda não descreve por
// completo (ex.: sem capacidade), conferidos na ficha da Wikipedia. Entram só se não vieram da consulta.
{
  const extra = JSON.parse(fs.readFileSync(new URL('./extra-stadiums.json', import.meta.url), 'utf8'));
  const have = new Set(stadiums.map((s) => s.id));
  for (const s of extra) if (!have.has(s.id)) stadiums.push(s);
}
// correções manuais (scripts/overrides.json): nome desatualizado no Wikidata, apelidos para a busca
{
  const fixes = JSON.parse(fs.readFileSync(new URL('./overrides.json', import.meta.url), 'utf8'));
  for (const s of stadiums) {
    const f = fixes[s.id];
    if (!f) continue;
    if (f.name) s.name = f.name;
    if (f.aka) s.aka = [...new Set([...(s.aka ?? []), ...f.aka])].filter((a) => a !== s.name);
  }
}
stadiums.sort((a, b) => b.capacity - a.capacity || a.name.localeCompare(b.name));

await mkdir(new URL('../public/data/', import.meta.url), { recursive: true });
const out = new URL('../public/data/stadiums.json', import.meta.url);
await writeFile(
  out,
  JSON.stringify({ generatedAt: new Date().toISOString(), minCapacity: MIN_CAPACITY, source: 'Wikidata (CC0) + Wikipedia em inglês (CC BY-SA)', stadiums }),
);
const byCont = stadiums.reduce((a, s) => ((a[s.continent] = (a[s.continent] ?? 0) + 1), a), {});
console.log(`OK: ${stadiums.length} estádios → ${out.pathname}`);
console.log(byCont);
console.log(`capacidade da Wikipedia: ${stadiums.filter((s) => s.capSrc === 'wp').length}; em obras: ${stadiums.filter((s) => s.works).length}`);
console.log(`fechados/demolidos descartados: ${closedCount}`);
