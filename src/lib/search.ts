import { normalize, type IndexedStadium } from './data';
import { field, VocabIndex } from './fuzzy';

/** um índice por lista de estádios (a lista muda só quando o usuário corrige/adiciona) */
const indexes = new WeakMap<IndexedStadium[], VocabIndex<IndexedStadium>>();
function indexOf(all: IndexedStadium[]) {
  let ix = indexes.get(all);
  if (!ix) {
    ix = new VocabIndex(all, (s) => [
      field(s.name, 1),
      field((s.aka ?? []).join(' '), 0.95),
      field(s.teams.join(' '), 0.9),
      field(`${s.city} ${s.country}`, 0.8),
    ]);
    indexes.set(all, ix);
  }
  return ix;
}

export interface StadiumResults {
  list: IndexedStadium[];
  /** a partir desse índice os resultados são "parecidos" (busca aproximada) */
  approxFrom: number;
}

/**
 * Busca de estádio: primeiro o que bate certinho (palavra exata no nome > apelido/time > trecho),
 * depois, se veio pouca coisa, os mais parecidos (erro de digitação, escrita pelo som).
 */
export function searchStadiums(all: IndexedStadium[], q: string, opts: { approxWhenFewer?: number; approxMax?: number } = {}): StadiumResults {
  const { approxWhenFewer = 12, approxMax = 24 } = opts;
  const terms = normalize(q.trim()).split(/\s+/).filter(Boolean);
  if (!terms.length) return { list: [], approxFrom: 0 };
  const hits = all.filter((s) => terms.every((t) => s.search.includes(t)));
  const words = (text: string) => new Set(text.split(/[^\p{L}\p{N}]+/u));
  const rank = (s: IndexedStadium) => {
    const name = normalize(s.name);
    if (terms.every((t) => words(name).has(t))) return 0;
    if (terms.every((t) => words(s.search).has(t))) return 1;
    return terms.every((t) => name.includes(t)) ? 2 : 3;
  };
  const exact = hits.map((s) => [rank(s), s] as const).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
  if (exact.length >= approxWhenFewer || q.trim().length < 3) return { list: exact, approxFrom: exact.length };
  const seen = new Set(exact.map((s) => s.id));
  const scored = indexOf(all).search(q, 0.45);
  // só os que chegam perto do melhor palpite (corta o "parecido de longe")
  const top = scored[0]?.score ?? 0;
  const approx = scored
    .filter((r) => !seen.has(r.item.id) && r.score >= top * 0.8)
    // empate: estádio maior primeiro
    .sort((a, b) => b.score - a.score || b.item.capacity - a.item.capacity)
    .slice(0, approxMax)
    .map((r) => r.item);
  return { list: [...exact, ...approx], approxFrom: exact.length };
}
