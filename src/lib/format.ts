/** Bandeira em emoji a partir do código ISO de 2 letras. */
export function flag(code: string) {
  if (!code || code.length !== 2) return '🏳️';
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export const fmtInt = (n: number) => n.toLocaleString('pt-BR');

export const fmtNo = (n: number) => '#' + String(n).padStart(4, '0');

export function fmtDate(iso?: string) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return d && m ? `${d}/${m}/${y}` : iso;
}

export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/** Hash estável de string → inteiro (usado pra variar o visual das figurinhas). */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rarity(capacity: number) {
  if (capacity >= 80000) return { label: 'LENDÁRIA', stars: 4, color: 'text-gold', border: 'border-gold' };
  if (capacity >= 50000) return { label: 'ÉPICA', stars: 3, color: 'text-cyan', border: 'border-cyan' };
  if (capacity >= 25000) return { label: 'RARA', stars: 2, color: 'text-lime', border: 'border-lime' };
  return { label: 'COMUM', stars: 1, color: 'text-silver', border: 'border-silver' };
}
