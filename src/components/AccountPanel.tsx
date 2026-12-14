import { useState } from 'react';
import { useCloud } from '../lib/cloud';

/** Conta do app instalado (Firebase): entrar com Google ou e-mail, ver estado, sair. */
export function AccountPanel() {
  const cloud = useCloud();
  const [mode, setMode] = useState<'google' | 'email'>('google');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const online = typeof navigator === 'undefined' || navigator.onLine;

  async function run(fn: (a: typeof import('../lib/firebase')) => Promise<unknown>, ok = '') {
    setBusy(true);
    setMsg('');
    const mod = await import('../lib/firebase');
    try {
      await fn(mod);
      setMsg(ok);
    } catch (e) {
      setMsg(mod.authError(e));
    } finally {
      setBusy(false);
    }
  }

  const on = cloud.status === 'synced' || cloud.status === 'saving' || cloud.status === 'unreachable' || cloud.status === 'error' || (cloud.status === 'connecting' && !!cloud.email);

  return (
    <section className="px-panel p-4 space-y-3" style={{ ['--b' as string]: on ? '#a7f070' : '#566c86' }}>
      <h2 className="text-[9px] text-gold">CONTA</h2>
      {on ? (
        <>
          <p className="text-xl leading-tight">
            {cloud.status === 'synced' && <span className="text-lime">☁ Tudo salvo na sua conta</span>}
            {cloud.status === 'saving' && <span className="text-silver">☁ Salvando…</span>}
            {cloud.status === 'connecting' && <span className="text-silver">☁ Conectando…</span>}
            {(cloud.status === 'unreachable' || cloud.status === 'error') && (
              <span className="text-orange">{online ? '☁ A conta não respondeu, tentando de novo' : '☁ Sem internet'}</span>
            )}
          </p>
          <p className="text-lg text-silver leading-tight">
            Entrou como <b className="text-paper">{cloud.name || cloud.email}</b>
            {cloud.name && cloud.email && <> ({cloud.email})</>}. Entre com a mesma conta em outro celular ou no computador e o álbum estará lá.
            Sem internet tudo continua funcionando e sobe sozinho quando a conexão voltar.
          </p>
          <button className="px-btn-ghost w-full" disabled={busy} onClick={() => run((m) => m.account.logout(), '')}>
            SAIR DA CONTA
          </button>
          <p className="text-slate text-base leading-tight">Ao sair, o que já está neste aparelho continua aqui.</p>
        </>
      ) : cloud.status === 'connecting' ? (
        <p className="text-lg text-silver">Verificando a conta…</p>
      ) : (
        <>
          <p className="text-lg text-silver leading-tight">
            Entre para guardar o álbum na nuvem e ver os mesmos jogos e figurinhas em qualquer aparelho. O que já está aqui entra na conta.
          </p>
          {mode === 'google' ? (
            <>
              <button className="px-btn-gold w-full" disabled={busy || !online} onClick={() => run((m) => m.account.google())}>
                ENTRAR COM GOOGLE
              </button>
              <button className="text-gold underline text-lg" onClick={() => setMode('email')}>
                prefiro e-mail e senha
              </button>
            </>
          ) : (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                run((m) => m.account.login(email, pass));
              }}
            >
              <input className="px-input" type="email" autoComplete="email" placeholder="e-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input
                className="px-input"
                type="password"
                autoComplete="current-password"
                placeholder="senha (mín. 6)"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <button className="px-btn-gold" type="submit" disabled={busy || !email || !pass || !online}>
                  ENTRAR
                </button>
                <button className="px-btn-green" type="button" disabled={busy || !email || pass.length < 6 || !online} onClick={() => run((m) => m.account.create(email, pass))}>
                  CRIAR CONTA
                </button>
              </div>
              <div className="flex justify-between text-lg">
                <button type="button" className="text-gold underline" onClick={() => setMode('google')}>
                  usar Google
                </button>
                <button
                  type="button"
                  className="text-silver underline"
                  disabled={!email}
                  onClick={() => run((m) => m.account.reset(email), 'Mandamos um e-mail para trocar a senha.')}
                >
                  esqueci a senha
                </button>
              </div>
            </form>
          )}
          {!online && <p className="text-orange text-lg">Sem internet agora: dá para entrar quando conectar.</p>}
        </>
      )}
      {msg && <p className="text-lg text-gold leading-tight">{msg}</p>}
    </section>
  );
}
