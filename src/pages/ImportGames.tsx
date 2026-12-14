import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loading, PageHeader } from '../components/Layout';
import { StadiumPicker } from '../components/StadiumPicker';
import { normalize, useStadiums, type IndexedStadium } from '../lib/data';
import { fmtDate } from '../lib/format';
import { compLabel, matchYears, type Match } from '../lib/matches';
import { findMatches, guessStadium, isConfident, parseList, type Candidate, type Entry } from '../lib/reader';
import { actions, useSave } from '../lib/store';
import type { Game } from '../lib/types';

interface Row {
  key: number;
  entry: Entry;
  candidates: Candidate[];
  /** índice do candidato escolhido; -1 = usar o que a pessoa escreveu */
  pick: number;
  confident: boolean;
  include: boolean;
  duplicate: boolean;
  stadiumId?: string;
  changingStadium: boolean;
  // modo "usar o que escrevi"
  date: string;
  /** data ainda não informada (só o ano veio da lista) */
  dateAuto: boolean;
  home: string;
  away: string;
  hs: string;
  as: string;
  competition: string;
}

const EXAMPLE = `2025: São Paulo x Corinthians 3x1 ✅ (Morumbi) / Flamengo x Inter 1x1 (Maracanã)
2026: Final da Champions: PSG x Arsenal 1x1 (p. PSG) (Puskás Aréna)`;

/** placar e times na ordem em que a pessoa escreveu */
function oriented(c: Candidate) {
  const m = c.match;
  return c.swapped ? { home: m.away, away: m.home, hs: m.as, as: m.hs } : { home: m.home, away: m.away, hs: m.hs, as: m.as };
}

function penNote(m: Match) {
  const parts = [];
  if (m.aet) parts.push('prorrogação');
  if (/^\d+-\d+$/.test(m.pen)) parts.push(`pênaltis ${m.pen.replace('-', 'x')}`);
  else if (m.pen === 'V-') parts.push(`${m.home} venceu nos pênaltis`);
  else if (m.pen === '-V') parts.push(`${m.away} venceu nos pênaltis`);
  return parts.join(', ');
}

const teamKey = (a: string, b: string) => [normalize(a).split(/\W+/)[0], normalize(b).split(/\W+/)[0]].sort().join('|');

export default function ImportGames() {
  const save = useSave();
  const nav = useNavigate();
  const { all, byId, loading } = useStadiums();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    matchYears().then((y) => setTotal(Object.values(y).reduce((a, b) => a + b, 0)));
  }, []);

  const existing = useMemo(() => new Set(save.games.map((g) => `${g.date}|${teamKey(g.home, g.away)}`)), [save.games]);

  /** campos que dependem do jogo escolhido */
  const fromPick = (r: Row, pick: number): Row => {
    const c = r.candidates[pick];
    const y = r.entry.year ?? new Date().getFullYear();
    if (!c) {
      const st = guessStadium(all, r.entry);
      return { ...r, pick: -1, stadiumId: r.stadiumId ?? st?.id, date: r.date || `${y}-01-01`, dateAuto: !r.date || r.dateAuto, duplicate: false };
    }
    const o = oriented(c);
    const st = guessStadium(all, r.entry, c.match);
    const date = c.match.date;
    return {
      ...r,
      pick,
      stadiumId: st?.id ?? r.stadiumId,
      date,
      duplicate: existing.has(`${date}|${teamKey(o.home, o.away)}`),
    };
  };

  async function read() {
    setBusy(true);
    try {
      const entries = parseList(text);
      const out: Row[] = [];
      for (const [i, entry] of entries.entries()) {
        const candidates = await findMatches(entry);
        const confident = isConfident(candidates[0], entry);
        let r: Row = {
          key: i,
          entry,
          candidates,
          pick: -1,
          confident,
          include: true,
          duplicate: false,
          changingStadium: false,
          date: '',
          dateAuto: true,
          home: entry.home,
          away: entry.away,
          hs: entry.hs != null ? String(entry.hs) : '',
          as: entry.as != null ? String(entry.as) : '',
          competition: entry.label ?? '',
        };
        r = fromPick(r, confident ? 0 : -1);
        r.include = !r.duplicate;
        out.push(r);
      }
      setRows(out);
    } finally {
      setBusy(false);
    }
  }

  const update = (key: number, patch: Partial<Row> | ((r: Row) => Row)) =>
    setRows((rs) => rs!.map((r) => (r.key === key ? (typeof patch === 'function' ? patch(r) : { ...r, ...patch }) : r)));

  /** jogo final de cada linha */
  const toGame = (r: Row): Omit<Game, 'id' | 'createdAt'> | null => {
    if (!r.stadiumId) return null;
    const c = r.candidates[r.pick];
    let g: Omit<Game, 'id' | 'createdAt'>;
    if (c) {
      const o = oriented(c);
      g = { stadiumId: r.stadiumId, date: c.match.date, home: o.home, away: o.away, homeScore: o.hs, awayScore: o.as, competition: compLabel(c.match), note: penNote(c.match) || undefined };
    } else {
      if (r.dateAuto || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !r.home.trim() || !r.away.trim()) return null;
      const n = (v: string) => (v.trim() === '' ? null : Number(v));
      g = { stadiumId: r.stadiumId, date: r.date, home: r.home.trim(), away: r.away.trim(), homeScore: n(r.hs), awayScore: n(r.as), competition: r.competition.trim() || undefined };
    }
    // ✅ = torci pra quem ganhou, ❌ = pra quem perdeu
    const { homeScore: h, awayScore: a } = g;
    if (r.entry.mood && h != null && a != null && h !== a) {
      const homeWon = h > a;
      g.supported = (r.entry.mood === 'win') === homeWon ? 'home' : 'away';
    }
    return g;
  };

  const ready = (rows ?? []).filter((r) => r.include).map(toGame);
  const valid = ready.filter((g): g is NonNullable<typeof g> => !!g);
  const missing = ready.length - valid.length;

  function saveAll() {
    actions.addGames(valid);
    nav('/jogos');
  }

  if (loading) return <Loading />;

  return (
    <div className="pb-28">
      <PageHeader title="LER LISTA DE JOGOS" back />
      <div className="p-4 space-y-4">
        {!rows ? (
          <>
            <p className="text-silver text-lg leading-snug">
              Escreva ou cole os jogos que você foi, do jeito que lembrar. O app procura cada um entre{' '}
              <b className="text-paper">{total ? total.toLocaleString('pt-BR') : 'milhares de'} partidas reais</b> (ligas, Champions, Libertadores,
              Copa, seleções…) e já acha a data, a competição e o estádio. Funciona sem internet.
            </p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={EXAMPLE}
              rows={9}
              className="px-input !text-lg leading-snug"
            />
            <ul className="text-slate text-lg leading-snug list-disc pl-5">
              <li>Um jogo por linha ou separados por “ / ”.</li>
              <li>Um ano no começo da linha vale para os jogos dela.</li>
              <li>Opcional: placar, estádio entre parênteses, “(p. PSG)” para pênaltis, ✅/❌ para vitória/derrota do seu time.</li>
            </ul>
            <button onClick={read} disabled={!text.trim() || busy} className="px-btn-gold w-full disabled:opacity-50">
              {busy ? 'PROCURANDO…' : 'LER JOGOS'}
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <p className="text-silver text-lg">
                {rows.length} jogo(s) lido(s) · {rows.filter((r) => r.confident).length} achado(s) na base
              </p>
              <button onClick={() => setRows(null)} className="text-gold underline text-lg">
                editar texto
              </button>
            </div>
            {!rows.length && <p className="text-silver text-lg">Não reconheci nenhum jogo. Escreva no formato “Time x Time 2x1”.</p>}
            {rows.map((r) => (
              <RowCard key={r.key} r={r} all={all} stadium={r.stadiumId ? byId.get(r.stadiumId) : undefined} visited={save.visits} update={(p) => update(r.key, p)} fromPick={fromPick} />
            ))}
          </>
        )}
      </div>

      {rows && rows.length > 0 && (
        <div className="fixed bottom-16 inset-x-0 z-30 px-4 pb-3 pt-2 bg-night/95 border-t-4 border-ink safe-bottom">
          {missing > 0 && <p className="text-gold text-lg mb-1">{missing} marcado(s) ainda sem data ou estádio: complete ou desmarque.</p>}
          <button onClick={saveAll} disabled={!valid.length} className="px-btn-green w-full disabled:opacity-50">
            SALVAR {valid.length} JOGO(S)
          </button>
        </div>
      )}
    </div>
  );
}

function RowCard({
  r,
  all,
  stadium,
  visited,
  update,
  fromPick,
}: {
  r: Row;
  all: IndexedStadium[];
  stadium?: IndexedStadium;
  visited: Record<string, unknown>;
  update: (p: Partial<Row> | ((r: Row) => Row)) => void;
  fromPick: (r: Row, pick: number) => Row;
}) {
  const c = r.candidates[r.pick];
  const o = c ? oriented(c) : null;
  const status = r.duplicate
    ? ['JÁ ESTÁ NOS SEUS JOGOS', 'text-slate']
    : c && r.confident
      ? ['ACHEI ✔', 'text-lime']
      : c
        ? ['CONFIRA: É ESTE?', 'text-gold']
        : r.candidates.length
          ? ['NÃO BATEU CERTINHO: ESCOLHA ABAIXO OU COMPLETE', 'text-gold']
          : ['NÃO ACHEI NA BASE: COMPLETE', 'text-orange'];

  return (
    <section className={`px-panel p-3 space-y-2 ${r.include ? '' : 'opacity-50'}`}>
      <div className="flex items-start gap-2">
        <input type="checkbox" checked={r.include} onChange={(e) => update({ include: e.target.checked })} className="mt-1 w-5 h-5 accent-lime shrink-0" aria-label="Incluir" />
        <div className="min-w-0 flex-1">
          <div className={`font-pixel text-[8px] ${status[1]}`}>{status[0]}</div>
          <div className="text-slate text-base leading-tight mt-1 break-words">“{r.entry.raw}”</div>
        </div>
      </div>

      {c && o ? (
        <div>
          <div className="text-silver text-lg">
            {fmtDate(c.match.date)} · {compLabel(c.match)}
          </div>
          <div className="text-xl leading-tight">
            {o.home} <b className="text-gold">{o.hs}×{o.as}</b> {o.away}
          </div>
          {penNote(c.match) && <div className="text-silver text-lg">{penNote(c.match)}</div>}
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_auto_auto_auto_1fr] gap-1 items-center">
          <input value={r.home} onChange={(e) => update({ home: e.target.value })} className="px-input !py-1 !text-lg" aria-label="Mandante" />
          <input value={r.hs} onChange={(e) => update({ hs: e.target.value.replace(/\D/g, '') })} className="px-input !py-1 !text-lg w-10 text-center" inputMode="numeric" aria-label="Gols mandante" />
          <span className="text-gold">×</span>
          <input value={r.as} onChange={(e) => update({ as: e.target.value.replace(/\D/g, '') })} className="px-input !py-1 !text-lg w-10 text-center" inputMode="numeric" aria-label="Gols visitante" />
          <input value={r.away} onChange={(e) => update({ away: e.target.value })} className="px-input !py-1 !text-lg" aria-label="Visitante" />
          <label className="col-span-5 grid grid-cols-2 gap-2 mt-1">
            <input
              type="date"
              value={r.dateAuto ? '' : r.date}
              onChange={(e) => update({ date: e.target.value, dateAuto: !e.target.value })}
              className="px-input !py-1 !text-lg"
              aria-label="Data"
            />
            <input value={r.competition} onChange={(e) => update({ competition: e.target.value })} placeholder="Competição" className="px-input !py-1 !text-lg" />
          </label>
          {(r.dateAuto || r.date.endsWith('-01-01')) && (
            <label className="col-span-5 flex items-center gap-2 text-base text-gold">
              <input
                type="checkbox"
                checked={!r.dateAuto}
                onChange={(e) => update((x) => ({ ...x, dateAuto: !e.target.checked, date: `${x.entry.year ?? new Date().getFullYear()}-01-01` }))}
                className="w-4 h-4 accent-gold"
              />
              não lembro a data, só o ano ({r.entry.year ?? new Date().getFullYear()})
            </label>
          )}
        </div>
      )}

      {r.candidates.length > 0 && (
        <select
          value={r.pick}
          onChange={(e) => update((x) => ({ ...fromPick(x, Number(e.target.value)), include: true }))}
          className="px-input !py-1 !text-lg"
        >
          {r.candidates.map((k, i) => {
            const ko = oriented(k);
            return (
              <option key={i} value={i}>
                {fmtDate(k.match.date)} · {ko.home} {ko.hs}x{ko.as} {ko.away} · {k.match.comp}
              </option>
            );
          })}
          <option value={-1}>Nenhum destes: usar o que escrevi</option>
        </select>
      )}

      <div className="flex items-center gap-2 text-lg">
        <span>🏟</span>
        <span className="flex-1 min-w-0 truncate">{stadium ? `${stadium.name} · ${stadium.city || stadium.country}` : <span className="text-gold">escolha o estádio</span>}</span>
        <button onClick={() => update({ changingStadium: !r.changingStadium })} className="text-gold underline shrink-0">
          {r.changingStadium ? 'fechar' : 'trocar'}
        </button>
      </div>
      {r.changingStadium && (
        <StadiumPicker all={all} visited={visited} onChange={(s) => s && update({ stadiumId: s.id, changingStadium: false })} />
      )}
      {r.changingStadium && (
        <Link to="/novo-estadio" className="text-silver underline text-lg">
          não está na lista? adicionar estádio
        </Link>
      )}
    </section>
  );
}
