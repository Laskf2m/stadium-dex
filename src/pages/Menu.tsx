import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/Layout';
import { useStadiums } from '../lib/data';
import { fmtInt } from '../lib/format';
import { actions, backupText, exportBackup, sanitize, storageAvailable, useSave } from '../lib/store';
import type { SaveData } from '../lib/types';
import { install } from '../lib/install';
import { ask } from '../components/Dialog';
import { useCloud } from '../lib/cloud';
import { AccountPanel } from '../components/AccountPanel';

export default function Menu() {
  const save = useSave();
  const { meta, all } = useStadiums();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<SaveData | null>(null);
  const [msg, setMsg] = useState('');
  const [paste, setPaste] = useState<string | null>(null);
  const embedded = import.meta.env.MODE === 'artifact';
  const cloud = useCloud();
  const [canInstall, setCanInstall] = useState(!!install.prompt);
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const h = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const readBackup = (text: string) => {
    try {
      setPending(sanitize(JSON.parse(text)));
      setMsg('');
      setPaste(null);
    } catch {
      setMsg('Backup inválido. Use um .json exportado pelo STADIUM DEX.');
    }
  };
  const onFile = async (f?: File) => {
    if (f) readBackup(await f.text());
    if (file.current) file.current.value = '';
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(backupText());
      setMsg('Backup copiado! Cole num bloco de notas ou mande pra você mesmo.');
    } catch {
      setPaste(backupText());
      setMsg('Não deu pra copiar sozinho: selecione o texto abaixo e copie.');
    }
  };

  const visitedCount = Object.keys(save.visits).length;

  return (
    <div>
      <PageHeader title="MENU" />
      <div className="p-4 space-y-5 max-w-lg mx-auto">
        {!embedded && !standalone && (canInstall || ios) && (
          <section className="px-panel p-4" style={{ ['--b' as string]: '#ffcd75' }}>
            <h2 className="text-[9px] text-gold mb-2">INSTALAR APP</h2>
            {canInstall ? (
              <button
                className="px-btn-gold w-full"
                onClick={async () => {
                  await install.prompt?.prompt();
                  install.prompt = null;
                  setCanInstall(false);
                }}
              >
                INSTALAR NA TELA INICIAL
              </button>
            ) : (
              <p className="text-lg">
                No iPhone: toque em <b>Compartilhar</b> ⬆️ e depois em <b>Adicionar à Tela de Início</b>.
              </p>
            )}
          </section>
        )}

        {cloud.provider === 'firebase' && <AccountPanel />}

        {embedded && (
          <section className="px-panel p-4 space-y-2" style={{ ['--b' as string]: cloud.status === 'synced' || cloud.status === 'saving' ? '#a7f070' : '#566c86' }}>
            <h2 className="text-[9px] text-gold">CONTA</h2>
            {cloud.status === 'synced' || cloud.status === 'saving' ? (
              <>
                <p className="text-xl leading-tight">
                  <span className="text-lime">☁ {cloud.status === 'saving' ? 'Salvando…' : 'Tudo salvo'}</span> na sua conta do Claude
                  {cloud.name && (
                    <>
                      {' '}como <b>{cloud.name}</b>
                    </>
                  )}
                  .
                </p>
                <p className="text-lg text-silver leading-tight">
                  Abra esta página em qualquer aparelho, entrando no Claude com a mesma conta, e o álbum estará lá. Só você vê seus dados.
                </p>
              </>
            ) : cloud.status === 'connecting' ? (
              <p className="text-lg text-silver">Conectando à sua conta…</p>
            ) : cloud.status === 'unreachable' ? (
              <p className="text-lg text-orange leading-tight">A conta ainda não respondeu. Suas mudanças ficam neste aparelho e são enviadas quando a conexão voltar.</p>
            ) : cloud.status === 'error' ? (
              <p className="text-lg text-orange leading-tight">Não deu para salvar na conta agora. Tentando de novo; enquanto isso, nada se perde neste aparelho.</p>
            ) : (
              <p className="text-lg text-silver leading-tight">
                Para salvar na nuvem, entre no Claude com sua conta. Se a página foi compartilhada com você, peça a quem compartilhou acesso de
                <b> Colaborador</b>. Sem isso, o álbum fica só neste aparelho.
              </p>
            )}
          </section>
        )}

        <section className="px-panel p-4 space-y-3">
          <h2 className="text-[9px] text-gold">BACKUP</h2>
          <p className="text-lg text-silver leading-tight">
            {cloud.provider && (cloud.status === 'synced' || cloud.status === 'saving')
              ? 'Uma cópia extra, se quiser guardar fora da conta.'
              : 'Seus dados ficam só neste aparelho. Exporte um backup de vez em quando e importe em outro celular para continuar a coleção.'}
          </p>
          <div className="text-lg">
            {visitedCount} figurinhas · {save.games.length} jogos · {save.customStadiums.length} estádios manuais
          </div>
          {!storageAvailable && (
            <p className="text-orange text-lg leading-tight">
              Este navegador não deixa o app salvar dados aqui: o progresso some ao fechar. Copie o backup antes de sair.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {embedded ? (
              <button className="px-btn-green" onClick={copy}>
                COPIAR
              </button>
            ) : (
              <button className="px-btn-green" onClick={exportBackup}>
                EXPORTAR
              </button>
            )}
            <button className="px-btn" onClick={() => file.current?.click()}>
              IMPORTAR
            </button>
          </div>
          <div className="flex gap-4 text-lg">
            {!embedded && (
              <button className="text-sky underline" onClick={copy}>
                copiar como texto
              </button>
            )}
            <button className="text-sky underline" onClick={() => setPaste(paste === null ? '' : null)}>
              colar backup em texto
            </button>
          </div>
          {paste !== null && (
            <div className="space-y-2">
              <textarea
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                rows={5}
                className="px-input !text-base resize-none font-mono"
                placeholder='Cole aqui o texto do backup ({"app":"STADIUM DEX"…})'
              />
              <button className="px-btn w-full" disabled={!paste.trim()} onClick={() => readBackup(paste)}>
                LER BACKUP
              </button>
            </div>
          )}
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          {msg && msg.startsWith('Backup inválido') && <p className="text-brick">{msg}</p>}
          {pending && (
            <div className="bg-night p-3 space-y-2">
              <p className="text-lg">
                Backup com {Object.keys(pending.visits).length} figurinhas, {pending.games.length} jogos e {pending.customStadiums.length} estádios manuais.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className="px-btn-green !text-[8px]"
                  onClick={() => {
                    actions.merge(pending);
                    setPending(null);
                    setMsg('Backup somado ao álbum atual!');
                  }}
                >
                  SOMAR
                </button>
                <button
                  className="px-btn-red !text-[8px]"
                  onClick={async () => {
                    if (await ask('Substituir TODOS os dados atuais pelo backup?', { ok: 'SUBSTITUIR', danger: true })) {
                      actions.replaceAll(pending);
                      setPending(null);
                      setMsg('Backup restaurado!');
                    }
                  }}
                >
                  SUBSTITUIR
                </button>
              </div>
              <button className="text-slate underline text-lg" onClick={() => setPending(null)}>
                cancelar
              </button>
            </div>
          )}
          {msg && !pending && !msg.startsWith('Backup inválido') && <p className="text-lime">{msg}</p>}
        </section>

        <section className="px-panel p-4 space-y-3">
          <h2 className="text-[9px] text-gold">ESTÁDIOS MANUAIS</h2>
          <p className="text-lg text-silver leading-tight">Faltou algum estádio no álbum? Cadastre você mesmo.</p>
          <Link to="/novo-estadio" className="px-btn-gold w-full">
            + ADICIONAR ESTÁDIO
          </Link>
          {save.customStadiums.length > 0 && (
            <ul className="text-lg space-y-1">
              {save.customStadiums.map((s) => (
                <li key={s.id}>
                  <Link to={`/estadio/${s.id}`} className="underline">
                    {s.name}
                  </Link>{' '}
                  <span className="text-slate">· {s.city || s.country}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="px-panel p-4 space-y-2 text-lg text-silver">
          <h2 className="text-[9px] text-gold">SOBRE</h2>
          <p className="leading-tight">
            {fmtInt(all.length)} estádios com {fmtInt(meta?.minCapacity ?? 5000)}+ lugares. Dados do{' '}
            <a href="https://www.wikidata.org" target="_blank" rel="noreferrer" className="text-sky underline">
              Wikidata
            </a>{' '}
            (CC0) e da{' '}
            <a href="https://en.wikipedia.org" target="_blank" rel="noreferrer" className="text-sky underline">
              Wikipedia
            </a>{' '}
            (CC BY-SA){meta && `, gerados em ${new Date(meta.generatedAt).toLocaleDateString('pt-BR')}`}.
          </p>
          <p className="leading-tight">
            A capacidade vem da ficha atual do estádio na Wikipedia (já com reduções e reformas); quando não há ficha, usa o
            valor vigente do Wikidata. Achou algo errado? Abra o estádio e toque em “corrigir dados”: a correção vale só no
            seu álbum.
          </p>
          <p className="leading-tight">
            Raridade pela capacidade: <span className="text-gold">★★★★ 80 mil+</span> · <span className="text-cyan">★★★ 50 mil+</span> ·{' '}
            <span className="text-lime">★★ 25 mil+</span> · ★ comum.
          </p>
        </section>

        <section className="p-2 text-center">
          <button
            className="text-brick underline text-lg"
            onClick={async () => {
              if (
                (await ask('Apagar TODO o álbum, jogos e estádios manuais deste aparelho?', { ok: 'APAGAR', danger: true })) &&
                (await ask('Tem certeza? Isso não pode ser desfeito.', { ok: 'SIM, APAGAR', danger: true }))
              )
                actions.reset();
            }}
          >
            apagar todos os dados
          </button>
        </section>
      </div>
    </div>
  );
}
