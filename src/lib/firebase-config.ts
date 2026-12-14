import type { FirebaseOptions } from 'firebase/app';

/**
 * Configuração do Firebase do app instalado (Entrar com Google / e-mail).
 * Fica no Console do Firebase → Configurações do projeto → Seus apps → app da Web.
 * Esses valores são públicos (identificam o projeto); quem protege os dados são as regras
 * do Firestore (firestore.rules): cada pessoa só lê e escreve os próprios documentos.
 * `null` = sem conta (dados só no aparelho + backup).
 */
const PROJECT: FirebaseOptions | null = null;

/** testes: VITE_FIREBASE_CONFIG='{"apiKey":"…","projectId":"demo-…"}' + VITE_FIREBASE_EMULATOR=1 */
const fromEnv = import.meta.env.VITE_FIREBASE_CONFIG as string | undefined;
export const firebaseConfig: FirebaseOptions | null = fromEnv ? JSON.parse(fromEnv) : PROJECT;
export const useEmulator = !!import.meta.env.VITE_FIREBASE_EMULATOR;
