/**
 * Busca "do jeito que a pessoa lembra": tolera erro de digitação, nome pela metade,
 * escrita pelo som ("mounjuwik" → Montjuïc) e placar em qualquer formato ("3x1", "3 a 1").
 * Tudo roda local, sem internet.
 */
import { normalize } from './data';

/** Junta placares ("3 x 1", "3-1", "3 a 1", "3×1") num token só: "3x1". */
export const joinScores = (s: string) => s.replace(/(\d+)\s*(?:x|×|-|a|:)\s*(\d+)/g, '$1x$2');

export const tokens = (s: string) =>
  joinScores(normalize(s))
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Esqueleto sonoro: aproxima grafias diferentes do mesmo som (c/k/q, w/u, y/i, z/s, ph/f, h mudo…). */
export function phonetic(w: string) {
  return w
    .replace(/ph/g, 'f')
    .replace(/qu|q|ck|c(?=[aou]|$|[^eiy])/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/ç/g, 's')
    .replace(/z/g, 's')
    .replace(/w/g, 'u')
    .replace(/y/g, 'i')
    .replace(/ou/g, 'u')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1');
}

/** Levenshtein com limite: devolve > max assim que passar do limite. */
let bufA = new Int32Array(64);
let bufB = new Int32Array(64);
export function editDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (bufA.length <= b.length) {
    bufA = new Int32Array(b.length + 1);
    bufB = new Int32Array(b.length + 1);
  }
  let prev = bufA;
  let cur = bufB;
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca === b.charCodeAt(j - 1) ? 0 : 1));
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

const maxEdits = (len: number) => (len < 3 ? 0 : len < 6 ? 1 : len < 9 ? 2 : 3);
const isNum = (s: string) => /^\d/.test(s);

/** Termo pré-processado (o mesmo termo é comparado com milhares de palavras). */
export interface Term {
  t: string;
  ph: string;
  num: boolean;
}
/** palavras de ligação que não ajudam a achar nada */
const STOP = new Set(['x', 'vs', 'v', 'contra', 'de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'no', 'na', 'em', 'jogo']);
export const prepTerms = (q: string): Term[] =>
  tokens(q)
    .filter((t) => !STOP.has(t))
    .map((t) => ({ t, ph: phonetic(t), num: isNum(t) }));

/** Quão parecido o termo digitado é com uma palavra (0 = nada, 1 = igual). */
export function wordScore(term: Term, word: string, wordPh?: string): number {
  const { t } = term;
  if (t === word) return 1;
  if (term.num) {
    // números: só igual ou começo ("20" acha 2025), nunca "parecido"
    return word.startsWith(t) ? 0.6 : 0;
  }
  if (word.startsWith(t)) return t.length < 2 ? 0.3 : 0.75 + 0.2 * (t.length / word.length);
  if (t.length >= 3 && word.includes(t)) return 0.6;
  const max = maxEdits(t.length);
  if (!max || isNum(word)) return 0;
  const wph = wordPh ?? phonetic(word);
  // parecido = média entre a grafia e o som (um só não basta: "munich" soa parecido com "mounjuwik",
  // mas "montjuic" é parecido nos dois)
  const sim = (a: string, b: string, limit: number) => {
    const d = editDistance(a, b, limit);
    return d > limit ? -1 : 1 - d / Math.max(a.length, b.length);
  };
  const ps = sim(term.ph, wph, max);
  const rs = sim(t, word, max + 1);
  if (ps >= 0 || (rs >= 0 && editDistance(t, word, max) <= max)) return 0.9 * ((Math.max(ps, 0) + Math.max(rs, 0)) / 2);
  // palavra pela metade com erro: compara com o começo da palavra ("barca" → "barce|lona")
  if (word.length > t.length + 1) {
    const lim = Math.max(1, max - 1);
    const pp = sim(term.ph, wph.slice(0, term.ph.length), lim);
    const rp = sim(t, word.slice(0, t.length), lim);
    if (pp >= 0 || rp >= 0) return 0.65 * ((Math.max(pp, 0) + Math.max(rp, 0)) / 2);
  }
  return 0;
}

/** Siglas: "São Paulo" → "sp", "Paris Saint-Germain" → "psg". */
export const acronym = (name: string) => {
  const w = tokens(name).filter((x) => !/^(de|da|do|dos|das|del|la|el|fc|cf|sc|ac|the)$/.test(x));
  return w.length > 1 ? w.map((x) => x[0]).join('') : '';
};

/** Apelidos de times que a pessoa pode digitar (chave = nome normalizado). */
const TEAM_NICKS: Record<string, string[]> = {
  'sao paulo': ['spfc', 'tricolor', 'soberano'],
  corinthians: ['timao', 'sccp', 'curinthia'],
  palmeiras: ['verdao', 'porco', 'sep'],
  santos: ['peixe'],
  flamengo: ['fla', 'mengao', 'mengo', 'crf'],
  fluminense: ['flu'],
  vasco: ['vascao'],
  botafogo: ['fogao'],
  internacional: ['inter', 'colorado'],
  gremio: ['tricolor gaucho'],
  'atletico mineiro': ['galo', 'cam'],
  cruzeiro: ['raposa'],
  barcelona: ['barca', 'blaugrana'],
  'real madrid': ['real', 'merengues'],
  'atletico de madrid': ['atleti', 'atletico madrid', 'colchoneros'],
  'manchester united': ['man utd', 'united', 'mufc'],
  'manchester city': ['man city', 'city', 'citizens'],
  'paris saint germain': ['psg', 'paris'],
  'bayern munchen': ['bayern', 'bayern munique'],
  'bayern munich': ['bayern', 'bayern munique'],
  'inter miami': ['miami'],
  'aston villa': ['villa'],
  'west ham': ['hammers', 'west ham united'],
  lask: ['lask linz', 'linz'],
  napoli: ['napoles'],
  argentina: ['hermanos', 'albiceleste'],
  brasil: ['selecao', 'canarinho', 'brazil'],
  inglaterra: ['england'],
  franca: ['france'],
};

export function teamWords(name: string) {
  const n = tokens(name).join(' ');
  const extra = Object.entries(TEAM_NICKS)
    .filter(([k]) => n === k || n.startsWith(k + ' ') || n.endsWith(' ' + k))
    .flatMap(([, v]) => v);
  const ac = acronym(name);
  return [name, ac, ...extra].filter(Boolean).join(' ');
}

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "2025-04-19" → "2025 abril 19/04" (dá pra buscar por ano ou mês) */
export const dateWords = (d: string) => {
  const [y, m, day] = d.split('-');
  return [y, MONTHS[Number(m) - 1] ?? '', day && m ? `${day}/${m}` : ''].join(' ');
};

/** Documento de busca: campos com peso. */
export type Doc = { words: string[]; weight: number }[];
export const field = (text: string, weight = 1) => {
  const words = tokens(text);
  // também as palavras grudadas ("hardrock", "oldtrafford")
  for (let i = 0, n = words.length; i < n - 1; i++) if (!isNum(words[i]) && !isNum(words[i + 1])) words.push(words[i] + words[i + 1]);
  return { words, weight };
};

/**
 * Nota do documento pra consulta: média, entre os termos, da melhor palavra encontrada.
 * Termo que não acha nada conta 0, então "chegar perto" ainda aparece, só que mais abaixo.
 */
export function scoreDoc(terms: Term[], doc: Doc) {
  if (!terms.length) return 0;
  let sum = 0;
  for (const term of terms) {
    let best = 0;
    for (const f of doc) {
      for (const w of f.words) {
        const s = wordScore(term, w) * f.weight;
        if (s > best) best = s;
        if (best >= f.weight) break;
      }
    }
    sum += best;
  }
  return sum / terms.length;
}

/**
 * Índice por vocabulário, pra buscar rápido em milhares de itens:
 * cada palavra única é comparada uma vez com cada termo.
 */
export class VocabIndex<T> {
  private vocab: string[] = [];
  private vocabPh: string[] = [];
  /** por item: ids das palavras e peso de cada uma */
  private itemWords: { ids: Int32Array; weights: Float32Array }[] = [];
  items: T[];

  constructor(items: T[], fields: (item: T) => Doc) {
    this.items = items;
    const idOf = new Map<string, number>();
    for (const it of items) {
      const best = new Map<number, number>();
      for (const f of fields(it))
        for (const w of f.words) {
          let id = idOf.get(w);
          if (id === undefined) {
            id = this.vocab.length;
            this.vocab.push(w);
            idOf.set(w, id);
          }
          best.set(id, Math.max(best.get(id) ?? 0, f.weight));
        }
      this.itemWords.push({ ids: Int32Array.from(best.keys()), weights: Float32Array.from(best.values()) });
    }
    this.vocabPh = this.vocab.map(phonetic);
  }

  /** Itens ordenados pela nota (todos os termos precisam achar alguma coisa). */
  search(q: string, minTermScore = 0.4): { item: T; score: number }[] {
    const terms = prepTerms(q);
    if (!terms.length) return [];
    const perTerm = terms.map((term) => {
      const s = new Float32Array(this.vocab.length);
      for (let i = 0; i < this.vocab.length; i++) s[i] = wordScore(term, this.vocab[i], this.vocabPh[i]);
      return s;
    });
    const out: { item: T; score: number }[] = [];
    this.itemWords.forEach(({ ids, weights }, idx) => {
      let sum = 0;
      for (const s of perTerm) {
        let best = 0;
        for (let k = 0; k < ids.length; k++) {
          const v = s[ids[k]] * weights[k];
          if (v > best) best = v;
        }
        if (best < minTermScore) return;
        sum += best;
      }
      out.push({ item: this.items[idx], score: sum / terms.length });
    });
    return out.sort((a, b) => b.score - a.score);
  }
}
