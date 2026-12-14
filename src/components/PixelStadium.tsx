import { memo } from 'react';
import { hash } from '../lib/format';

const W = 32;
const H = 24;

// [arquibancada, parede, faixa]
const STANDS: [string, string, string][] = [
  ['#b13e53', '#5d275d', '#f4f4f4'],
  ['#3b5dc9', '#29366f', '#ffcd75'],
  ['#38b764', '#257179', '#f4f4f4'],
  ['#ffcd75', '#ef7d57', '#b13e53'],
  ['#41a6f6', '#3b5dc9', '#f4f4f4'],
  ['#ef7d57', '#b13e53', '#ffcd75'],
  ['#94b0c2', '#566c86', '#b13e53'],
  ['#5d275d', '#1a1c2c', '#ffcd75'],
];
// [céu topo, céu baixo, astro]
const SKIES: [string, string, string | null][] = [
  ['#41a6f6', '#73eff7', '#ffcd75'], // dia
  ['#5d275d', '#ef7d57', '#ffcd75'], // pôr do sol
  ['#1a1c2c', '#29366f', '#f4f4f4'], // noite
  ['#3b5dc9', '#41a6f6', null], // tarde
];
const CROWD = ['#f4f4f4', '#ffcd75', '#b13e53', '#41a6f6', '#a7f070', '#ef7d57'];

type Grid = (string | null)[][];

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function draw(id: string, capacity: number): Grid {
  const h = hash(id);
  const r = rng(h);
  const [stand, wall, band] = STANDS[h % STANDS.length];
  const [skyTop, skyBot, star] = SKIES[(h >>> 3) % SKIES.length];
  const night = skyTop === '#1a1c2c';
  const roof = (h >>> 6) % 3; // 0 aberto, 1 cobertura, 2 cobertura + arcos
  const lights = night || (h >>> 9) % 2 === 0;
  const g: Grid = Array.from({ length: H }, (_, y) => Array.from({ length: W }, () => (y < 9 ? skyTop : skyBot)));
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c;
  };

  // astro e estrelas
  if (star) {
    const sx = 4 + Math.floor(r() * 22);
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) set(sx + dx, 2 + dy, star);
  }
  if (night) for (let i = 0; i < 6; i++) set(Math.floor(r() * W), Math.floor(r() * 8), '#f4f4f4');

  // tamanho do estádio pela capacidade
  const big = capacity >= 60000 ? 2 : capacity >= 25000 ? 1 : 0;
  const cx = 16;
  const cy = 14 - big * 0.5;
  const rx = 10.5 + big * 1.7;
  const ry = 4.2 + big * 0.6;
  const wallH = 3 + big;
  const prx = rx * 0.6;
  const pry = ry * 0.52;

  // refletores
  if (lights) {
    for (const px of [1, W - 3]) {
      for (let y = 3; y < 18; y++) set(px + 1, y, '#566c86');
      for (let dx = 0; dx < 3; dx++) {
        set(px + dx, 2, '#ffcd75');
        set(px + dx, 3, night ? '#f4f4f4' : '#ffcd75');
      }
    }
  }

  // chão
  for (let y = 20; y < H; y++) for (let x = 0; x < W; x++) set(x, y, y === 20 ? '#38b764' : '#257179');

  const inEll = (x: number, y: number, ex: number, ey: number, oy = 0) =>
    ((x + 0.5 - cx) / ex) ** 2 + ((y + 0.5 - (cy + oy)) / ey) ** 2 <= 1;

  // parede externa (cilindro)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (y + 0.5 < cy) continue;
      let inside = false;
      for (let t = 0; t <= wallH; t++) if (inEll(x, y, rx, ry, t)) inside = true;
      if (!inside) continue;
      const level = y - Math.floor(cy);
      let c = wall;
      if (level === 1) c = band;
      else if (level >= 3 && level % 2 === 1 && x % 4 === 1) c = '#1a1c2c'; // janelinhas
      set(x, y, c);
    }

  // arquibancada (topo) + torcida
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inEll(x, y, rx, ry)) continue;
      set(x, y, r() < 0.16 ? CROWD[Math.floor(r() * CROWD.length)] : stand);
    }

  // cobertura
  if (roof > 0) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (inEll(x, y, rx, ry) && !inEll(x, y, rx - 1.6, ry - 1.2) && y + 0.5 < cy + 1) set(x, y, '#94b0c2');
      }
    if (roof === 2) {
      // arco sobre o estádio
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const t = (x + 0.5 - cx) / rx;
        const y = Math.round(cy - ry - 2.5 * Math.sqrt(Math.max(0, 1 - t * t)));
        set(x, y, '#f4f4f4');
      }
    }
  }

  // gramado
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!inEll(x, y, prx, pry)) continue;
      set(x, y, Math.floor(x / 2) % 2 ? '#38b764' : '#a7f070');
    }
  // linha do meio + círculo
  for (let y = Math.floor(cy - pry + 0.5); y <= cy + pry - 0.5; y++) if (inEll(cx, y, prx, pry)) set(cx, y, '#f4f4f4');

  return g;
}

/** Converte grade de cores em um <path> por cor (bem mais leve que um <rect> por pixel). */
function toPaths(g: Grid, locked: boolean) {
  const byColor = new Map<string, string>();
  for (let y = 0; y < H; y++) {
    let x = 0;
    while (x < W) {
      let c = g[y][x];
      if (locked && c) c = y < 20 && isSky(c) ? '#29366f' : y >= 20 ? '#1a1c2c' : '#333c57';
      let run = 1;
      while (x + run < W) {
        let n = g[y][x + run];
        if (locked && n) n = y < 20 && isSky(n) ? '#29366f' : y >= 20 ? '#1a1c2c' : '#333c57';
        if (n !== c) break;
        run++;
      }
      if (c) byColor.set(c, (byColor.get(c) ?? '') + `M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  }
  return [...byColor];
}
const SKY_SET = new Set(SKIES.flatMap(([a, b]) => [a, b]));
const isSky = (c: string) => SKY_SET.has(c);

const cache = new Map<string, [string, string][]>();

function PixelStadiumInner({
  id,
  capacity,
  locked = false,
  className = '',
}: {
  id: string;
  capacity: number;
  locked?: boolean;
  className?: string;
}) {
  const key = id + (locked ? ':l' : '');
  let paths = cache.get(key);
  if (!paths) {
    paths = toPaths(draw(id, capacity), locked);
    cache.set(key, paths);
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} shapeRendering="crispEdges" className={`block w-full h-auto ${className}`} aria-hidden>
      {paths.map(([c, d]) => (
        <path key={c} d={d} fill={c} />
      ))}
      {locked && (
        <text x="16" y="15" textAnchor="middle" fontFamily='"Press Start 2P"' fontSize="9" fill="#566c86">
          ?
        </text>
      )}
    </svg>
  );
}

export const PixelStadium = memo(PixelStadiumInner);
