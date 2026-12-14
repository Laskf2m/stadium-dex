import { memo } from 'react';
import { Link } from 'react-router-dom';
import type { IndexedStadium } from '../lib/data';
import { flag, fmtNo, rarity } from '../lib/format';
import { PixelStadium } from './PixelStadium';

function StickerInner({ s, owned, games = 0 }: { s: IndexedStadium; owned: boolean; games?: number }) {
  const r = rarity(s.capacity);
  return (
    <Link
      to={`/estadio/${s.id}`}
      className={`group block relative p-1.5 ${owned ? 'bg-paper text-night' : 'bg-ink/60 text-slate'} active:scale-[0.97] transition-transform`}
      style={{
        boxShadow: owned
          ? `0 -3px 0 0 var(--c), 0 3px 0 0 var(--c), -3px 0 0 0 var(--c), 3px 0 0 0 var(--c), 4px 6px 0 0 rgba(0,0,0,.5)`
          : '0 -3px 0 0 #333c57, 0 3px 0 0 #333c57, -3px 0 0 0 #333c57, 3px 0 0 0 #333c57',
        margin: 3,
        // @ts-expect-error CSS var
        '--c': owned ? rarityHex(s.capacity) : '#333c57',
      }}
    >
      <div className="flex items-center justify-between font-pixel text-[7px] mb-1 px-0.5">
        <span>{fmtNo(s.no)}</span>
        <span className={owned ? '' : 'opacity-50'} aria-label={r.label}>
          {'★'.repeat(r.stars)}
        </span>
      </div>
      <div className={owned ? 'outline outline-2 outline-night' : ''}>
        <PixelStadium id={s.id} capacity={s.capacity} locked={!owned} />
      </div>
      <div className="mt-1 px-0.5">
        <div className={`leading-[1] text-[17px] line-clamp-2 min-h-[2em] ${owned ? 'text-night' : 'text-silver/80'}`}>
          {s.name}
        </div>
        <div className="text-[15px] leading-tight truncate opacity-80">
          {flag(s.countryCode)} {s.city || s.country}
        </div>
      </div>
      {games > 0 && (
        <span className="absolute -top-2 -right-2 bg-brick text-paper font-pixel text-[7px] px-1.5 py-1">{games}🎟</span>
      )}
      {s.works && <span className="absolute top-6 right-1 bg-orange text-night font-pixel text-[6px] px-1 py-0.5">OBRAS</span>}
      {s.custom && <span className="absolute top-6 left-1 bg-plum text-paper font-pixel text-[6px] px-1 py-0.5">MANUAL</span>}
    </Link>
  );
}

export function rarityHex(capacity: number) {
  if (capacity >= 80000) return '#ffcd75';
  if (capacity >= 50000) return '#73eff7';
  if (capacity >= 25000) return '#a7f070';
  return '#94b0c2';
}

export const Sticker = memo(StickerInner);
