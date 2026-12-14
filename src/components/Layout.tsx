import type { ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AchievementToast } from './AchievementToast';
import { DialogHost } from './Dialog';
import { PixelIcon, type IconName } from './PixelIcon';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'ÁLBUM', icon: 'album' },
  { to: '/mapa', label: 'MAPA', icon: 'map' },
  { to: '/jogos', label: 'JOGOS', icon: 'ticket' },
  { to: '/trofeus', label: 'TROFÉUS', icon: 'trophy' },
  { to: '/menu', label: 'MENU', icon: 'menu' },
];

export function Layout() {
  const { pathname } = useLocation();
  const inAlbum = pathname === '/' || pathname.startsWith('/c/') || pathname.startsWith('/estadio/');
  return (
    <div className="min-h-dvh flex flex-col">
      <main className="flex-1 w-full max-w-5xl mx-auto pb-24">
        <Outlet />
      </main>
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-night border-t-4 border-ink safe-bottom">
        <ul className="max-w-5xl mx-auto grid grid-cols-5">
          {TABS.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 py-2 font-pixel text-[7px] ${isActive || (t.to === '/' && inAlbum) ? 'text-gold' : 'text-slate'}`
                }
              >
                {({ isActive: active }) => {
                  const isActive = active || (t.to === '/' && inAlbum);
                  return (
                  <>
                    <PixelIcon name={t.icon} className="w-6 h-6" />
                    <span>{t.label}</span>
                    <span className={`h-1 w-6 ${isActive ? 'bg-gold' : 'bg-transparent'}`} />
                  </>
                  );
                }}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <AchievementToast />
      <DialogHost />
    </div>
  );
}

export function PageHeader({ title, back, right }: { title: ReactNode; back?: boolean; right?: ReactNode }) {
  const nav = useNavigate();
  const loc = useLocation();
  return (
    <header className="sticky top-0 z-20 bg-night/95 backdrop-blur-sm safe-top border-b-4 border-ink">
      <div className="flex items-center gap-2 px-3 h-14">
        {back && (
          <button
            onClick={() => (loc.key !== 'default' ? nav(-1) : nav('/'))}
            className="p-2 -ml-2 text-gold"
            aria-label="Voltar"
          >
            <PixelIcon name="back" className="w-5 h-5" />
          </button>
        )}
        <h1 className="flex-1 text-[11px] leading-relaxed truncate">{title}</h1>
        {right}
      </div>
    </header>
  );
}

export function Loading({ text = 'CARREGANDO' }: { text?: string }) {
  return (
    <div className="p-10 text-center font-pixel text-[10px] text-silver">
      {text}
      <span className="anim-blink">_</span>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-panel p-5 text-center text-silver text-xl">{children}</div>;
}
