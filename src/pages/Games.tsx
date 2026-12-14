import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GameCard, outcome } from '../components/GameCard';
import { Empty, Loading, PageHeader } from '../components/Layout';
import { useStadiums } from '../lib/data';
import { dateWords, field, prepTerms, scoreDoc, teamWords, type Doc } from '../lib/fuzzy';
import { useSave } from '../lib/store';

export default function Games() {
  const save = useSave();
  const { byId, loading } = useStadiums();
  const [q, setQ] = useState('');

  /** documento de busca de cada jogo (times + apelidos/siglas, placar, estádio, competição, data, nota) */
  const docs = useMemo(
    () =>
      new Map(
        save.games.map((g) => {
          const s = byId.get(g.stadiumId);
          const sc = g.homeScore != null && g.awayScore != null;
          const o = outcome(g);
          return [
            g.id,
            [
              field(`${teamWords(g.home)} ${teamWords(g.away)}`, 1),
              field(g.competition ?? '', 1),
              field(sc ? `${g.homeScore}x${g.awayScore}` : '', 1),
              field(sc ? `${g.awayScore}x${g.homeScore}` : '', 0.85),
              field(s ? `${s.name} ${(s.aka ?? []).join(' ')} ${s.city}` : '', 0.95),
              field(s?.country ?? '', 0.7),
              field(dateWords(g.date), 0.9),
              field(`${o === 'V' ? 'vitoria ganhou' : o === 'D' ? 'derrota perdeu' : o === 'E' ? 'empate' : ''} ${g.note ?? ''}`, 0.75),
            ] satisfies Doc,
          ];
        }),
      ),
    [save.games, byId],
  );

  const sorted = useMemo(
    () => [...save.games].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [save.games],
  );

  /** com busca: lista única, do mais parecido pro menos */
  const found = useMemo(() => {
    const terms = prepTerms(q);
    if (!terms.length) return null;
    const scored = sorted.map((g) => ({ g, score: scoreDoc(terms, docs.get(g.id)!) }));
    const best = Math.max(0, ...scored.map((x) => x.score));
    return scored
      .filter((x) => x.score >= 0.4 && x.score >= best * 0.55)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.g);
  }, [q, sorted, docs]);
  const games = found ?? sorted;

  const stats = useMemo(() => {
    const out = { V: 0, E: 0, D: 0 };
    let goals = 0;
    save.games.forEach((g) => {
      const o = outcome(g);
      if (o) out[o]++;
      goals += (g.homeScore ?? 0) + (g.awayScore ?? 0);
    });
    return { ...out, goals, stadiums: new Set(save.games.map((g) => g.stadiumId)).size };
  }, [save.games]);

  const byYear = useMemo(() => {
    const m = new Map<string, typeof games>();
    games.forEach((g) => {
      const y = g.date.slice(0, 4);
      m.set(y, [...(m.get(y) ?? []), g]);
    });
    return [...m];
  }, [games]);

  return (
    <div>
      <PageHeader
        title="MEUS JOGOS"
        right={
          <div className="flex gap-2">
            <Link to="/jogos/ler" className="px-btn-gold !text-[8px] !py-2 !px-2">
              LER LISTA
            </Link>
            <Link to="/jogo/novo" className="px-btn-green !text-[8px] !py-2 !px-2">
              + JOGO
            </Link>
          </div>
        }
      />
      <div className="p-4 space-y-4">
        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            ['JOGOS', save.games.length, 'text-paper'],
            ['GOLS', stats.goals, 'text-gold'],
            ['ESTÁDIOS', stats.stadiums, 'text-cyan'],
            ['V-E-D', `${stats.V}-${stats.E}-${stats.D}`, 'text-lime'],
          ].map(([label, val, color]) => (
            <div key={label} className="px-panel py-2">
              <div className={`font-pixel text-[11px] ${color}`}>{val}</div>
              <div className="font-pixel text-[6px] text-silver mt-1">{label}</div>
            </div>
          ))}
        </div>

        {save.games.length > 0 && (
          <div>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Escreva o que lembrar: time, placar, estádio, ano…"
              className="px-input"
              type="search"
            />
            {!q && save.games.length > 3 && (
              <p className="text-slate text-lg mt-1 px-1">ex.: “sp corinthians 3x1”, “final champions”, “maracana 2025”</p>
            )}
          </div>
        )}

        {loading ? (
          <Loading />
        ) : save.games.length === 0 ? (
          <Empty>
            Nenhum jogo registrado ainda.
            <br />
            Foi a um jogo? Registre aqui e a figurinha do estádio é colada sozinha.
            <br />
            <Link to="/jogo/novo" className="px-btn-gold mt-4">
              + REGISTRAR PRIMEIRO JOGO
            </Link>
            <br />
            <Link to="/jogos/ler" className="px-btn-ghost mt-3">
              LER UMA LISTA DE JOGOS
            </Link>
          </Empty>
        ) : found ? (
          <section>
            <h2 className="text-[10px] text-gold mb-2">
              {found.length ? 'MAIS PARECIDOS' : 'NADA PARECIDO'}{' '}
              <span className="text-slate text-[8px]">· {found.length} jogo(s)</span>
            </h2>
            {!found.length && <p className="text-silver text-lg">Tente outra palavra: o adversário, o estádio, o ano ou o placar.</p>}
            <div className="space-y-3">
              {found.map((g) => (
                <GameCard key={g.id} game={g} stadium={byId.get(g.stadiumId)} />
              ))}
            </div>
          </section>
        ) : (
          byYear.map(([year, list]) => (
            <section key={year}>
              <h2 className="text-[10px] text-gold mb-2 flex items-center gap-2">
                {year} <span className="text-slate text-[8px]">· {list.length} jogo(s)</span>
              </h2>
              <div className="space-y-3">
                {list.map((g) => (
                  <GameCard key={g.id} game={g} stadium={byId.get(g.stadiumId)} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
