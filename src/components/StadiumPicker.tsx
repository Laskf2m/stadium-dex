import { useMemo, useState } from 'react';
import { type IndexedStadium } from '../lib/data';
import { flag, fmtInt } from '../lib/format';
import { searchStadiums } from '../lib/search';

export function StadiumPicker({
  all,
  value,
  onChange,
  visited,
}: {
  all: IndexedStadium[];
  value?: IndexedStadium;
  onChange: (s: IndexedStadium | undefined) => void;
  visited: Record<string, unknown>;
}) {
  const [q, setQ] = useState('');
  const results = useMemo(() => {
    if (!q.trim()) {
      // sem busca: sugere os já visitados
      return { list: all.filter((s) => visited[s.id]).slice(0, 8), approxFrom: 8 };
    }
    const { list, approxFrom } = searchStadiums(all, q, { approxWhenFewer: 8, approxMax: 8 });
    // entre os que batem certinho, os já visitados primeiro
    const exact = list
      .slice(0, approxFrom)
      .sort((a, b) => Number(!!visited[b.id]) - Number(!!visited[a.id]) || b.capacity - a.capacity)
      .slice(0, 8);
    return { list: [...exact, ...list.slice(approxFrom, approxFrom + Math.max(3, 8 - exact.length))], approxFrom: exact.length };
  }, [q, all, visited]);

  if (value)
    return (
      <div className="px-panel p-3 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-xl leading-tight">{value.name}</div>
          <div className="text-silver text-lg truncate">
            {flag(value.countryCode)} {value.city || value.country}
          </div>
        </div>
        <button type="button" onClick={() => onChange(undefined)} className="text-gold underline text-lg">
          trocar
        </button>
      </div>
    );

  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar estádio…"
        className="px-input"
        type="search"
        autoFocus
      />
      <ul className="mt-2 space-y-1">
        {results.list.map((s, i) => (
          <li key={s.id}>
            {i === results.approxFrom && q.trim() && (
              <div className="font-pixel text-[7px] text-gold px-1 pt-2 pb-1">{i ? 'OU SERÁ QUE É…' : 'MAIS PARECIDOS:'}</div>
            )}
            <button
              type="button"
              onClick={() => onChange(s)}
              className="w-full text-left bg-ink px-3 py-2 hover:bg-navy active:bg-navy flex items-center gap-2"
            >
              <span className="flex-1 min-w-0">
                <span className="block leading-tight truncate">{s.name}</span>
                <span className="block text-silver text-lg truncate">
                  {flag(s.countryCode)} {s.city || s.country} · {fmtInt(s.capacity)}
                </span>
              </span>
              {!!visited[s.id] && <span className="text-lime font-pixel text-[8px]">✔</span>}
            </button>
          </li>
        ))}
        {!results.list.length && q && <li className="text-slate px-2">Nada encontrado.</li>}
      </ul>
    </div>
  );
}
