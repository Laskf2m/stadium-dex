/**
 * Conta do app instalado: Firebase Auth (Google ou e-mail e senha) + Firestore.
 * Carregado só quando há configuração (firebase-config.ts), num pedaço separado do app.
 * O Firestore guarda uma cópia local (IndexedDB): sem internet, as mudanças esperam e sobem depois.
 */
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import { runSync, setCloud, type Collection } from './cloud';
import { useEmulator } from './firebase-config';

let auth: Auth | null = null;
let fs: Firestore | null = null;
let stop: (() => void) | null = null;

export async function startFirebase(config: FirebaseOptions) {
  const app = initializeApp(config);
  auth = getAuth(app);
  auth.languageCode = 'pt';
  fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (useEmulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(fs, '127.0.0.1', 8080);
  }

  onAuthStateChanged(auth, (user) => {
    stop?.();
    stop = null;
    if (!user) {
      setCloud({ status: 'signedOut', name: '', email: '' });
      return;
    }
    setCloud({ name: user.displayName ?? '', email: user.email ?? '' });
    const col = collection(fs!, 'users', user.uid, 'data');
    const adapter: Collection = {
      doc: (id) => ({ set: (data) => setDoc(doc(col, id), data) }),
      onSnapshot: (next, error) =>
        onSnapshot(
          col,
          { includeMetadataChanges: true },
          (s) => next({ docs: s.docs.map((d) => ({ id: d.id, data: () => d.data() })), metadata: s.metadata }),
          (e) => error?.({ code: e.code }),
        ),
    };
    stop = runSync(adapter, user.uid);
  });
}

/** mensagens de erro do Firebase em português */
export function authError(e: unknown) {
  const code = (e as { code?: string })?.code ?? '';
  return (
    {
      'auth/invalid-email': 'E-mail inválido.',
      'auth/invalid-credential': 'E-mail ou senha errados.',
      'auth/wrong-password': 'Senha errada.',
      'auth/user-not-found': 'Não existe conta com esse e-mail. Toque em CRIAR CONTA.',
      'auth/email-already-in-use': 'Já existe conta com esse e-mail. Toque em ENTRAR.',
      'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
      'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Tente de novo ou entre com e-mail.',
      'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de terminar.',
      'auth/cancelled-popup-request': 'A janela do Google foi fechada antes de terminar.',
      'auth/network-request-failed': 'Sem internet. Tente de novo quando conectar.',
      'auth/unauthorized-domain': 'Este endereço ainda não foi autorizado no Firebase (Authentication → Settings → Authorized domains).',
      'auth/operation-not-allowed': 'Esse jeito de entrar ainda não foi ativado no Firebase (Authentication → Sign-in method).',
      'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
    }[code] ?? `Não deu certo (${code || String(e)}).`
  );
}

export const account = {
  google: () => signInWithPopup(auth!, new GoogleAuthProvider()),
  login: (email: string, password: string) => signInWithEmailAndPassword(auth!, email.trim(), password),
  create: (email: string, password: string) => createUserWithEmailAndPassword(auth!, email.trim(), password),
  reset: (email: string) => sendPasswordResetEmail(auth!, email.trim()),
  logout: () => signOut(auth!),
};
