// Salvamento na conta do Claude (só na versão publicada como página do Claude).
//
// Cada pessoa tem uma área privada `data/users/<id>/` no banco da página: ninguém mais lê,
// nem o dono da página. O estado local (store.ts + localStorage) continua sendo usado como
// cache; aqui ele é espelhado em documentos pequenos (limite de 256 KB por documento):
//   visits-0 … visits-7   figurinhas coladas, divididas por hash do id do estádio
//   games-<ano>           jogos daquele ano
//   custom                estádios manuais
import { useSyncExternalStore } from 'react';
import { hash } from './format';
import { actions, getSave, sanitize, subscribeSave } from './store';
import type { Game, SaveData, Stadium, Visit } from './types';

export type CloudStatus = 'off' | 'connecting' | 'synced' | 'saving' | 'unreachable' | 'error';

let status: CloudStatus = import.meta.env.MODE === 'artifact' ? 'connecting' : 'off';
let userName = '';
const listeners = new Set<() => void>();
function setStatus(s: CloudStatus) {
  if (s === status) return;
  status = s;
  listeners.forEach((l) => l());
}

export function useCloud() {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => status,
  );
  return { status: s, name: userName };
}

// ─── tipos mínimos do runtime da página do Claude ───
interface Snap {
  id: string;
  data(): Record<string, unknown> | undefined;
}
interface QuerySnap {
  docs: Snap[];
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
}
interface DocRef {
  set(data: Record<string, unknown>): Promise<void>;
}
interface Collection {
  doc(id: string): DocRef;
  onSnapshot(next: (s: QuerySnap) => void, error?: (e: { code: string }) => void): () => void;
}
interface DB {
  collection(path: string): Collection;
}
interface User {
  id(): Promise<string | null>;
  me(): Promise<{ name?: string } | null>;
}
type ClaudeRuntime = { use(name: string): Promise<unknown> };

// ─── estado <-> documentos ───
const BUCKETS = 8;
type Shards = Map<string, Record<string, unknown>>;
const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x)); // tira `undefined`

function toShards(s: SaveData): Shards {
  const out: Shards = new Map();
  for (let i = 0; i < BUCKETS; i++) out.set(`visits-${i}`, { v: {} });
  for (const [id, visit] of Object.entries(s.visits))
    (out.get(`visits-${hash(id) % BUCKETS}`)!.v as Record<string, Visit>)[id] = plain(visit);
  for (const g of s.games) {
    const key = `games-${/^\d{4}/.test(g.date) ? g.date.slice(0, 4) : 'sem-data'}`;
    if (!out.has(key)) out.set(key, { items: [] });
    (out.get(key)!.items as Game[]).push(plain(g));
  }
  out.set('custom', { items: plain(s.customStadiums) });
  out.set('edits', { e: plain(s.edits) });
  return out;
}

function fromDocs(docs: Snap[]): SaveData {
  const visits: Record<string, Visit> = {};
  const games: Game[] = [];
  let customStadiums: Stadium[] = [];
  let edits: SaveData['edits'] = {};
  for (const d of docs) {
    const body = d.data() ?? {};
    if (d.id.startsWith('visits-')) Object.assign(visits, body.v ?? {});
    else if (d.id.startsWith('games-')) games.push(...((body.items as Game[]) ?? []));
    else if (d.id === 'custom') customStadiums = (body.items as Stadium[]) ?? [];
    else if (d.id === 'edits') edits = (body.e as SaveData['edits']) ?? {};
  }
  return sanitize({ version: 1, visits, games, customStadiums, edits });
}

/** União: nada se perde ao juntar o que estava no aparelho com o que estava na conta. */
function union(remote: SaveData, local: SaveData): SaveData {
  const gameIds = new Set(remote.games.map((g) => g.id));
  const customIds = new Set(remote.customStadiums.map((s) => s.id));
  return {
    version: 1,
    visits: { ...local.visits, ...remote.visits },
    games: [...remote.games, ...local.games.filter((g) => !gameIds.has(g.id))],
    customStadiums: [...remote.customStadiums, ...local.customStadiums.filter((s) => !customIds.has(s.id))],
    edits: { ...local.edits, ...remote.edits },
  };
}

const OWNER_KEY = 'stadium-dex:owner';
function localOwner() {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}
function setLocalOwner(id: string) {
  try {
    localStorage.setItem(OWNER_KEY, id);
  } catch {
    /* sem armazenamento local */
  }
}

// ─── sincronização ───
const emptyBody = (key: string) => (key.startsWith('visits-') ? { v: {} } : key === 'edits' ? { e: {} } : { items: [] });
const asSnaps = (m: Shards): Snap[] => [...m].map(([id, body]) => ({ id, data: () => body }));

export async function startCloud() {
  if (import.meta.env.MODE !== 'artifact') return;
  const claude = (window as unknown as { claude?: ClaudeRuntime }).claude;
  if (!claude?.use) return setStatus('off');

  const [db, user] = (await Promise.all([claude.use('db'), claude.use('user')])) as [DB | null, User | null];
  const uid = await user?.id().catch(() => null);
  if (!db || !user || !uid) return setStatus('off');
  userName = (await user.me().catch(() => null))?.name || '';

  const col = db.collection(`data/users/${uid}`);
  const remoteJson = new Map<string, string>(); // o que a conta tem, por documento
  let localJson = new Map<string, string>(); // o que o aparelho tem, por documento
  const dirty = new Set<string>(); // documentos mudados aqui e ainda não enviados
  let ready = false;
  let applyingRemote = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve();

  const jsonOf = (s: SaveData) => new Map([...toShards(s)].map(([k, b]) => [k, JSON.stringify(b)]));
  const apply = (s: SaveData) => {
    applyingRemote = true;
    actions.replaceAll(s);
    applyingRemote = false;
    localJson = jsonOf(getSave());
  };

  const push = () => {
    timer = undefined;
    chain = chain.then(async () => {
      if (!dirty.size) return setStatus('synced');
      setStatus('saving');
      try {
        for (const k of [...dirty]) {
          const body = toShards(getSave()).get(k) ?? emptyBody(k);
          const json = JSON.stringify(body);
          await col.doc(k).set(body); // um documento por vez
          remoteJson.set(k, json);
          // se mudou de novo enquanto enviava, continua marcado
          if (JSON.stringify(toShards(getSave()).get(k) ?? emptyBody(k)) === json) dirty.delete(k);
        }
        setStatus(dirty.size ? 'saving' : 'synced');
        if (dirty.size) schedule();
      } catch (e) {
        console.error('Falha ao salvar na conta', e);
        setStatus('error');
        setTimeout(schedule, 5000); // tenta de novo
      }
    });
  };
  function schedule() {
    if (!ready) return;
    clearTimeout(timer);
    timer = setTimeout(push, 600);
  }

  // cada mudança local marca só os documentos que mudaram
  localJson = jsonOf(getSave());
  subscribeSave(() => {
    const next = jsonOf(getSave());
    if (!applyingRemote) for (const k of new Set([...next.keys(), ...localJson.keys()])) if (next.get(k) !== localJson.get(k)) dirty.add(k);
    localJson = next;
    if (!applyingRemote && dirty.size) {
      setStatus('saving');
      schedule();
    }
  });

  const loadingTimer = setTimeout(() => !ready && setStatus('unreachable'), 10_000);

  col.onSnapshot(
    (snap) => {
      if (snap.metadata.hasPendingWrites) return; // eco das nossas próprias escritas
      if (!ready) {
        if (snap.metadata.fromCache) {
          // cópia em cache: só mostra; nada é gravado até a conta responder de verdade
          if (snap.docs.length) apply(fromDocs(snap.docs));
          return;
        }
        clearTimeout(loadingTimer);
        snap.docs.forEach((d) => remoteJson.set(d.id, JSON.stringify(d.data() ?? {})));
        // o que estava salvo só neste navegador entra na conta (se era desta mesma pessoa)
        const owner = localOwner();
        const local = !owner || owner === uid ? getSave() : sanitize({});
        setLocalOwner(uid);
        apply(union(fromDocs(snap.docs), local));
        for (const [k, json] of localJson) if (remoteJson.get(k) !== json && !(json === JSON.stringify(emptyBody(k)) && !remoteJson.has(k))) dirty.add(k);
        ready = true;
        push();
        return;
      }
      // mudança vinda de outro aparelho: documento a documento, o que foi mudado aqui e
      // ainda não foi enviado prevalece; o resto vem da conta
      snap.docs.forEach((d) => remoteJson.set(d.id, JSON.stringify(d.data() ?? {})));
      const mine = toShards(getSave());
      const merged: Shards = new Map(snap.docs.map((d) => [d.id, d.data() ?? {}]));
      for (const k of dirty) merged.set(k, mine.get(k) ?? emptyBody(k));
      const next = fromDocs(asSnaps(merged));
      if (JSON.stringify([...jsonOf(next)]) !== JSON.stringify([...localJson])) apply(next);
    },
    (e) => {
      console.error('Conexão com a conta encerrada', e);
      clearTimeout(loadingTimer);
      setStatus(e.code === 'revoked' ? 'off' : 'error');
    },
  );
}
