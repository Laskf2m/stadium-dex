/**
 * "Ler lista de jogos": entende uma lista escrita do jeito que a pessoa lembra
 * ("São Paulo x Corinthians - 3x1 ✅ (Morumbis)") e procura cada jogo na base de partidas reais.
 * Tudo local, sem IA externa.
 */
import type { IndexedStadium } from './data';
import { field, prepTerms, scoreDoc, teamWords, tokens, VocabIndex, type Doc } from './fuzzy';
import { loadYear, matchAt, matchYears, type Match, type YearData } from './matches';
import { searchStadiums } from './search';

export interface Entry {
  raw: string;
  year?: number;
  home: string;
  away: string;
  hs?: number;
  as?: number;
  /** outro placar citado: "(ex. 1x0)", prorrogação… */
  alt?: [number, number];
  /** quem ganhou nos pênaltis, se a pessoa escreveu ("p. PSG") */
  penWinner?: string;
  /** texto antes dos times ("Final copa América:") */
  label?: string;
  /** estádio escrito entre parênteses */
  stadiumHint?: string;
  /** ✅ = meu time ganhou, ❌ = perdeu */
  mood?: 'win' | 'loss';
}

const SCORE = /(\d{1,2})\s*[x×X-]\s*(\d{1,2})(?!\d)/g;
const SEP = /\s+(?:x|X|×|vs\.?|v\.?|versus|contra)\s+/;

/** divide no nível de fora dos parênteses */
function splitTop(text: string, sep: RegExp) {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    if (c === ')') depth = Math.max(0, depth - 1);
    if (depth === 0) {
      const m = text.slice(i).match(sep);
      if (m && m.index === 0) {
        out.push(cur);
        cur = '';
        i += m[0].length - 1;
        continue;
      }
    }
    cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** separa os grupos entre parênteses (os de fora); o que vem de um parêntese interno em diante é comentário e sai */
function takeParens(text: string) {
  const groups: string[] = [];
  let rest = '';
  let depth = 0;
  let cur = '';
  let inner = false;
  for (const c of text) {
    if (c === '(') {
      if (depth === 0) {
        cur = '';
        inner = false;
      } else inner = true;
      depth++;
      continue;
    }
    if (c === ')' && depth > 0) {
      depth--;
      if (depth === 0) groups.push(cur.trim());
      continue;
    }
    if (depth === 0) rest += c;
    else if (depth === 1 && !inner) cur += c;
  }
  if (depth > 0) groups.push(cur.trim());
  return { groups: groups.filter(Boolean), rest };
}

const clean = (s: string) => s.replace(/^[\s\-–—:,.;]+|[\s\-–—:,.;]+$/g, '').replace(/\s+/g, ' ');

export function parseEntry(raw: string, year?: number): Entry | null {
  let text = raw;
  const mood = /✅|✔|☑/.test(text) ? 'win' : /❌|✖|✗/.test(text) ? 'loss' : undefined;
  text = text.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]|\u{FE0F}|\u{200D}/gu, ' ');
  const { groups, rest: noParens } = takeParens(text);
  let rest = noParens;
  const e: Partial<Entry> = { raw: raw.trim(), year, mood };

  for (const g of groups) {
    const sc = [...g.matchAll(SCORE)][0];
    if (/^(ag|agg|agr|agregado|aggregate)\b/i.test(g)) continue;
    if (/^(p\.|pen|p[eê]naltis|penalties)/i.test(g)) {
      const w = clean(g.replace(/^(p\.|pen\.?|p[eê]naltis|penalties)\s*:?\s*/i, '').replace(SCORE, ''));
      if (w) e.penWinner = w;
      continue;
    }
    if (sc && (/^(ex|extra|prorr|tempo normal|90)/i.test(g) || clean(g.replace(SCORE, '')) === '')) {
      e.alt = [Number(sc[1]), Number(sc[2])];
      continue;
    }
    if (g.length > 1) e.stadiumHint = clean(g);
  }

  // "Final copa América: Argentina x Colômbia"
  const colon = rest.indexOf(':');
  if (colon > 0 && SEP.test(rest.slice(colon + 1))) {
    e.label = clean(rest.slice(0, colon));
    rest = rest.slice(colon + 1);
  }

  const scores = [...rest.matchAll(SCORE)];
  let home = '';
  let away = '';
  const tryTeams = (s: string) => {
    const parts = splitTop(s, SEP);
    if (parts.length >= 2) {
      home = clean(parts[0]);
      away = clean(parts.slice(1).join(' '));
      return home && away;
    }
    return false;
  };
  if (scores.length) {
    const sc = scores[scores.length - 1];
    e.hs = Number(sc[1]);
    e.as = Number(sc[2]);
    const before = rest.slice(0, sc.index);
    const after = rest.slice(sc.index! + sc[0].length);
    // "Time x Time - 3x1"  ou  "Time 3x1 Time"
    if (!tryTeams(before + ' ' + after) && clean(before) && clean(after)) {
      home = clean(before);
      away = clean(after);
    }
  } else tryTeams(rest);
  if (!home || !away) return null;
  return { ...e, home, away } as Entry;
}

/** Lista inteira: linhas, " / " entre jogos, e anos soltos ("2025:") valendo para o que vem depois. */
export function parseList(text: string): Entry[] {
  const out: Entry[] = [];
  let year: number | undefined;
  for (const line of text.split(/\r?\n/)) {
    let rest = line.trim();
    const y = rest.match(/^((?:19|20)\d{2})\s*(?:[:\-–—]|$)\s*/);
    if (y) {
      year = Number(y[1]);
      rest = rest.slice(y[0].length);
    }
    for (const seg of splitTop(rest, /\s+\/\s+|\s*;\s*|\s*•\s*/)) {
      // ano dentro do próprio jogo: "... 2024 ..." ou data "21/12/2024"
      const d = seg.match(/\b(\d{1,2})[/.](\d{1,2})[/.]((?:19|20)\d{2})\b/);
      const ownYear = d ? Number(d[3]) : Number(seg.match(/\b((?:19|20)\d{2})\b/)?.[1]) || undefined;
      const e = parseEntry(d ? seg.replace(d[0], ' ') : ownYear ? seg.replace(String(ownYear), ' ') : seg, ownYear ?? year);
      if (e) out.push(d ? { ...e, raw: seg.trim() } : e);
    }
  }
  return out;
}

// ─── procura na base ───
export interface Candidate {
  match: Match;
  score: number;
  /** a ordem dos times está invertida em relação ao que a pessoa escreveu */
  swapped: boolean;
  /** quão bem os times bateram (0–1) */
  team: number;
  /** o placar escrito bate (ou não foi escrito) */
  scoreOk: boolean;
}

const STOP_NAME = new Set(['fc', 'cf', 'sc', 'ac', 'club', 'clube', 'de', 'da', 'do', 'del', 'la', 'the', 'cd', 'ca', 'rcd', 'ssc', 'afc']);
/** quanto o nome digitado parece com o time (inclui apelidos/siglas; penaliza palavras do time que faltaram) */
function teamSim(typed: string, show: string, alt: string[]) {
  const terms = prepTerms(typed);
  if (!terms.length) return 0;
  const doc: Doc = [field(`${teamWords(show)} ${alt.map(teamWords).join(' ')}`)];
  const s = scoreDoc(terms, doc);
  if (s < 0.5) return s;
  const words = tokens(show).filter((w) => !STOP_NAME.has(w));
  const cover = words.length ? words.filter((w) => terms.some((t) => scoreDoc([t], [{ words: [w], weight: 1 }]) >= 0.6)).length / words.length : 1;
  return 0.8 * s + 0.2 * cover;
}

export async function findMatches(e: Entry, limit = 6): Promise<Candidate[]> {
  const idx = await matchYears();
  const all = Object.keys(idx).map(Number);
  const ys = e.year ? [e.year, e.year - 1, e.year + 1].filter((y) => idx[y]) : all;
  const data = (await Promise.all(ys.map(loadYear))).filter((d): d is YearData => !!d);
  const hint = prepTerms([e.label, e.stadiumHint].filter(Boolean).join(' '));
  const out: Candidate[] = [];

  for (const y of data) {
    const simH = y.teams.map((t) => teamSim(e.home, t.show, t.alt));
    const simA = y.teams.map((t) => teamSim(e.away, t.show, t.alt));
    y.raw.m.forEach((row, i) => {
      const [, t1, t2, hs, as] = row;
      const straight = Math.min(simH[t1], simA[t2]);
      const swappedS = Math.min(simH[t2], simA[t1]) * 0.97;
      const team = Math.max(straight, swappedS);
      if (team < 0.62) return;
      const swapped = swappedS > straight;
      // placar na ordem que a pessoa escreveu
      const [a, b] = swapped ? [as, hs] : [hs, as];
      let sc = 0.3;
      if (e.hs != null) {
        if (a === e.hs && b === e.as) sc = 1;
        else if (e.alt && a === e.alt[0] && b === e.alt[1]) sc = 0.85;
        else if (a === e.as && b === e.hs) sc = 0.2;
        else sc = 0;
      }
      const yr = !e.year ? 0.3 : y.year === e.year ? 0.6 : 0.15;
      const m = matchAt(y, i);
      const hb = hint.length ? scoreDoc(hint, [field(`${m.comp} ${m.round} ${m.city}`)]) * 0.6 : 0;
      const pb = e.penWinner && m.pen ? 0.3 : 0;
      out.push({ match: m, swapped, team, scoreOk: sc >= 0.85 || e.hs == null, score: team * 3 + sc * 1.5 + yr + hb + pb });
    });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}

/** "dá pra confiar": times parecidos, placar igual (se foi escrito) e ano certo (se foi escrito) */
export const isConfident = (c: Candidate | undefined, e: Entry) =>
  !!c && c.team >= 0.75 && c.scoreOk && (!e.year || Math.abs(Number(c.match.date.slice(0, 4)) - e.year) <= 1);

// ─── estádio ───
const teamIndexes = new WeakMap<IndexedStadium[], VocabIndex<IndexedStadium>>();
const playsHere = (s: IndexedStadium, team: string) => team && scoreDoc(prepTerms(team), [field(s.teams.join(' '))]) >= 0.7;
const sameCity = (s: IndexedStadium, city: string) => city && scoreDoc(prepTerms(city), [field(s.city)]) >= 0.8;

/** Estádio do jogo: o que a pessoa escreveu; senão a cidade da partida; senão a casa do mandante. */
export function guessStadium(all: IndexedStadium[], e: Entry, m?: Match): IndexedStadium | undefined {
  // o mandante de verdade (a pessoa pode ter escrito na ordem inversa)
  const homeTeam = m?.home ?? e.home;
  if (e.stadiumHint) {
    const list = searchStadiums(all, e.stadiumHint, { approxWhenFewer: 6, approxMax: 6 }).list.slice(0, 8);
    const pick = list.find((s) => playsHere(s, homeTeam) || sameCity(s, m?.city ?? '')) ?? list[0];
    if (pick) return pick;
  }
  if (m?.city) {
    const inCity = all.filter((s) => sameCity(s, m.city)).sort((a, b) => b.capacity - a.capacity);
    if (inCity.length) return inCity[0];
  }
  let ix = teamIndexes.get(all);
  if (!ix) {
    ix = new VocabIndex(all, (s) => [field(s.teams.join(' '))]);
    teamIndexes.set(all, ix);
  }
  const r = ix.search(homeTeam, 0.6).filter((x) => x.score >= 0.75);
  if (!r.length) return undefined;
  const best = r[0].score;
  return r.filter((x) => x.score >= best - 0.05).sort((a, b) => b.item.capacity - a.item.capacity)[0]?.item;
}
