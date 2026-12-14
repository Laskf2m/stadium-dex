import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { MultiPolygon, Polygon } from 'geojson';
import landTopo from 'world-atlas/land-110m.json';
import { Loading, PageHeader } from '../components/Layout';
import { PixelStadium } from '../components/PixelStadium';
import { useStadiums, type IndexedStadium } from '../lib/data';
import { flag, fmtInt } from '../lib/format';
import { useSave } from '../lib/store';

// resolução "interna" do mapa: poucos pixels, ampliados sem suavização = pixel art
const RES_W = 192;
// altura proporcional à tela (mapa mais alto no celular em pé)
const RES_H = Math.round(
  Math.min(RES_W * 0.78, Math.max(110, (RES_W * (window.innerHeight - 330)) / Math.min(window.innerWidth, 1024))),
);

interface View {
  cx: number; // longitude central
  cy: number; // latitude central
  span: number; // graus de longitude visíveis
}

// regiões por limites [oeste, sul, leste, norte]
const BOXES: Record<string, [number, number, number, number]> = {
  MUNDO: [-135, -50, 165, 72],
  'AM. SUL': [-92, -56, -32, 13],
  'AM. NORTE': [-130, 7, -60, 58],
  EUROPA: [-12, 35, 40, 64],
  'ÁFRICA': [-20, -36, 52, 38],
  'ÁSIA': [35, -10, 150, 55],
  OCEANIA: [110, -48, 180, 0],
};
function fit([w, s, e, n]: [number, number, number, number]): View {
  return { cx: (w + e) / 2, cy: (s + n) / 2, span: Math.min(360, Math.max(e - w, ((n - s) * RES_W) / RES_H)) };
}
const REGIONS = Object.fromEntries(Object.entries(BOXES).map(([k, b]) => [k, fit(b)]));

const OCEAN = [41, 54, 111];
const OCEAN2 = [37, 48, 100];
const LAND = [56, 183, 100];
const LAND2 = [37, 113, 121];

let rings: [number, number][][] | null = null;
function getRings() {
  if (rings) return rings;
  const topo = landTopo as unknown as Topology<{ land: GeometryCollection }>;
  const fc = feature(topo, topo.objects.land) as unknown as { features: { geometry: Polygon | MultiPolygon }[] };
  rings = [];
  for (const f of fc.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys)
      for (const ring of poly) {
        // "desenrola" longitudes que cruzam o antimeridiano
        const out: [number, number][] = [];
        let prev = ring[0][0];
        let off = 0;
        for (const [lng, lat] of ring) {
          if (lng - prev > 180) off -= 360;
          else if (prev - lng > 180) off += 360;
          prev = lng;
          out.push([lng + off, lat]);
        }
        rings.push(out);
      }
  }
  return rings;
}

export default function MapPage() {
  const { all, loading } = useStadiums();
  const save = useSave();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>(() => ({ ...REGIONS.MUNDO }));
  const [selected, setSelected] = useState<IndexedStadium | null>(null);
  const [showAll, setShowAll] = useState(true);

  const points = useMemo(
    () => all.filter((s) => s.lat != null && s.lng != null) as (IndexedStadium & { lat: number; lng: number })[],
    [all],
  );
  const visited = useMemo(() => points.filter((s) => save.visits[s.id]), [points, save.visits]);
  const countries = useMemo(() => new Set(visited.map((s) => s.country)).size, [visited]);

  const project = useCallback(
    (lng: number, lat: number) => {
      const k = RES_W / view.span;
      let dx = lng - view.cx;
      if (view.span < 300) dx = ((((dx + 180) % 360) + 360) % 360) - 180; // menor caminho
      return [RES_W / 2 + dx * k, RES_H / 2 - (lat - view.cy) * k] as const;
    },
    [view],
  );

  // desenho
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, RES_W, RES_H);
    const k = RES_W / view.span;
    ctx.fillStyle = '#000';
    for (const ring of getRings()) {
      for (const shift of [-360, 0, 360]) {
        ctx.beginPath();
        ring.forEach(([lng, lat], i) => {
          const x = RES_W / 2 + (lng + shift - view.cx) * k;
          const y = RES_H / 2 - (lat - view.cy) * k;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.closePath();
        ctx.fill();
      }
    }
    // binariza e pinta em estilo pixel (costa mais escura, ondinhas no mar)
    const img = ctx.getImageData(0, 0, RES_W, RES_H);
    const a = new Uint8Array(RES_W * RES_H);
    for (let i = 0; i < a.length; i++) a[i] = img.data[i * 4 + 3] > 110 ? 1 : 0;
    for (let y = 0; y < RES_H; y++)
      for (let x = 0; x < RES_W; x++) {
        const i = y * RES_W + x;
        let col: number[];
        if (a[i]) {
          const coast =
            (x > 0 && !a[i - 1]) || (x < RES_W - 1 && !a[i + 1]) || (y > 0 && !a[i - RES_W]) || (y < RES_H - 1 && !a[i + RES_W]);
          col = coast ? LAND2 : LAND;
        } else {
          col = (x + y * 3) % 11 === 0 && y % 4 === 0 ? OCEAN2 : OCEAN;
        }
        img.data[i * 4] = col[0];
        img.data[i * 4 + 1] = col[1];
        img.data[i * 4 + 2] = col[2];
        img.data[i * 4 + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);

    const px = (x: number, y: number, color: string, size = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x) - Math.floor(size / 2), Math.floor(y) - Math.floor(size / 2), size, size);
    };
    if (showAll)
      for (const s of points) {
        if (save.visits[s.id]) continue;
        const [x, y] = project(s.lng, s.lat);
        if (x >= 0 && x < RES_W && y >= 0 && y < RES_H) px(x, y, '#257179', 1);
      }
    const size = view.span <= 60 ? 3 : 2;
    for (const s of visited) {
      const [x, y] = project(s.lng, s.lat);
      if (x < -2 || x > RES_W + 2 || y < -2 || y > RES_H + 2) continue;
      px(x, y, '#1a1c2c', size + 2);
      px(x, y, '#ffcd75', size);
    }
    if (selected && selected.lat != null && selected.lng != null) {
      const [x, y] = project(selected.lng, selected.lat);
      ctx.fillStyle = '#b13e53';
      ctx.fillRect(Math.floor(x) - 4, Math.floor(y), 9, 1);
      ctx.fillRect(Math.floor(x), Math.floor(y) - 4, 1, 9);
    }
  }, [view, points, visited, save.visits, showAll, selected, project]);

  // gestos: arrastar, pinça, roda do mouse, toque pra selecionar
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; pinch?: number }>({ moved: 0 });

  const zoom = (factor: number) =>
    setView((v) => ({ ...v, span: Math.min(360, Math.max(3, v.span * factor)) }));

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { moved: 0 };
    if (pointers.current.size === 2) {
      const [p1, p2] = [...pointers.current.values()];
      gesture.current.pinch = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !canvas.current) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    const cssW = canvas.current.clientWidth;
    if (pointers.current.size === 2 && gesture.current.pinch) {
      const [p1, p2] = [...pointers.current.values()];
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const f = gesture.current.pinch / d;
      gesture.current.pinch = d;
      gesture.current.moved += 99;
      zoom(f);
      return;
    }
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    gesture.current.moved += Math.abs(dx) + Math.abs(dy);
    setView((v) => {
      const degPerCss = v.span / cssW;
      let cx = v.cx - dx * degPerCss;
      cx = ((((cx + 180) % 360) + 360) % 360) - 180;
      const cy = Math.max(-75, Math.min(80, v.cy + dy * degPerCss));
      return { ...v, cx, cy };
    });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0 || gesture.current.moved > 8 || !canvas.current) return;
    // toque: estádio mais próximo (prioriza visitados)
    const rect = canvas.current.getBoundingClientRect();
    const scale = rect.width / RES_W;
    const tx = (e.clientX - rect.left) / scale;
    const ty = (e.clientY - rect.top) / scale;
    const radius = 14 / scale;
    let best: IndexedStadium | null = null;
    let bestD = Infinity;
    for (const s of points) {
      if (!showAll && !save.visits[s.id]) continue;
      const [x, y] = project(s.lng, s.lat);
      const d = Math.hypot(x - tx, y - ty) - (save.visits[s.id] ? radius * 0.5 : 0);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    setSelected(bestD < radius ? best : null);
  };

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2);
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, [loading]);

  const fitMine = () => {
    if (!visited.length) return;
    const lngs = visited.map((s) => s.lng);
    const lats = visited.map((s) => s.lat);
    const [minX, maxX, minY, maxY] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
    const padX = Math.max(4, (maxX - minX) * 0.15);
    const padY = Math.max(3, (maxY - minY) * 0.15);
    setView(fit([minX - padX, minY - padY, maxX + padX, maxY + padY]));
  };

  if (loading) return <Loading />;

  return (
    <div>
      <PageHeader title="MAPA-MÚNDI" />
      <div className="p-3 space-y-3">
        <div className="flex gap-1 overflow-x-auto no-scrollbar -mx-1 px-1">
          {Object.entries(REGIONS).map(([name, v]) => (
            <button key={name} className="px-chip" data-on={view.cx === v.cx && view.cy === v.cy && view.span === v.span} onClick={() => setView({ ...v })}>
              {name}
            </button>
          ))}
          {visited.length > 0 && (
            <button className="px-chip !bg-gold/80 !text-night" onClick={fitMine}>
              MEUS
            </button>
          )}
        </div>

        <div className="relative px-border" style={{ ['--b' as string]: '#566c86' }}>
          <canvas
            ref={canvas}
            width={RES_W}
            height={RES_H}
            className="w-full h-auto pixelated touch-none cursor-grab active:cursor-grabbing block"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
          />
          <div className="absolute right-2 top-2 flex flex-col gap-1">
            <button className="px-btn-ghost !p-0 w-8 h-8 !text-[12px]" onClick={() => zoom(1 / 1.6)} aria-label="Aproximar">
              +
            </button>
            <button className="px-btn-ghost !p-0 w-8 h-8 !text-[12px]" onClick={() => zoom(1.6)} aria-label="Afastar">
              −
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-lg text-silver px-1">
          <span>
            <span className="inline-block w-3 h-3 bg-gold mr-1 align-middle" /> visitados ({visited.length})
          </span>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="accent-gold w-4 h-4" />
            <span className="inline-block w-2 h-2 bg-teal" /> mostrar todos
          </label>
        </div>

        {selected ? (
          <Link to={`/estadio/${selected.id}`} className="px-panel p-3 flex gap-3 items-center">
            <div className="w-24 shrink-0">
              <PixelStadium id={selected.id} capacity={selected.capacity} locked={!save.visits[selected.id]} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="leading-tight text-xl">{selected.name}</div>
              <div className="text-silver text-lg truncate">
                {flag(selected.countryCode)} {selected.city || selected.country}
              </div>
              <div className="text-silver text-lg">{fmtInt(selected.capacity)} lugares</div>
              <div className={`font-pixel text-[7px] mt-1 ${save.visits[selected.id] ? 'text-lime' : 'text-gold'}`}>
                {save.visits[selected.id] ? '✔ COLADA' : 'VER FIGURINHA ▸'}
              </div>
            </div>
          </Link>
        ) : (
          <div className="px-panel p-3 text-center text-silver text-lg">
            {visited.length ? (
              <>
                <span className="text-gold">{visited.length}</span> estádios em <span className="text-gold">{countries}</span>{' '}
                {countries === 1 ? 'país' : 'países'}. Toque num ponto para ver o estádio.
              </>
            ) : (
              'Arraste, dê zoom e toque num ponto para ver o estádio.'
            )}
          </div>
        )}
      </div>
    </div>
  );
}
