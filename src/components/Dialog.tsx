import { useSyncExternalStore } from 'react';

// Caixa de confirmação própria (confirm() nativo é bloqueado em iframes/sandbox e é feio no celular).
interface Pending {
  message: string;
  ok: string;
  danger: boolean;
  resolve: (v: boolean) => void;
}
let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function ask(message: string, opts: { ok?: string; danger?: boolean } = {}): Promise<boolean> {
  current?.resolve(false);
  return new Promise((resolve) => {
    current = { message, ok: opts.ok ?? 'OK', danger: opts.danger ?? false, resolve };
    emit();
  });
}

function close(v: boolean) {
  const c = current;
  current = null;
  emit();
  c?.resolve(v);
}

export function DialogHost() {
  const d = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  if (!d) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-night/80 flex items-end sm:items-center justify-center p-4"
      onClick={() => close(false)}
      role="dialog"
      aria-modal="true"
    >
      <div className="px-panel w-full max-w-sm p-4 space-y-4" style={{ ['--b' as string]: d.danger ? '#b13e53' : '#ffcd75' }} onClick={(e) => e.stopPropagation()}>
        <p className="text-xl leading-tight whitespace-pre-line">{d.message}</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="px-btn-ghost" onClick={() => close(false)} autoFocus>
            CANCELAR
          </button>
          <button className={d.danger ? 'px-btn-red' : 'px-btn-gold'} onClick={() => close(true)}>
            {d.ok}
          </button>
        </div>
      </div>
    </div>
  );
}
