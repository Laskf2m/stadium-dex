export const CONTINENTS = [
  'América do Sul',
  'América do Norte',
  'Europa',
  'África',
  'Ásia',
  'Oceania',
] as const;
export type Continent = (typeof CONTINENTS)[number];

export interface Stadium {
  /** QID do Wikidata (ex.: "Q155174") ou "custom-…" para os adicionados à mão */
  id: string;
  name: string;
  /** apelidos / nomes em outras línguas, usados na busca */
  aka?: string[];
  city: string;
  country: string;
  countryCode: string;
  continent: Continent;
  capacity: number;
  teams: string[];
  /** null só em estádios manuais sem localização */
  lat: number | null;
  lng: number | null;
  opened: number | null;
  custom?: boolean;
  /** de onde veio a capacidade: Wikipedia (ficha técnica) ou Wikidata */
  capSrc?: 'wp' | 'wd';
  /** última reforma/ampliação, ex.: "2024–2026" */
  renovation?: string;
  /** em obras agora */
  works?: boolean;
}

/** Correções feitas pelo usuário sobre os dados de um estádio. */
export type StadiumEdit = Partial<Pick<Stadium, 'name' | 'city' | 'capacity' | 'opened'>>;

export interface Visit {
  /** data da primeira visita (YYYY-MM-DD), opcional */
  date?: string;
  note?: string;
  /** quando o usuário colou a figurinha (ISO) */
  stuckAt: string;
}

export interface Game {
  id: string;
  stadiumId: string;
  date: string; // YYYY-MM-DD
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  competition?: string;
  /** time pra quem o usuário torceu: 'home' | 'away' | undefined (neutro) */
  supported?: 'home' | 'away';
  rating?: number; // 1-5
  note?: string;
  createdAt: string;
}

export interface SaveData {
  version: 1;
  visits: Record<string, Visit>;
  games: Game[];
  customStadiums: Stadium[];
  edits: Record<string, StadiumEdit>;
}

export interface Dataset {
  generatedAt: string;
  minCapacity: number;
  source: string;
  stadiums: Stadium[];
}
