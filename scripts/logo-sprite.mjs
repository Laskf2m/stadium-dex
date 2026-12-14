// Emblema do STADIUM DEX: uma figurinha 32x32 em pixel art (estádio à noite com refletores,
// "DEX" na legenda e o canto descolando). Usado por make-icons.mjs para logo, ícones e favicon.

export const PALETTE = {
  k: '#1a1c2c', // contorno
  n: '#29366f', // céu
  B: '#3b5dc9', // céu baixo
  c: '#73eff7', // brilho
  g: '#ffcd75', // dourado
  o: '#ef7d57', // arquibancada clara
  r: '#b13e53', // arquibancada
  p: '#5d275d', // sombra da arquibancada
  l: '#a7f070', // gramado claro
  G: '#38b764', // gramado
  t: '#257179', // chão
  w: '#f4f4f4', // papel
  s: '#94b0c2', // verso da figurinha
  S: '#566c86', // poste
  i: '#333c57', // sombra
};

export const SIZE = 32;

/** Grade 32x32 de letras da paleta ('.' = transparente). */
export function emblem() {
  const g = Array.from({ length: SIZE }, () => Array(SIZE).fill('.'));
  const px = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) g[y][x] = c;
  };
  const rect = (x0, y0, x1, y1, c) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px(x, y, c);
  };
  const inEllipse = (x, y, cx, cy, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;

  // figurinha: contorno, borda dourada e papel
  rect(2, 1, 29, 30, 'k');
  rect(3, 2, 28, 29, 'g');
  rect(4, 3, 27, 28, 'w');

  // janela da imagem: céu noturno
  rect(5, 4, 26, 21, 'k');
  rect(6, 5, 25, 20, 'n');
  rect(6, 14, 25, 20, 'B');
  for (const [x, y] of [[11, 6], [16, 8], [19, 6], [13, 9]]) px(x, y, 'w');
  px(21, 9, 'c');

  // refletores
  for (const x of [8, 23]) {
    rect(x, 8, x, 15, 'S');
    rect(x - 1, 6, x + 1, 7, 'g');
    px(x, 5, 'c');
  }

  // estádio visto de cima, em perspectiva
  const cx = 16, cy = 16.5, RX = 9.6, RY = 4.6;
  const outer = (x, y) => inEllipse(x, y, cx, cy, RX, RY);
  for (let y = 10; y <= 21; y++)
    for (let x = 6; x <= 25; x++) {
      if (!outer(x, y)) continue;
      const ring = inEllipse(x, y, cx, cy, RX - 2.2, RY - 1.2); // anel interno
      const front = y + 0.5 > cy + 1; // arquibancada da frente, na sombra
      let c = ring ? (front ? 'r' : 'o') : front ? 'p' : 'r';
      if (!ring && !front && x % 2 === 0) c = 'o'; // cadeiras
      px(x, y, c);
    }
  // cobertura: arco claro sobre a borda de trás
  for (let x = 6; x <= 25; x++) {
    let top = -1;
    for (let y = 10; y <= 17; y++) if (outer(x, y)) { top = y; break; }
    if (top > 0 && x >= 9 && x <= 22) px(x, top, 's');
  }
  // gramado com faixas e linha do meio
  for (let y = 13; y <= 20; y++)
    for (let x = 8; x <= 24; x++) {
      if (!inEllipse(x, y, cx, cy, 6.3, 2.3)) continue;
      px(x, y, Math.floor((x - 9) / 2) % 2 ? 'G' : 'l');
    }
  rect(15, 15, 16, 17, 'w');
  px(15, 16, 'G');
  px(16, 16, 'G');
  // chão
  rect(6, 21, 25, 21, 'k');
  rect(6, 20, 25, 20, 't');
  for (let x = 6; x <= 25; x++) if (outer(x, 20)) px(x, 20, 'p');

  // legenda "DEX" (letras 3x5) e estrela de raridade
  const FONT = {
    D: ['kk.', 'k.k', 'k.k', 'k.k', 'kk.'],
    E: ['kkk', 'k..', 'kk.', 'k..', 'kkk'],
    X: ['k.k', 'k.k', '.k.', 'k.k', 'k.k'],
  };
  let lx = 11;
  for (const ch of 'DEX') {
    FONT[ch].forEach((row, dy) => [...row].forEach((v, dx) => v === 'k' && px(lx + dx, 23 + dy, 'k')));
    lx += 4;
  }
  px(7, 23, 'g');
  rect(5, 24, 9, 24, 'g');
  rect(6, 25, 8, 25, 'g');
  px(7, 24, 'o');
  px(6, 26, 'g');
  px(8, 26, 'g');

  // canto descolando: o canto some e vira uma aba com o verso da figurinha
  for (let y = 24; y <= 30; y++)
    for (let x = 23; x <= 29; x++) {
      const d = 29 - x + (30 - y);
      if (d <= 4) px(x, y, '.');
      else if (x >= 24 && y >= 25) px(x, y, d === 5 ? 'S' : x === 24 || y === 25 ? 'k' : 's');
    }
  return g;
}

/** SVG do emblema: `size` em px, `pad` de margem, `bg` opcional. */
export function emblemSvg(size, pad = 0, bg = null) {
  const g = emblem();
  const cell = (size - pad * 2) / SIZE;
  // um <path> por cor: arquivo menor e sem frestas entre os pixels
  const paths = {};
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch === '.') return;
      (paths[ch] ??= []).push(`M${x} ${y}h1v1h-1z`);
    }),
  );
  const body = Object.entries(paths)
    .map(([ch, d]) => `<path fill="${PALETTE[ch]}" d="${d.join('')}"/>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    (bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : '') +
    `<g transform="translate(${pad} ${pad}) scale(${cell})">${body}</g></svg>`
  );
}
