import type { Continent } from './types';

// cor e sigla de cada continente
export const CONTINENT_STYLE: Record<Continent, { bg: string; fg: string; tag: string }> = {
  'América do Sul': { bg: '#38b764', fg: '#1a1c2c', tag: 'SUL' },
  'América do Norte': { bg: '#3b5dc9', fg: '#f4f4f4', tag: 'NOR' },
  Europa: { bg: '#5d275d', fg: '#f4f4f4', tag: 'EUR' },
  'África': { bg: '#ef7d57', fg: '#1a1c2c', tag: 'ÁFR' },
  'Ásia': { bg: '#b13e53', fg: '#f4f4f4', tag: 'ÁSI' },
  Oceania: { bg: '#257179', fg: '#f4f4f4', tag: 'OCE' },
};
