import { Link } from 'react-router-dom';
import type { IndexedStadium } from '../lib/data';
import { flag, fmtDate } from '../lib/format';
import type { Game } from '../lib/types';

export function outcome(g: Game): 'V' | 'E' | 'D' | null {
  if (!g.supported || g.homeScore == null || g.awayScore == null) return null;
  const mine = g.supported === 'home' ? g.homeScore : g.awayScore;
  const theirs = g.supported === 'home' ? g.awayScore : g.homeScore;
  return mine > theirs ? 'V' : mine < theirs ? 'D' : 'E';
}

const OUT_COLOR = { V: 'bg-grass', E: 'bg-slate', D: 'bg-brick' } as const;

/** Jogo em formato de "ingresso". */
export function GameCard({ game: g, stadium, hideStadium }: { game: Game; stadium?: IndexedStadium; hideStadium?: boolean }) {
  const o = outcome(g);
  const score = g.homeScore != null && g.awayScore != null;
  return (
    <Link to={`/jogo/${g.id}`} className="block relative bg-paper text-night active:translate-y-[2px]" style={{ margin: 3 }}>
      <div className="flex">
        <div className="flex-1 p-3 min-w-0">
          <div className="flex items-center justify-between font-pixel text-[7px] text-slate mb-2 gap-2">
            <span>{fmtDate(g.date)}</span>
            {g.competition && <span className="truncate">{g.competition.toUpperCase()}</span>}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <span className={`text-right leading-none text-xl ${g.supported === 'home' ? 'font-bold underline decoration-2' : ''}`}>
              {g.home}
            </span>
            <span className="font-pixel text-[12px] bg-night text-gold px-2 py-1.5 whitespace-nowrap">
              {score ? `${g.homeScore}×${g.awayScore}` : 'vs'}
            </span>
            <span className={`leading-none text-xl ${g.supported === 'away' ? 'font-bold underline decoration-2' : ''}`}>{g.away}</span>
          </div>
          {!hideStadium && stadium && (
            <div className="text-lg text-slate mt-2 truncate">
              🏟 {stadium.name} · {flag(stadium.countryCode)} {stadium.city}
            </div>
          )}
          {g.rating ? <div className="text-orange text-lg leading-none mt-1">{'★'.repeat(g.rating)}</div> : null}
        </div>
        {/* canhoto destacável */}
        <div className="w-10 border-l-4 border-dashed border-night/30 flex items-center justify-center">
          {o ? (
            <span className={`${OUT_COLOR[o]} text-paper font-pixel text-[9px] w-7 h-7 flex items-center justify-center`}>{o}</span>
          ) : (
            <span className="font-pixel text-[7px] text-slate [writing-mode:vertical-rl]">INGRESSO</span>
          )}
        </div>
      </div>
      {/* recortes do ingresso */}
      <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-4 bg-night" />
      <span className="absolute -right-1 top-1/2 -translate-y-1/2 w-2 h-4 bg-night" />
    </Link>
  );
}
