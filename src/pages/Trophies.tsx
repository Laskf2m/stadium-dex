import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Loading, PageHeader } from '../components/Layout';
import { CATEGORIES, computeAchievements, type Achievement, type Category } from '../lib/achievements';
import { useStadiums } from '../lib/data';
import { flag, fmtInt } from '../lib/format';
import { useSave } from '../lib/store';
import { CONTINENTS } from '../lib/types';

export default function Trophies() {
  const { all, byId, loading } = useStadiums();
  const save = useSave();
  const [cat, setCat] = useState<Category | 'TODAS'>('TODAS');
  const [hideDone, setHideDone] = useState(false);

  const achievements = useMemo(() => computeAchievements(save, byId, all), [save, byId, all]);
  const perContinent = useMemo(
    () =>
      CONTINENTS.map((c) => {
        const list = all.filter((s) => s.continent === c);
        return { c, total: list.length, owned: list.filter((s) => save.visits[s.id]).length };
      }),
    [all, save.visits],
  );
  const perCountry = useMemo(() => {
    const m = new Map<string, { code: string; total: number; owned: number }>();
    all.forEach((s) => {
      const e = m.get(s.country) ?? { code: s.countryCode, total: 0, owned: 0 };
      e.total++;
      if (save.visits[s.id]) e.owned++;
      m.set(s.country, e);
    });
    return [...m].filter(([, e]) => e.owned > 0).sort((a, b) => b[1].owned - a[1].owned || a[0].localeCompare(b[0]));
  }, [all, save.visits]);

  const top = useMemo(() => {
    const visited = Object.keys(save.visits)
      .map((id) => byId.get(id))
      .filter((s) => !!s);
    const biggest = [...visited].sort((a, b) => b.capacity - a.capacity)[0];
    const oldest = [...visited].filter((s) => s.opened).sort((a, b) => a.opened! - b.opened!)[0];
    return { biggest, oldest, crowd: visited.reduce((a, s) => a + s.capacity, 0) };
  }, [save.visits, byId]);

  if (loading) return <Loading />;
  const done = achievements.filter((a) => a.done).length;

  return (
    <div>
      <PageHeader title="TROFÉUS" />
      <div className="p-4 space-y-6">
        <section className="px-panel p-3">
          <h2 className="text-[9px] text-gold mb-3">PROGRESSO POR CONTINENTE</h2>
          <div className="space-y-3">
            {perContinent.map(({ c, total, owned }) => (
              <div key={c}>
                <div className="flex justify-between text-lg">
                  <span>{c}</span>
                  <span className="text-silver">
                    {owned}/{fmtInt(total)}
                  </span>
                </div>
                <div className="px-bar !h-3">
                  <i style={{ width: `${total ? Math.max((owned / total) * 100, owned ? 1.5 : 0) : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {(top.biggest || top.oldest) && (
          <section className="grid grid-cols-3 gap-2 text-center">
            <Stat label="MAIOR" value={top.biggest ? fmtInt(top.biggest.capacity) : '—'} sub={top.biggest?.name} to={top.biggest && `/estadio/${top.biggest.id}`} />
            <Stat label="MAIS ANTIGO" value={top.oldest?.opened ?? '—'} sub={top.oldest?.name} to={top.oldest && `/estadio/${top.oldest.id}`} />
            <Stat label="LUGARES" value={top.crowd >= 1e6 ? (top.crowd / 1e6).toFixed(1) + 'M' : fmtInt(top.crowd)} sub="somados" />
          </section>
        )}

        <section>
          <h2 className="text-[9px] text-gold mb-2">
            CONQUISTAS {done}/{achievements.length}
          </h2>
          <div className="px-bar !h-3 mb-3">
            <i style={{ width: `${(done / achievements.length) * 100}%` }} />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
            <Chip on={cat === 'TODAS'} onClick={() => setCat('TODAS')}>
              TODAS
            </Chip>
            {CATEGORIES.map((c) => (
              <Chip key={c} on={cat === c} onClick={() => setCat(c)}>
                {c}
              </Chip>
            ))}
          </div>
          <label className="flex items-center gap-2 text-lg text-silver mb-3">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="accent-[#ffcd75] w-4 h-4" />
            esconder as que já ganhei
          </label>
          <div className="space-y-5">
            {CATEGORIES.filter((c) => cat === 'TODAS' || cat === c).map((c) => {
              const list = achievements.filter((a) => a.cat === c);
              const shown = hideDone ? list.filter((a) => !a.done) : list;
              const got = list.filter((a) => a.done).length;
              return (
                <div key={c}>
                  <h3 className="flex justify-between items-baseline font-pixel text-[8px] text-cyan mb-2 border-b-2 border-ink pb-1">
                    <span>{c}</span>
                    <span className={got === list.length ? 'text-lime' : 'text-silver'}>
                      {got}/{list.length}
                    </span>
                  </h3>
                  {shown.length === 0 ? (
                    <p className="text-lg text-lime">Todas desta categoria conquistadas!</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {shown.map((a) => (
                        <Card key={a.id} a={a} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {perCountry.length > 0 && (
          <section className="px-panel p-3">
            <h2 className="text-[9px] text-gold mb-3">PAÍSES ({perCountry.length})</h2>
            <ul className="space-y-1 text-xl">
              {perCountry.map(([name, e]) => (
                <li key={name} className="flex justify-between gap-2">
                  <span className="truncate">
                    {flag(e.code)} {name}
                  </span>
                  <span className={e.owned === e.total ? 'text-gold' : 'text-silver'}>
                    {e.owned}/{e.total}
                    {e.owned === e.total && ' ★'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, sub, to }: { label: string; value: string | number; sub?: string; to?: string }) {
  const inner = (
    <>
      <div className="font-pixel text-[10px] text-cyan">{value}</div>
      <div className="font-pixel text-[6px] text-silver mt-1">{label}</div>
      {sub && <div className="text-base text-slate leading-tight mt-1 line-clamp-2">{sub}</div>}
    </>
  );
  return to ? (
    <Link to={to} className="px-panel p-2 block">
      {inner}
    </Link>
  ) : (
    <div className="px-panel p-2">{inner}</div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="px-chip shrink-0" data-on={on} onClick={onClick}>
      {children}
    </button>
  );
}

function Card({ a }: { a: Achievement }) {
  const [cur, max] = a.progress;
  return (
    <div className={`px-panel p-3 ${a.done ? '' : 'opacity-60'}`} style={a.done ? { ['--b' as string]: '#ffcd75' } : undefined}>
      <div className={`text-3xl ${a.done ? '' : 'grayscale'}`}>{a.icon}</div>
      <div className={`font-pixel text-[8px] mt-2 leading-relaxed ${a.done ? 'text-gold' : 'text-silver'}`}>{a.title}</div>
      <div className="text-lg leading-tight text-silver mt-1">{a.desc}</div>
      {!a.done && max > 1 && (
        <div className="mt-2">
          <div className="px-bar !h-2">
            <i style={{ width: `${(Math.min(cur, max) / max) * 100}%` }} />
          </div>
          <div className="text-base text-slate text-right">
            {fmtInt(Math.min(cur, max))}/{fmtInt(max)}
          </div>
        </div>
      )}
    </div>
  );
}
