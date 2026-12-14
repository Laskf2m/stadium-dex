import { useEffect, useMemo, useState } from 'react';
import { useSave } from './store';
import type { Continent, Dataset, SaveData, Stadium, StadiumEdit } from './types';
import { CONTINENTS } from './types';

let cache: Promise<Dataset> | null = null;

function loadDataset(): Promise<Dataset> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/stadiums.json`).then((r) => {
    if (!r.ok) throw new Error('Falha ao carregar estádios');
    return r.json();
  });
  return cache;
}

export interface IndexedStadium extends Stadium {
  /** número da figurinha no álbum (1-based) */
  no: number;
  /** texto normalizado pra busca */
  search: string;
  /** campos corrigidos pelo usuário */
  edited?: (keyof StadiumEdit)[];
}

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

// ─── slugs de rota ───
export const continentSlug = (c: string) => normalize(c).replace(/\s+/g, '-');
export const continentFromSlug = (slug?: string) => CONTINENTS.find((c) => continentSlug(c) === slug);
export const countryPath = (s: { continent: string; country: string }) =>
  `/c/${continentSlug(s.continent)}/${encodeURIComponent(s.country)}`;

/** Ordem do álbum: continente → país → capacidade. Figurinhas manuais vão no fim. */
function buildIndex(base: Stadium[], custom: Stadium[], edits: Record<string, StadiumEdit>): IndexedStadium[] {
  const contOrder = (c: string) => CONTINENTS.indexOf(c as Continent);
  const sorted = [...base].sort(
    (a, b) =>
      contOrder(a.continent) - contOrder(b.continent) ||
      a.country.localeCompare(b.country, 'pt') ||
      b.capacity - a.capacity ||
      a.name.localeCompare(b.name, 'pt'),
  );
  return [...sorted, ...custom].map((raw, i) => {
    const e = edits[raw.id];
    const s = e ? { ...raw, ...e } : raw;
    return {
      ...s,
      no: i + 1,
      edited: e ? (Object.keys(e) as (keyof StadiumEdit)[]) : undefined,
      search: normalize([s.name, raw.name, ...(s.aka ?? []), s.city, s.country, ...s.teams].join(' | ')),
    };
  });
}

export interface CountryInfo {
  name: string;
  code: string;
  continent: Continent;
  stadiums: IndexedStadium[];
}

/** o índice é compartilhado por todos os componentes que usam useStadiums */
let lastIndex: { key: unknown[]; all: IndexedStadium[]; byId: Map<string, IndexedStadium> } | null = null;
function indexFor(data: Dataset | null, custom: SaveData['customStadiums'], edits: SaveData['edits']) {
  if (!data) return { all: [] as IndexedStadium[], byId: new Map<string, IndexedStadium>() };
  const key = [data, custom, edits];
  if (!lastIndex || lastIndex.key.some((k, i) => k !== key[i])) {
    const all = buildIndex(data.stadiums, custom, edits);
    lastIndex = { key, all, byId: new Map(all.map((s) => [s.id, s])) };
  }
  return lastIndex;
}

export function useStadiums() {
  const [data, setData] = useState<Dataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { customStadiums, edits } = useSave();

  useEffect(() => {
    loadDataset().then(setData, (e) => setError(String(e.message ?? e)));
  }, []);

  const { all, byId } = useMemo(() => indexFor(data, customStadiums, edits), [data, customStadiums, edits]);
  /** países por continente, em ordem alfabética */
  const countries = useMemo(() => {
    const m = new Map<string, CountryInfo>();
    for (const s of all) {
      const key = s.continent + '|' + s.country;
      if (!m.has(key)) m.set(key, { name: s.country, code: s.countryCode, continent: s.continent, stadiums: [] });
      m.get(key)!.stadiums.push(s);
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  }, [all]);

  return { all, byId, countries, loading: !data && !error, error, meta: data };
}
