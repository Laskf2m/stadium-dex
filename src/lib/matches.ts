/**
 * Base de partidas reais (public/data/matches, gerada por scripts/fetch-matches.mjs).
 * Um arquivo por ano, baixado só quando precisa e guardado pro uso offline.
 */
export interface Match {
  date: string;
  /** nome pra mostrar (seleções em português) */
  home: string;
  away: string;
  /** nomes alternativos, pra busca (ex.: "France") */
  homeAlt: string[];
  awayAlt: string[];
  hs: number;
  as: number;
  comp: string;
  round: string;
  /** pênaltis: "4-3", ou "V-"/"-V" quando só se sabe quem ganhou */
  pen: string;
  city: string;
  aet: boolean;
}

interface YearFile {
  year: number;
  teams: string[];
  comps: string[];
  rounds: string[];
  cities: string[];
  m: [number, number, number, number, number, number, number, string, number, number][];
}

/** arquivo cru com o dicionário de times (a busca compara cada time uma vez só) */
export interface YearData {
  year: number;
  teams: { show: string; alt: string[] }[];
  raw: YearFile;
}

const base = () => `${import.meta.env.BASE_URL}data/matches/`;
let indexP: Promise<Record<string, number>> | null = null;
const years = new Map<number, Promise<YearData | null>>();

export function matchYears() {
  indexP ??= fetch(base() + 'index.json')
    .then((r) => (r.ok ? r.json() : { years: {} }))
    .then((j) => j.years as Record<string, number>)
    .catch(() => ({}));
  return indexP;
}

export function loadYear(year: number): Promise<YearData | null> {
  if (!years.has(year))
    years.set(
      year,
      matchYears().then(async (idx) => {
        if (!idx[year]) return null;
        const r = await fetch(`${base()}${year}.json`);
        if (!r.ok) throw new Error('Falha ao carregar partidas de ' + year);
        const raw = (await r.json()) as YearFile;
        return {
          year,
          raw,
          teams: raw.teams.map((t) => {
            const [show, ...alt] = t.split('|');
            return { show, alt };
          }),
        };
      }),
    );
  return years.get(year)!;
}

export function matchAt(y: YearData, i: number): Match {
  const [md, t1, t2, hs, as, comp, round, pen, city, aet] = y.raw.m[i];
  return {
    date: `${y.year}-${String(Math.floor(md / 100)).padStart(2, '0')}-${String(md % 100).padStart(2, '0')}`,
    home: y.teams[t1].show,
    away: y.teams[t2].show,
    homeAlt: y.teams[t1].alt,
    awayAlt: y.teams[t2].alt,
    hs,
    as,
    comp: y.raw.comps[comp],
    round: round >= 0 ? y.raw.rounds[round] : '',
    pen,
    city: city >= 0 ? y.raw.cities[city] : '',
    aet: !!aet,
  };
}

const ROUNDS_PT: [RegExp, string][] = [
  [/^final$/i, 'Final'],
  [/semi/i, 'Semifinal'],
  [/quarter/i, 'Quartas'],
  [/round of 16|eighth/i, 'Oitavas'],
  [/third|3rd/i, '3º lugar'],
  [/play-?off/i, 'Playoff'],
];
/** "Champions League — Final" (só fases de mata-mata entram no nome) */
export function compLabel(m: Match) {
  const r = ROUNDS_PT.find(([re]) => re.test(m.round))?.[1];
  return r ? `${m.comp} — ${r}` : m.comp;
}
