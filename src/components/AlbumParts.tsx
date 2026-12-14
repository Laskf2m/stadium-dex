import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { IndexedStadium } from '../lib/data';
import { useSave } from '../lib/store';
import { Sticker } from './Sticker';

const PAGE = 48;

// rolagem e quantidade carregada sobrevivem à navegação (voltar cai no mesmo lugar)
const memory = new Map<string, { y: number; limit: number }>();

export function usePageMemory(ready: boolean) {
  const { pathname } = useLocation();
  const saved = memory.get(pathname);
  const [limit, setLimit] = useState(saved?.limit ?? PAGE);
  const limitRef = useRef(limit);
  limitRef.current = limit;

  useLayoutEffect(() => {
    if (ready && saved?.y) window.scrollTo(0, saved.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // layout effect: a limpeza roda antes de a página sair do DOM, quando a rolagem ainda é a verdadeira
  useLayoutEffect(() => {
    const save = () => memory.set(pathname, { y: window.scrollY, limit: limitRef.current });
    window.addEventListener('scroll', save, { passive: true });
    return () => {
      save();
      window.removeEventListener('scroll', save);
    };
  }, [pathname]);

  const reset = () => {
    setLimit(PAGE);
    window.scrollTo(0, 0);
  };
  return { limit, more: () => setLimit((l) => l + PAGE), reset };
}

export function useGamesBy() {
  const { games } = useSave();
  return useMemo(() => {
    const m = new Map<string, number>();
    games.forEach((g) => m.set(g.stadiumId, (m.get(g.stadiumId) ?? 0) + 1));
    return m;
  }, [games]);
}

/** Avisa quando o fim da lista se aproxima. */
export function LoadMore({ onMore }: { onMore: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onMore);
  cb.current = onMore;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && cb.current(), { rootMargin: '800px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className="h-8" />;
}

export function StickerGrid({ list }: { list: IndexedStadium[] }) {
  const save = useSave();
  const gamesBy = useGamesBy();
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
      {list.map((s) => (
        <Sticker key={s.id} s={s} owned={!!save.visits[s.id]} games={gamesBy.get(s.id)} />
      ))}
    </div>
  );
}

export function MiniBar({ owned, total, className = '' }: { owned: number; total: number; className?: string }) {
  const pct = total ? (owned / total) * 100 : 0;
  return (
    <div className={`h-2 bg-night relative ${className}`}>
      <div className={`h-full ${owned === total && total > 0 ? 'bg-gold' : 'bg-grass'}`} style={{ width: `${Math.max(pct, owned ? 3 : 0)}%` }} />
    </div>
  );
}

export function Chips<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, ReactNode][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto no-scrollbar -mx-1 px-1">
      {options.map(([v, label]) => (
        <button key={v} className="px-chip" data-on={value === v} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}
