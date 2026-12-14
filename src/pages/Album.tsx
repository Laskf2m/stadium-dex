import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadMore, MiniBar, StickerGrid, usePageMemory } from '../components/AlbumParts';
import { Empty, Loading } from '../components/Layout';
import { PixelIcon } from '../components/PixelIcon';
import { Sticker } from '../components/Sticker';
import { useCloud } from '../lib/cloud';
import { CONTINENT_STYLE } from '../lib/continents';
import { continentSlug, normalize, useStadiums } from '../lib/data';
import { flag, fmtInt } from '../lib/format';
import { searchStadiums } from '../lib/search';
import { useSave } from '../lib/store';
import { CONTINENTS } from '../lib/types';

let lastQuery = '';

export default function Album() {
  const { all, countries, loading, error } = useStadiums();
  const save = useSave();
  const cloud = useCloud();
  const [q, setQ] = useState(lastQuery);
  lastQuery = q;
  const page = usePageMemory(!loading);

  const owned = useMemo(() => all.filter((s) => save.visits[s.id]).length, [all, save.visits]);

  const perContinent = useMemo(
    () =>
      CONTINENTS.map((c) => {
        const list = all.filter((s) => s.continent === c);
        return {
          c,
          total: list.length,
          owned: list.filter((s) => save.visits[s.id]).length,
          countries: countries.filter((x) => x.continent === c).length,
        };
      }),
    [all, countries, save.visits],
  );

  const recent = useMemo(() => {
    const byId = new Map(all.map((s) => [s.id, s]));
    return Object.entries(save.visits)
      .sort((a, b) => b[1].stuckAt.localeCompare(a[1].stuckAt))
      .slice(0, 10)
      .map(([id]) => byId.get(id))
      .filter((s) => !!s);
  }, [save.visits, all]);

  const dq = useDeferredValue(q);
  const found = useMemo(() => (dq.trim() ? searchStadiums(all, dq) : null), [all, dq]);
  const results = found?.list ?? null;
  const exactCount = found?.approxFrom ?? 0;

  const countryHits = useMemo(() => {
    const t = normalize(q.trim());
    if (t.length < 2) return [];
    return countries.filter((c) => normalize(c.name).includes(t)).slice(0, 6);
  }, [countries, q]);

  if (error) return <div className="p-6">Erro: {error}</div>;
  const pct = all.length ? (owned / all.length) * 100 : 0;

  return (
    <div>
      <header className="safe-top px-4 pt-5 pb-3">
        <div className="flex items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src={`${import.meta.env.BASE_URL}icons/logo.svg`} alt="" width={48} height={48} className="w-12 h-12 [image-rendering:pixelated]" />
            <h1 className="text-[17px] leading-tight text-gold drop-shadow-[3px_3px_0_#b13e53]">
              STADIUM
              <br />
              DEX
            </h1>
          </div>
          <div className="text-right">
            <div className="font-pixel text-[10px] text-paper">
              {fmtInt(owned)}
              <span className="text-slate">/{fmtInt(all.length)}</span>
            </div>
            <div className="text-silver text-lg">figurinhas coladas</div>
            {cloud.status !== 'off' && (
              <Link
                to="/menu"
                className={`block text-base leading-none mt-0.5 ${cloud.status === 'synced' ? 'text-lime' : cloud.status === 'saving' || cloud.status === 'connecting' || cloud.status === 'signedOut' ? 'text-silver' : 'text-orange'}`}
              >
                {{ synced: '☁ salvo na conta', saving: '☁ salvando…', connecting: '☁ conectando…', unreachable: '☁ sem conexão', error: '☁ erro ao salvar', signedOut: '☁ entrar na conta' }[cloud.status]}
              </Link>
            )}
          </div>
        </div>
        <div className="px-bar mt-3">
          <i style={{ width: `${Math.max(pct, owned ? 0.8 : 0)}%` }} />
        </div>
      </header>

      <div className="sticky top-0 z-20 bg-night/95 backdrop-blur-sm border-b-4 border-ink px-3 py-2 safe-top">
        <label className="flex items-center gap-2 px-input !py-1.5">
          <PixelIcon name="search" className="w-4 h-4 text-slate shrink-0" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              page.reset();
            }}
            placeholder="Buscar estádio, cidade, time, país…"
            className="flex-1 bg-transparent outline-none placeholder:text-slate min-w-0"
            type="search"
            enterKeyHint="search"
          />
        </label>
      </div>

      {loading ? (
        <Loading text="ABRINDO ÁLBUM" />
      ) : results ? (
        <div className="px-3 pt-3">
          {countryHits.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-3">
              {countryHits.map((c) => (
                <Link key={c.continent + c.name} to={`/c/${continentSlug(c.continent)}/${encodeURIComponent(c.name)}`} className="px-chip !text-paper !text-[9px]">
                  {flag(c.code)} {c.name.toUpperCase()} ▸
                </Link>
              ))}
            </div>
          )}
          {exactCount > 0 && (
            <p className="text-silver text-lg mb-2 px-1">
              {fmtInt(exactCount)} {exactCount === 1 ? 'estádio' : 'estádios'}
            </p>
          )}
          {results.length ? (
            <>
              {exactCount > 0 && <StickerGrid list={results.slice(0, Math.min(exactCount, page.limit))} />}
              {page.limit < exactCount && <LoadMore onMore={page.more} />}
              {results.length > exactCount && (
                <>
                  <h2 className={`text-[9px] text-gold mb-2 px-1 ${exactCount ? 'mt-5' : ''}`}>
                    {exactCount ? 'TALVEZ VOCÊ QUIS DIZER' : 'MAIS PARECIDOS COM O QUE VOCÊ DIGITOU'}
                  </h2>
                  <StickerGrid list={results.slice(exactCount)} />
                </>
              )}
            </>
          ) : (
            <Empty>
              Nenhum estádio encontrado.
              <br />
              <Link to="/novo-estadio" className="px-btn-gold mt-4">
                + ADICIONAR MANUALMENTE
              </Link>
            </Empty>
          )}
        </div>
      ) : (
        <div className="p-3 space-y-6">
          <section>
            <h2 className="text-[9px] text-gold mb-3 px-1">ESCOLHA O CONTINENTE</h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {perContinent.map(({ c, total, owned: o, countries: n }) => {
                const st = CONTINENT_STYLE[c];
                return (
                  <Link
                    key={c}
                    to={`/c/${continentSlug(c)}`}
                    className="block relative overflow-hidden active:translate-y-[2px]"
                    style={{
                      background: st.bg,
                      color: st.fg,
                      margin: 3,
                      boxShadow: '0 -3px 0 0 #1a1c2c, 0 3px 0 0 #1a1c2c, -3px 0 0 0 #1a1c2c, 3px 0 0 0 #1a1c2c, 5px 6px 0 0 rgba(0,0,0,.45)',
                    }}
                  >
                    <span aria-hidden className="absolute right-2 top-[50px] font-pixel text-[22px] opacity-20 leading-none select-none">{st.tag}</span>
                    <div className="p-3 relative">
                      <div className="font-pixel text-[9px] leading-relaxed min-h-[2.6em]">{c.toUpperCase()}</div>
                      <div className="text-2xl leading-none mt-2">
                        {fmtInt(o)}
                        <span className="opacity-70">/{fmtInt(total)}</span>
                      </div>
                      <div className="text-lg leading-tight opacity-80">{n} países</div>
                      <MiniBar owned={o} total={total} className="mt-2" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {recent.length > 0 && (
            <section>
              <h2 className="text-[9px] text-gold mb-2 px-1">ÚLTIMAS COLADAS</h2>
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 pb-2 snap-x">
                {recent.map((s) => (
                  <div key={s.id} className="w-[30%] min-w-[110px] max-w-[150px] shrink-0 snap-start">
                    <Sticker s={s} owned />
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="text-center pb-4 space-y-3">
            <p className="text-slate">Não achou algum estádio?</p>
            <Link to="/novo-estadio" className="px-btn-ghost">
              + ADICIONAR ESTÁDIO
            </Link>
          </section>
        </div>
      )}
    </div>
  );
}
