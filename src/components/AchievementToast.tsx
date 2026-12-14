import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { computeAchievements } from '../lib/achievements';
import { useStadiums } from '../lib/data';
import { useSave } from '../lib/store';

const KEY = 'stadium-dex:seen-achievements';

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}
function writeSeen(ids: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    /* sem armazenamento: o aviso só vale nesta sessão */
  }
}

interface Toast {
  icon: string;
  title: string;
  sub: string;
}

/** Mostra um aviso quando uma conquista nova é desbloqueada. Na primeira vez só memoriza. */
export function AchievementToast() {
  const { all, byId, loading } = useStadiums();
  const save = useSave();
  const seen = useRef<Set<string> | null | undefined>(undefined);
  const [toast, setToast] = useState<Toast | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    if (loading || !all.length) return;
    const done = computeAchievements(save, byId, all).filter((a) => a.done);
    if (seen.current === undefined) seen.current = readSeen();
    if (seen.current === null) {
      seen.current = new Set(done.map((a) => a.id));
      writeSeen(seen.current);
      return;
    }
    const fresh = done.filter((a) => !seen.current!.has(a.id));
    if (!fresh.length) return;
    fresh.forEach((a) => seen.current!.add(a.id));
    writeSeen(seen.current);
    setToast(
      fresh.length === 1
        ? { icon: fresh[0].icon, title: fresh[0].title, sub: fresh[0].desc }
        : { icon: '🏆', title: `+${fresh.length} CONQUISTAS`, sub: fresh.map((a) => a.title).join(' · ') },
    );
  }, [save, byId, all, loading]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // na tela de troféus a conquista já está à vista
  if (!toast || pathname === '/trofeus') return null;
  return (
    <div className="fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 pointer-events-none">
      <Link
        to="/trofeus"
        onClick={() => setToast(null)}
        role="status"
        className="pointer-events-auto anim-stick px-panel p-3 flex items-center gap-3 max-w-sm w-full"
        style={{ ['--b' as string]: '#ffcd75' }}
      >
        <span className="text-3xl">{toast.icon}</span>
        <span className="min-w-0">
          <span className="block font-pixel text-[7px] text-lime">CONQUISTA DESBLOQUEADA!</span>
          <span className="block font-pixel text-[9px] text-gold mt-1 leading-relaxed">{toast.title}</span>
          <span className="block text-lg text-silver leading-tight truncate">{toast.sub}</span>
        </span>
      </Link>
    </div>
  );
}
