import { Fragment, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Chips, LoadMore, MiniBar, StickerGrid, usePageMemory } from '../components/AlbumParts';
import { Empty, Loading, PageHeader } from '../components/Layout';
import { continentFromSlug, normalize, useStadiums, type IndexedStadium } from '../lib/data';
import { flag, fmtInt } from '../lib/format';
import { useSave } from '../lib/store';

type Own = 'all' | 'owned' | 'missing';
type Sort = 'city' | 'capacity' | 'name' | 'opened';
const NO_CITY = 'Cidade não informada';
const prefs = { own: 'all' as Own, sort: 'city' as Sort };

export default function CountryPage() {
  const { continent: slug, country: rawCountry = '' } = useParams();
  const continent = continentFromSlug(slug);
  const country = decodeURIComponent(rawCountry);
  const { countries, loading } = useStadiums();
  const save = useSave();
  const [q, setQ] = useState('');
  const [own, setOwn] = useState<Own>(prefs.own);
  const [sort, setSort] = useState<Sort>(prefs.sort);
  Object.assign(prefs, { own, sort });
  const page = usePageMemory(!loading);

  const info = countries.find((c) => c.continent === continent && c.name === country);

  const filtered = useMemo(() => {
    if (!info) return [];
    const terms = normalize(q.trim()).split(/\s+/).filter(Boolean);
    const list = info.stadiums.filter(
      (s) => (own === 'all' || (own === 'owned') === !!save.visits[s.id]) && terms.every((t) => s.search.includes(t)),
    );
    if (sort === 'capacity') list.sort((a, b) => b.capacity - a.capacity);
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'pt'));
    if (sort === 'opened') list.sort((a, b) => (a.opened ?? 9999) - (b.opened ?? 9999));
    return list;
  }, [info, q, own, sort, save.visits]);

  // agrupado por cidade: cidades com mais estádios primeiro
  const groups = useMemo(() => {
    if (sort !== 'city') return null;
    const m = new Map<string, IndexedStadium[]>();
    for (const s of filtered) {
      const city = s.city || NO_CITY;
      if (!m.has(city)) m.set(city, []);
      m.get(city)!.push(s);
    }
    // cidades com mais estádios primeiro; os sem cidade conhecida ficam no fim
    return [...m].sort(
      (a, b) => Number(a[0] === NO_CITY) - Number(b[0] === NO_CITY) || b[1].length - a[1].length || a[0].localeCompare(b[0], 'pt'),
    );
  }, [filtered, sort]);

  if (loading) return <Loading />;
  if (!info)
    return (
      <>
        <PageHeader title="???" back />
        <div className="p-4">
          <Empty>País não encontrado.</Empty>
        </div>
      </>
    );

  const owned = info.stadiums.filter((s) => save.visits[s.id]).length;
  const total = info.stadiums.length;
  const seats = info.stadiums.reduce((a, s) => a + s.capacity, 0);

  // aplica o limite da rolagem infinita contando figurinhas, não grupos
  let budget = page.limit;
  const shownGroups =
    groups?.map(([city, list]) => {
      const take = list.slice(0, Math.max(0, budget));
      budget -= take.length;
      return [city, list, take] as const;
    }) ?? [];

  return (
    <div>
      <PageHeader
        title={
          <>
            {flag(info.code)} {country.toUpperCase()}
          </>
        }
        back
      />
      <div className="p-3 space-y-3">
        <div className="text-lg text-silver px-1 flex flex-wrap gap-x-2">
          <Link to="/" className="underline">
            Álbum
          </Link>
          ›
          <Link to=".." relative="path" className="underline">
            {continent}
          </Link>
          › <span className="text-paper">{country}</span>
        </div>
        <div className="px-panel p-3">
          <div className="flex justify-between items-end">
            <span className="text-2xl leading-none">
              {owned}
              <span className="text-silver">/{total} estádios</span>
            </span>
            <span className="text-lg text-silver">{fmtInt(seats)} lugares</span>
          </div>
          <MiniBar owned={owned} total={total} className="mt-2" />
          {owned === total && <p className="font-pixel text-[8px] text-gold mt-2">★ PAÍS COMPLETO ★</p>}
        </div>

        {total > 8 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar em ${country}…`} className="px-input" type="search" />}
        <Chips<Own>
          value={own}
          onChange={(v) => {
            setOwn(v);
            page.reset();
          }}
          options={[
            ['all', `TODAS ${total}`],
            ['owned', `TENHO ${owned}`],
            ['missing', `FALTAM ${total - owned}`],
          ]}
        />
        <Chips<Sort>
          value={sort}
          onChange={(v) => {
            setSort(v);
            page.reset();
          }}
          options={[
            ['city', 'POR CIDADE'],
            ['capacity', 'MAIORES'],
            ['name', 'A-Z'],
            ['opened', 'MAIS ANTIGOS'],
          ]}
        />

        {filtered.length === 0 ? (
          <Empty>{own === 'owned' ? 'Nenhuma figurinha colada aqui ainda.' : own === 'missing' ? 'Você já tem todas! ★' : 'Nada encontrado.'}</Empty>
        ) : groups ? (
          <div className="space-y-5">
            {shownGroups.map(([city, list, take]) =>
              take.length ? (
                <Fragment key={city}>
                  <section>
                    <h3 className="flex justify-between items-baseline font-pixel text-[9px] text-cyan mb-2 px-1 border-b-2 border-ink pb-1">
                      <span className="truncate">{city.toUpperCase()}</span>
                      <span className="text-slate shrink-0 ml-2">
                        {list.filter((s) => save.visits[s.id]).length}/{list.length}
                      </span>
                    </h3>
                    <StickerGrid list={take} />
                  </section>
                </Fragment>
              ) : null,
            )}
          </div>
        ) : (
          <StickerGrid list={filtered.slice(0, page.limit)} />
        )}
        {page.limit < filtered.length && <LoadMore onMore={page.more} />}
      </div>
    </div>
  );
}
