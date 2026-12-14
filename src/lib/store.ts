import { useSyncExternalStore } from 'react';
import type { Game, SaveData, Stadium, StadiumEdit, Visit } from './types';

const KEY = 'stadium-dex:save:v1';

const empty = (): SaveData => ({ version: 1, visits: {}, games: [], customStadiums: [], edits: {} });

/** localStorage pode não existir ou lançar erro (iframe em sandbox, modo privado). */
function storage(): Storage | null {
  try {
    const s = window.localStorage;
    s.getItem(KEY);
    return s;
  } catch {
    return null;
  }
}
export const storageAvailable = storage() !== null;

function load(): SaveData {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return empty();
    return sanitize(JSON.parse(raw));
  } catch {
    return empty();
  }
}

/** Valida/normaliza um save (do localStorage ou de um backup importado). */
export function sanitize(input: unknown): SaveData {
  if (!input || typeof input !== 'object') throw new Error('Arquivo inválido');
  const d = input as Partial<SaveData>;
  const visits = d.visits && typeof d.visits === 'object' ? d.visits : {};
  const games = Array.isArray(d.games) ? d.games.filter((g) => g && typeof g.stadiumId === 'string' && g.id) : [];
  const customStadiums = Array.isArray(d.customStadiums)
    ? d.customStadiums.filter((s) => s && typeof s.id === 'string' && s.name)
    : [];
  const edits = d.edits && typeof d.edits === 'object' && !Array.isArray(d.edits) ? d.edits : {};
  return { version: 1, visits, games, customStadiums, edits };
}

let state: SaveData = load();
const listeners = new Set<() => void>();

function commit(next: SaveData) {
  state = next;
  try {
    storage()?.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Falha ao salvar (armazenamento cheio?)', e);
  }
  listeners.forEach((l) => l());
}

// sincroniza entre abas
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load();
      listeners.forEach((l) => l());
    }
  });
}

export function useSave(): SaveData {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

export const getSave = () => state;

/** Avisa a cada mudança salva (usado pela sincronização com a conta). */
export function subscribeSave(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const actions = {
  stick(stadiumId: string, visit: Partial<Visit> = {}) {
    const prev = state.visits[stadiumId];
    commit({
      ...state,
      visits: { ...state.visits, [stadiumId]: { ...prev, ...visit, stuckAt: prev?.stuckAt ?? new Date().toISOString() } },
    });
  },
  unstick(stadiumId: string) {
    const visits = { ...state.visits };
    delete visits[stadiumId];
    commit({ ...state, visits });
  },
  addGame(game: Omit<Game, 'id' | 'createdAt'>) {
    const g: Game = { ...game, id: uid(), createdAt: new Date().toISOString() };
    const prev = state.visits[g.stadiumId];
    // registrar um jogo cola a figurinha automaticamente
    const visit: Visit = prev
      ? { ...prev, date: prev.date && prev.date < g.date ? prev.date : g.date }
      : { stuckAt: new Date().toISOString(), date: g.date };
    commit({ ...state, games: [...state.games, g], visits: { ...state.visits, [g.stadiumId]: visit } });
    return g;
  },
  /** vários jogos de uma vez (ler lista): uma só gravação */
  addGames(list: Omit<Game, 'id' | 'createdAt'>[]) {
    const visits = { ...state.visits };
    const now = new Date().toISOString();
    const games = list.map((game) => {
      const g: Game = { ...game, id: uid(), createdAt: now };
      const prev = visits[g.stadiumId];
      visits[g.stadiumId] = prev ? { ...prev, date: prev.date && prev.date < g.date ? prev.date : g.date } : { stuckAt: now, date: g.date };
      return g;
    });
    commit({ ...state, games: [...state.games, ...games], visits });
  },
  updateGame(id: string, patch: Partial<Game>) {
    commit({ ...state, games: state.games.map((g) => (g.id === id ? { ...g, ...patch } : g)) });
  },
  deleteGame(id: string) {
    commit({ ...state, games: state.games.filter((g) => g.id !== id) });
  },
  addCustomStadium(s: Omit<Stadium, 'id' | 'custom'>) {
    const stadium: Stadium = { ...s, id: 'custom-' + uid(), custom: true };
    commit({ ...state, customStadiums: [...state.customStadiums, stadium] });
    return stadium;
  },
  deleteCustomStadium(id: string) {
    const visits = { ...state.visits };
    delete visits[id];
    commit({
      ...state,
      customStadiums: state.customStadiums.filter((s) => s.id !== id),
      games: state.games.filter((g) => g.stadiumId !== id),
      visits,
    });
  },
  /** corrige dados de um estádio; campos vazios voltam ao original */
  editStadium(id: string, patch: StadiumEdit) {
    const next = { ...(state.edits[id] ?? {}), ...patch };
    for (const k of Object.keys(next) as (keyof StadiumEdit)[]) if (next[k] === undefined || next[k] === '') delete next[k];
    const edits = { ...state.edits };
    if (Object.keys(next).length) edits[id] = next;
    else delete edits[id];
    commit({ ...state, edits });
  },
  replaceAll(data: SaveData) {
    commit(sanitize(data));
  },
  /** importa somando ao que já existe (não apaga nada) */
  merge(data: SaveData) {
    const d = sanitize(data);
    const gameIds = new Set(state.games.map((g) => g.id));
    const customIds = new Set(state.customStadiums.map((s) => s.id));
    const visits = { ...d.visits, ...state.visits };
    commit({
      version: 1,
      visits,
      games: [...state.games, ...d.games.filter((g) => !gameIds.has(g.id))],
      customStadiums: [...state.customStadiums, ...d.customStadiums.filter((s) => !customIds.has(s.id))],
      edits: { ...d.edits, ...state.edits },
    });
  },
  reset() {
    commit(empty());
  },
};

export const backupText = () => JSON.stringify({ app: 'STADIUM DEX', exportedAt: new Date().toISOString(), ...state }, null, 2);

export function exportBackup() {
  const blob = new Blob([backupText()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stadium-dex-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
