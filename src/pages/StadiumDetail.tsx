import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GameCard } from '../components/GameCard';
import { ask } from '../components/Dialog';
import { Empty, Loading, PageHeader } from '../components/Layout';
import { PixelStadium } from '../components/PixelStadium';
import { rarityHex } from '../components/Sticker';
import { countryPath, useStadiums } from '../lib/data';
import { flag, fmtDate, fmtInt, fmtNo, rarity, today } from '../lib/format';
import { actions, useSave } from '../lib/store';
import type { StadiumEdit } from '../lib/types';

const THIS_YEAR = new Date().getFullYear();

export default function StadiumDetail() {
  const { id = '' } = useParams();
  const { byId, loading } = useStadiums();
  const save = useSave();
  const nav = useNavigate();
  const [justStuck, setJustStuck] = useState(false);
  const [editing, setEditing] = useState(false);

  const s = byId.get(id);
  if (loading) return <Loading />;
  if (!s)
    return (
      <>
        <PageHeader title="???" back />
        <div className="p-4">
          <Empty>Estádio não encontrado.</Empty>
        </div>
      </>
    );

  const visit = save.visits[s.id];
  const owned = !!visit;
  const r = rarity(s.capacity);
  const games = save.games.filter((g) => g.stadiumId === s.id).sort((a, b) => b.date.localeCompare(a.date));
  const hasCoords = s.lat != null && s.lng != null;

  const stick = () => {
    actions.stick(s.id);
    setJustStuck(true);
    try {
      navigator.vibrate?.(30);
    } catch {
      /* sem vibração */
    }
  };
  const unstick = async () => {
    const msg = games.length
      ? `Descolar a figurinha? Os ${games.length} jogo(s) registrados aqui continuam salvos.`
      : 'Descolar esta figurinha?';
    if (await ask(msg, { ok: 'DESCOLAR', danger: true })) actions.unstick(s.id);
  };

  const future = !!s.opened && s.opened > THIS_YEAR;
  return (
    <div>
      <PageHeader title={fmtNo(s.no)} back right={<span className={`font-pixel text-[8px] ${r.color}`}>{r.label}</span>} />

      <div className="p-4 space-y-5">
        <div className="text-lg text-silver max-w-sm mx-auto flex flex-wrap gap-x-2">
          <Link to="/" className="underline">
            Álbum
          </Link>
          ›
          <Link to={countryPath(s).split('/').slice(0, 3).join('/')} className="underline">
            {s.continent}
          </Link>
          ›
          <Link to={countryPath(s)} className="underline">
            {flag(s.countryCode)} {s.country}
          </Link>
        </div>
        {/* figurinha grande */}
        <div className="mx-auto max-w-sm">
          <div
            key={owned ? 'on' : 'off'}
            className={`p-3 ${owned ? 'bg-paper text-night' : 'bg-ink text-silver'} ${justStuck ? 'anim-stick' : ''}`}
            style={{
              boxShadow: `0 -4px 0 0 ${owned ? rarityHex(s.capacity) : '#566c86'}, 0 4px 0 0 ${owned ? rarityHex(s.capacity) : '#566c86'}, -4px 0 0 0 ${owned ? rarityHex(s.capacity) : '#566c86'}, 4px 0 0 0 ${owned ? rarityHex(s.capacity) : '#566c86'}, 8px 10px 0 0 rgba(0,0,0,.5)`,
              margin: 4,
            }}
          >
            <div className="flex justify-between font-pixel text-[9px] mb-2">
              <span>{fmtNo(s.no)}</span>
              <span>{'★'.repeat(r.stars)}</span>
            </div>
            <div className="outline outline-4 outline-night">
              <PixelStadium id={s.id} capacity={s.capacity} locked={!owned} />
            </div>
            <h2 className="mt-3 text-[12px] leading-relaxed">{s.name}</h2>
            {s.aka && s.aka.length > 0 && <div className="text-lg opacity-70 leading-tight">aka {s.aka.slice(0, 2).join(' · ')}</div>}
            <div className="text-xl mt-1">
              {flag(s.countryCode)} {[s.city, s.country].filter(Boolean).join(', ')}
            </div>
          </div>
        </div>

        {/* ação principal */}
        <div className="max-w-sm mx-auto">
          {owned ? (
            <div className="px-panel p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-pixel text-[9px] text-lime">✔ FIGURINHA COLADA</span>
                <button onClick={unstick} className="text-slate underline text-lg">
                  descolar
                </button>
              </div>
              <label className="block">
                <span className="px-label">Primeira visita</span>
                <input
                  type="date"
                  max={today()}
                  value={visit.date ?? ''}
                  onChange={(e) => actions.stick(s.id, { date: e.target.value || undefined })}
                  className="px-input"
                />
              </label>
              <label className="block">
                <span className="px-label">Anotações</span>
                <textarea
                  defaultValue={visit.note ?? ''}
                  onBlur={(e) => actions.stick(s.id, { note: e.target.value.trim() || undefined })}
                  placeholder="Tour, setor onde sentou, com quem foi…"
                  rows={2}
                  className="px-input resize-none"
                />
              </label>
            </div>
          ) : (
            <button onClick={stick} className="px-btn-gold w-full !py-4 !text-[11px]">
              ★ COLAR FIGURINHA ★
            </button>
          )}
          {justStuck && owned && (
            <p className="text-center text-gold mt-2 text-xl">Boa! Mais um estádio na coleção.</p>
          )}
        </div>

        {/* ficha técnica */}
        <section className="px-panel p-3 max-w-sm mx-auto">
          <h3 className="text-[9px] text-gold mb-2">FICHA TÉCNICA</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xl">
            <dt className="text-silver">Capacidade</dt>
            <dd>
              {fmtInt(s.capacity)} lugares
              <span className="block text-base text-slate leading-tight">
                {s.edited?.includes('capacity') ? 'corrigida por você' : s.capSrc === 'wp' ? 'fonte: Wikipedia' : s.capSrc === 'wd' ? 'fonte: Wikidata' : ''}
              </span>
            </dd>
            <dt className="text-silver">Inauguração</dt>
            <dd>
              {s.opened ?? '—'}
              {future && <span className="text-orange"> (previsto, em construção)</span>}
            </dd>
            {!future && (s.renovation || s.works) && (
              <>
                <dt className="text-silver">Reforma</dt>
                <dd>
                  {s.works && <span className="bg-orange text-night font-pixel text-[7px] px-1.5 py-0.5 mr-2 align-middle">EM OBRAS</span>}
                  {s.renovation && <>última: {s.renovation}</>}
                </dd>
              </>
            )}
            <dt className="text-silver">Continente</dt>
            <dd>{s.continent}</dd>
            {s.teams.length > 0 && (
              <>
                <dt className="text-silver">Mandantes</dt>
                <dd className="leading-tight">{s.teams.join(', ')}</dd>
              </>
            )}
          </dl>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-lg">
            {hasCoords && (
              <a
                className="text-sky underline"
                target="_blank"
                rel="noreferrer"
                href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=16/${s.lat}/${s.lng}`}
              >
                ver no mapa ↗
              </a>
            )}
            {!s.custom && (
              <a className="text-sky underline" target="_blank" rel="noreferrer" href={`https://www.wikidata.org/wiki/${s.id}`}>
                wikidata ↗
              </a>
            )}
          </div>
          <button className="mt-3 text-gold underline text-lg block" onClick={() => setEditing((v) => !v)}>
            ✎ {editing ? 'fechar correção' : 'corrigir dados deste estádio'}
          </button>
          {editing && <EditForm key={s.id} id={s.id} current={{ name: s.name, city: s.city, capacity: s.capacity, opened: s.opened }} edited={s.edited} onDone={() => setEditing(false)} />}
          {s.custom && (
            <button
              className="mt-3 text-brick underline text-lg"
              onClick={async () => {
                if (await ask('Apagar este estádio manual? Visitas e jogos dele também serão apagados.', { ok: 'APAGAR', danger: true })) {
                  actions.deleteCustomStadium(s.id);
                  nav('/', { replace: true });
                }
              }}
            >
              apagar estádio manual
            </button>
          )}
        </section>

        {/* jogos */}
        <section className="max-w-sm mx-auto">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[9px] text-gold">JOGOS AQUI ({games.length})</h3>
            <Link to={`/jogo/novo?estadio=${s.id}`} className="px-btn-green !text-[8px] !py-2">
              + JOGO
            </Link>
          </div>
          {games.length === 0 ? (
            <Empty>Nenhum jogo registrado neste estádio ainda.</Empty>
          ) : (
            <div className="space-y-3">
              {games.map((g) => (
                <GameCard key={g.id} game={g} hideStadium />
              ))}
            </div>
          )}
          {visit?.date && (
            <p className="text-slate text-lg mt-3 text-center">Primeira visita em {fmtDate(visit.date)}</p>
          )}
        </section>
      </div>
    </div>
  );
}

function EditForm({
  id,
  current,
  edited,
  onDone,
}: {
  id: string;
  current: Required<Pick<StadiumEdit, 'name' | 'city' | 'capacity'>> & { opened: number | null };
  edited?: (keyof StadiumEdit)[];
  onDone: () => void;
}) {
  const [name, setName] = useState(current.name);
  const [city, setCity] = useState(current.city);
  const [capacity, setCapacity] = useState(String(current.capacity));
  const [opened, setOpened] = useState(current.opened ? String(current.opened) : '');
  const save = () => {
    actions.editStadium(id, {
      name: name.trim() && name.trim() !== current.name ? name.trim() : edited?.includes('name') ? name.trim() || undefined : undefined,
      city: city.trim() !== current.city ? city.trim() : edited?.includes('city') ? city.trim() : undefined,
      capacity: Number(capacity) && Number(capacity) !== current.capacity ? Number(capacity) : edited?.includes('capacity') ? Number(capacity) || undefined : undefined,
      opened: opened && Number(opened) !== current.opened ? Number(opened) : edited?.includes('opened') ? Number(opened) || undefined : undefined,
    });
    onDone();
  };
  return (
    <div className="mt-3 bg-night p-3 space-y-3">
      <p className="text-lg text-silver leading-tight">Ajuste o que estiver errado ou desatualizado. A correção vale só para o seu álbum.</p>
      <label className="block">
        <span className="px-label">Nome</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className="px-input" />
      </label>
      <label className="block">
        <span className="px-label">Cidade</span>
        <input value={city} onChange={(e) => setCity(e.target.value)} className="px-input" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="px-label">Capacidade</span>
          <input inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value.replace(/\D/g, ''))} className="px-input" />
        </label>
        <label className="block">
          <span className="px-label">Inauguração</span>
          <input inputMode="numeric" maxLength={4} value={opened} onChange={(e) => setOpened(e.target.value.replace(/\D/g, ''))} className="px-input" />
        </label>
      </div>
      <div className="flex gap-2">
        {edited && edited.length > 0 && (
          <button
            className="px-btn-ghost !text-[8px]"
            onClick={() => {
              actions.editStadium(id, { name: undefined, city: undefined, capacity: undefined, opened: undefined });
              onDone();
            }}
          >
            DESFAZER
          </button>
        )}
        <button className="px-btn-gold flex-1" onClick={save}>
          SALVAR CORREÇÃO
        </button>
      </div>
    </div>
  );
}
