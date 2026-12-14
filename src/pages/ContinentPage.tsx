import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Chips, MiniBar, usePageMemory } from '../components/AlbumParts';
import { Empty, Loading, PageHeader } from '../components/Layout';
import { continentFromSlug, normalize, useStadiums } from '../lib/data';
import { flag, fmtInt } from '../lib/format';
import { useSave } from '../lib/store';
import { CONTINENT_STYLE } from '../lib/continents';

type Sort = 'az' | 'total' | 'mine';
const prefs = { sort: 'az' as Sort, onlyMine: false };

export default function ContinentPage() {
  const { continent: slug } = useParams();
  const continent = continentFromSlug(slug);
  const { countries, loading } = useStadiums();
  const save = useSave();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>(prefs.sort);
  const [onlyMine, setOnlyMine] = useState(prefs.onlyMine);
  Object.assign(prefs, { sort, onlyMine });
  usePageMemory(!loading);

  const list = useMemo(() => {
    const t = normalize(q.trim());
    const rows = countries
      .filter((c) => c.continent === continent && (!t || normalize(c.name).includes(t)))
      .map((c) => ({ ...c, owned: c.stadiums.filter((s) => save.visits[s.id]).length }))
      .filter((c) => !onlyMine || c.owned > 0);
    if (sort === 'total') rows.sort((a, b) => b.stadiums.length - a.stadiums.length);
    if (sort === 'mine') rows.sort((a, b) => b.owned - a.owned || b.owned / b.stadiums.length - a.owned / a.stadiums.length);
    return rows;
  }, [countries, continent, q, sort, onlyMine, save.visits]);

  if (!continent)
    return (
      <>
        <PageHeader title="???" back />
        <div className="p-4">
          <Empty>Continente não encontrado.</Empty>
        </div>
      </>
    );

  const st = CONTINENT_STYLE[continent];
  const all = countries.filter((c) => c.continent === continent);
  const total = all.reduce((a, c) => a + c.stadiums.length, 0);
  const owned = all.reduce((a, c) => a + c.stadiums.filter((s) => save.visits[s.id]).length, 0);

  return (
    <div>
      <PageHeader title={continent.toUpperCase()} back />
      {loading ? (
        <Loading />
      ) : (
        <div className="p-3 space-y-3">
          <div className="p-3" style={{ background: st.bg, color: st.fg, margin: 3 }}>
            <div className="flex justify-between items-end">
              <span className="text-2xl leading-none">
                {fmtInt(owned)}
                <span className="opacity-70">/{fmtInt(total)} estádios</span>
              </span>
              <span className="text-lg opacity-80">{all.length} países</span>
            </div>
            <MiniBar owned={owned} total={total} className="mt-2" />
          </div>

          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar país…" className="px-input" type="search" />
          <div className="flex items-center justify-between gap-2">
            <Chips<Sort>
              value={sort}
              onChange={setSort}
              options={[
                ['az', 'A-Z'],
                ['total', 'MAIS ESTÁDIOS'],
                ['mine', 'MEU PROGRESSO'],
              ]}
            />
          </div>
          <label className="flex items-center gap-2 text-lg text-silver px-1">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="accent-gold w-4 h-4" />
            só países onde já fui
          </label>

          {list.length === 0 ? (
            <Empty>{onlyMine ? 'Nenhum estádio colado neste continente ainda.' : 'Nenhum país encontrado.'}</Empty>
          ) : (
            <ul className="space-y-2">
              {list.map((c) => {
                const done = c.owned === c.stadiums.length;
                return (
                  <li key={c.name}>
                    <Link
                      to={encodeURIComponent(c.name)}
                      relative="path"
                      className="flex items-center gap-3 bg-ink px-3 py-2.5 active:bg-navy hover:bg-navy"
                      style={{ margin: 2, boxShadow: `0 -2px 0 0 ${done ? '#ffcd75' : '#1a1c2c'}, 0 2px 0 0 ${done ? '#ffcd75' : '#1a1c2c'}, -2px 0 0 0 ${done ? '#ffcd75' : '#1a1c2c'}, 2px 0 0 0 ${done ? '#ffcd75' : '#1a1c2c'}` }}
                    >
                      <span className="text-3xl leading-none">{flag(c.code)}</span>
                      <span className="flex-1 min-w-0">
                        <span className="flex justify-between gap-2">
                          <span className="truncate text-xl leading-tight">{c.name}</span>
                          <span className={`text-lg shrink-0 ${done ? 'text-gold' : c.owned ? 'text-lime' : 'text-slate'}`}>
                            {c.owned}/{c.stadiums.length}
                            {done && ' ★'}
                          </span>
                        </span>
                        <MiniBar owned={c.owned} total={c.stadiums.length} className="mt-1" />
                      </span>
                      <span className="text-slate font-pixel text-[10px]">▸</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
