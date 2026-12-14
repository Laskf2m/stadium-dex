import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Loading, PageHeader } from '../components/Layout';
import { StadiumPicker } from '../components/StadiumPicker';
import { ask } from '../components/Dialog';
import { useStadiums, type IndexedStadium } from '../lib/data';
import { today } from '../lib/format';
import { actions, useSave } from '../lib/store';
import type { Game } from '../lib/types';

export default function GameForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const save = useSave();
  const { all, byId, loading } = useStadiums();
  const editing = id && id !== 'novo' ? save.games.find((g) => g.id === id) : undefined;

  if (loading) return <Loading />;
  if (id && id !== 'novo' && !editing)
    return (
      <>
        <PageHeader title="JOGO" back />
        <p className="p-6">Jogo não encontrado.</p>
      </>
    );
  const initialStadium = byId.get(editing?.stadiumId ?? params.get('estadio') ?? '');
  return <Form key={id} editing={editing} initialStadium={initialStadium} all={all} />;
}

function Form({ editing, initialStadium, all }: { editing?: Game; initialStadium?: IndexedStadium; all: IndexedStadium[] }) {
  const nav = useNavigate();
  const save = useSave();
  const [stadium, setStadium] = useState(initialStadium);
  const [date, setDate] = useState(editing?.date ?? today());
  const [home, setHome] = useState(editing?.home ?? initialStadium?.teams[0] ?? '');
  const [away, setAway] = useState(editing?.away ?? '');
  const [hs, setHs] = useState(editing?.homeScore?.toString() ?? '');
  const [as, setAs] = useState(editing?.awayScore?.toString() ?? '');
  const [competition, setCompetition] = useState(editing?.competition ?? '');
  const [supported, setSupported] = useState<Game['supported']>(editing?.supported);
  const [rating, setRating] = useState(editing?.rating ?? 0);
  const [note, setNote] = useState(editing?.note ?? '');

  // sugestões a partir do que o usuário já digitou antes
  const teamSuggestions = useMemo(() => {
    const set = new Set<string>(stadium?.teams ?? []);
    save.games.forEach((g) => {
      set.add(g.home);
      set.add(g.away);
    });
    return [...set].filter(Boolean).sort();
  }, [save.games, stadium]);
  const compSuggestions = useMemo(
    () => [...new Set(save.games.map((g) => g.competition).filter(Boolean) as string[])].sort(),
    [save.games],
  );

  const valid = stadium && date && home.trim() && away.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const num = (v: string) => (v === '' ? null : Math.max(0, Math.floor(Number(v))));
    const data = {
      stadiumId: stadium.id,
      date,
      home: home.trim(),
      away: away.trim(),
      homeScore: num(hs),
      awayScore: num(as),
      competition: competition.trim() || undefined,
      supported,
      rating: rating || undefined,
      note: note.trim() || undefined,
    };
    if (editing) {
      actions.updateGame(editing.id, data);
      if (!save.visits[stadium.id]) actions.stick(stadium.id, { date });
    } else actions.addGame(data);
    nav(-1);
  };

  const remove = async () => {
    if (editing && (await ask('Apagar este jogo?', { ok: 'APAGAR', danger: true }))) {
      actions.deleteGame(editing.id);
      nav(-1);
    }
  };

  return (
    <div>
      <PageHeader title={editing ? 'EDITAR JOGO' : 'NOVO JOGO'} back />
      <form onSubmit={submit} className="p-4 space-y-4 max-w-lg mx-auto">
        <div>
          <span className="px-label">Estádio</span>
          <StadiumPicker all={all} value={stadium} onChange={setStadium} visited={save.visits} />
        </div>

        <label className="block">
          <span className="px-label">Data</span>
          <input type="date" required value={date} max={today()} onChange={(e) => setDate(e.target.value)} className="px-input" />
        </label>

        <datalist id="teams">
          {teamSuggestions.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>

        <div className="grid grid-cols-[1fr_4rem] gap-x-2 gap-y-3 items-end">
          <label className="block">
            <span className="px-label">Mandante</span>
            <input list="teams" required value={home} onChange={(e) => setHome(e.target.value)} className="px-input" placeholder="Time da casa" />
          </label>
          <label className="block">
            <span className="px-label">Gols</span>
            <input inputMode="numeric" pattern="[0-9]*" value={hs} onChange={(e) => setHs(e.target.value.replace(/\D/g, ''))} className="px-input text-center" placeholder="-" />
          </label>
          <label className="block">
            <span className="px-label">Visitante</span>
            <input list="teams" required value={away} onChange={(e) => setAway(e.target.value)} className="px-input" placeholder="Time de fora" />
          </label>
          <label className="block">
            <span className="px-label">Gols</span>
            <input inputMode="numeric" pattern="[0-9]*" value={as} onChange={(e) => setAs(e.target.value.replace(/\D/g, ''))} className="px-input text-center" placeholder="-" />
          </label>
        </div>

        <div>
          <span className="px-label">Torci para</span>
          <div className="flex gap-1">
            {(
              [
                [undefined, 'NEUTRO'],
                ['home', home || 'MANDANTE'],
                ['away', away || 'VISITANTE'],
              ] as const
            ).map(([v, label]) => (
              <button
                type="button"
                key={label + String(v)}
                className="px-chip flex-1 truncate"
                data-on={supported === v}
                onClick={() => setSupported(v)}
              >
                {label.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="px-label">Competição</span>
          <input list="comps" value={competition} onChange={(e) => setCompetition(e.target.value)} className="px-input" placeholder="Brasileirão, Champions, amistoso…" />
          <datalist id="comps">
            {compSuggestions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <div>
          <span className="px-label">Nota da experiência</span>
          <div className="flex gap-1 text-3xl">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                type="button"
                key={n}
                onClick={() => setRating(rating === n ? 0 : n)}
                className={n <= rating ? 'text-gold' : 'text-ink'}
                aria-label={`${n} estrelas`}
              >
                ★
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="px-label">Anotações</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="px-input resize-none" placeholder="Gols, clima, com quem foi…" />
        </label>

        <div className="flex gap-2 pt-2">
          {editing && (
            <button type="button" onClick={remove} className="px-btn-red">
              APAGAR
            </button>
          )}
          <button type="submit" disabled={!valid} className="px-btn-gold flex-1 !py-4">
            {editing ? 'SALVAR' : 'REGISTRAR JOGO'}
          </button>
        </div>
        {!editing && stadium && !save.visits[stadium.id] && (
          <p className="text-silver text-lg text-center">A figurinha deste estádio será colada automaticamente.</p>
        )}
      </form>
    </div>
  );
}
