#!/usr/bin/env node
/**
 * Gera a base de partidas usada pelo "Ler lista de jogos" (public/data/matches/<ano>.json).
 *
 * Fontes (dados abertos, baixados do GitHub):
 *  - openfootball/football.json: ligas nacionais (Premier League, La Liga, Serie A, Brasileirão,
 *    Libertadores, MLS…) desde 2010 — domínio público
 *  - openfootball/champions-league: Champions, Europa e Conference League (+ eliminatórias) — domínio público
 *  - openfootball/worldcup.json: Mundial de Clubes — domínio público
 *  - martj42/international_results: jogos de seleções (Copa do Mundo, Copa América, Euro,
 *    eliminatórias, amistosos…) com cidade e pênaltis — CC0
 *
 * Uso: node scripts/fetch-matches.mjs   (precisa do git)
 *
 * Formato de cada arquivo (compacto, um por ano):
 *  { teams: ["Nome|apelido…"], comps: ["Premier League"], cities: ["Miami Gardens"],
 *    m: [[mês*100+dia, time1, time2, gols1, gols2, competição, fase, pênaltis "4-3"|"" , cidade|-1, prorrogação 0|1]] }
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public/data/matches');
const FIRST_YEAR = 2000;
const TODAY = new Date().toISOString().slice(0, 10);

const SOURCES = {
  fj: 'https://github.com/openfootball/football.json',
  cl: 'https://github.com/openfootball/champions-league',
  wc: 'https://github.com/openfootball/worldcup.json',
  intl: 'https://github.com/martj42/international_results',
};

/** clone raso (só a última versão) */
function download(url, dir) {
  for (let attempt = 1; ; attempt++) {
    try {
      execFileSync('git', ['clone', '-q', '--depth', '1', url, dir], { stdio: 'inherit' });
      return dir;
    } catch (e) {
      fs.rmSync(dir, { recursive: true, force: true });
      if (attempt >= 3) throw e;
      console.warn(`  tentando de novo (${e.message})`);
    }
  }
}

// ─── nomes ───
/** "Paris Saint-Germain FC (FRA)" → "Paris Saint-Germain" */
const cleanClub = (n) =>
  n
    .replace(/\s*\([A-Z]{3}\)\s*$/, '')
    .replace(/\s+(FC|CF|SC|AFC|FK|SK|CD|AC|SSC|BC)$/i, '')
    .replace(/^(FC|AFC|CF|SC|FK|SK|SSC|Club|CR|SE|EC|CA|CD|RCD|AS|GD|CS)\s+/, '')
    .replace(/\s+(Calcio|FBC)$/, '')
    .trim();

const COMP_NAMES = {
  'en.1': 'Premier League', 'en.2': 'Championship', 'en.3': 'League One', 'en.4': 'League Two',
  'es.1': 'La Liga', 'es.2': 'La Liga 2', 'it.1': 'Serie A (Itália)', 'it.2': 'Serie B (Itália)',
  'de.1': 'Bundesliga', 'de.2': '2. Bundesliga', 'de.3': '3. Liga', 'de.cup': 'Copa da Alemanha',
  'fr.1': 'Ligue 1', 'fr.2': 'Ligue 2', 'pt.1': 'Liga Portugal', 'nl.1': 'Eredivisie', 'be.1': 'Pro League (Bélgica)',
  'sco.1': 'Premiership (Escócia)', 'tr.1': 'Süper Lig', 'tr.2': '1. Lig (Turquia)', 'gr.1': 'Super League (Grécia)',
  'at.1': 'Bundesliga (Áustria)', 'at.2': '2. Liga (Áustria)', 'at.cup': 'Copa da Áustria', 'ch.1': 'Super League (Suíça)',
  'ch.2': 'Challenge League (Suíça)', 'cz.1': 'Liga Tcheca', 'hu.1': 'Liga Húngara', 'ru.1': 'Premier League (Rússia)',
  'ru.2': '1. Liga (Rússia)', 'br.1': 'Brasileirão', 'br.2': 'Série B', 'ar.1': 'Liga Argentina', 'co.1': 'Liga Colombiana',
  'mx.1': 'Liga MX', mls: 'MLS', 'copa.l': 'Libertadores', 'jp.1': 'J1 League', 'cn.1': 'Super League (China)',
  'au.1': 'A-League', 'ma.1': 'Botola (Marrocos)', 'eg.1': 'Liga Egípcia', 'dz.1': 'Liga Argelina', 'uefa.cl': 'Champions League',
};
const TXT_COMPS = {
  cl: 'Champions League', clq: 'Champions League (eliminatórias)', el: 'Europa League', elq: 'Europa League (eliminatórias)',
  conf: 'Conference League', confq: 'Conference League (eliminatórias)',
};
const INTL_COMPS = {
  'FIFA World Cup': 'Copa do Mundo', 'FIFA World Cup qualification': 'Eliminatórias da Copa', 'Copa América': 'Copa América',
  'UEFA Euro': 'Eurocopa', 'UEFA Euro qualification': 'Eliminatórias da Euro', 'UEFA Nations League': 'Liga das Nações',
  Friendly: 'Amistoso', 'African Cup of Nations': 'Copa Africana', 'AFC Asian Cup': 'Copa da Ásia', 'Gold Cup': 'Copa Ouro',
  'Confederations Cup': 'Copa das Confederações', 'CONCACAF Nations League': 'Liga das Nações da Concacaf',
};

/** seleções: nome em inglês → português (com o inglês como apelido pra busca) */
const dnEn = new Intl.DisplayNames(['en'], { type: 'region' });
const dnPt = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
const EN_TO_CODE = new Map();
for (let a = 65; a <= 90; a++)
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    try {
      const en = dnEn.of(code);
      if (en && en !== code) EN_TO_CODE.set(en, code);
    } catch {
      /* código inexistente */
    }
  }
const NATION_PT = {
  England: 'Inglaterra', Scotland: 'Escócia', Wales: 'País de Gales', 'Northern Ireland': 'Irlanda do Norte',
  'Ivory Coast': 'Costa do Marfim', 'DR Congo': 'RD Congo', 'Czech Republic': 'Tchéquia', 'Republic of Ireland': 'Irlanda',
  'United States': 'Estados Unidos', 'South Korea': 'Coreia do Sul', 'North Korea': 'Coreia do Norte', 'Cape Verde': 'Cabo Verde',
  'North Macedonia': 'Macedônia do Norte', Turkey: 'Turquia', 'China PR': 'China', Curaçao: 'Curaçao', Kosovo: 'Kosovo',
  Eswatini: 'Essuatíni', 'Bosnia and Herzegovina': 'Bósnia e Herzegovina', 'Trinidad and Tobago': 'Trinidad e Tobago',
};
const nationName = (en) => {
  const pt = NATION_PT[en] ?? (EN_TO_CODE.has(en) ? dnPt.of(EN_TO_CODE.get(en)) : null);
  return pt && pt !== en ? `${pt}|${en}` : en;
};

// ─── coleta ───
/** partidas: {date, t1, t2, s1, s2, comp, round, pen, city, aet} */
const all = [];
const add = (m) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date) || Number(m.date.slice(0, 4)) < FIRST_YEAR) return;
  if (m.date > TODAY) return; // jogo marcado, ainda não aconteceu
  if (!Number.isInteger(m.s1) || !Number.isInteger(m.s2)) return; // ainda não jogado
  all.push(m);
};

function readFootballJson(dir) {
  let n = 0;
  for (const season of fs.readdirSync(dir).sort()) {
    const sp = path.join(dir, season);
    if (!/^\d{4}/.test(season) || !fs.statSync(sp).isDirectory()) continue;
    for (const f of fs.readdirSync(sp)) {
      // a Champions vem do champions-league (com pênaltis); "-full" duplica a liga
      if (!f.endsWith('.json') || f.includes('-full') || f === 'uefa.cl.json') continue;
      const code = f.replace(/\.json$/, '');
      const j = JSON.parse(fs.readFileSync(path.join(sp, f), 'utf8'));
      const comp = COMP_NAMES[code] ?? String(j.name ?? code).replace(/\s+\d{4}(\/\d{2,4})?$/, '');
      const matches = j.matches ?? (j.rounds ?? []).flatMap((r) => r.matches.map((m) => ({ ...m, round: m.round ?? r.name })));
      for (const m of matches) {
        const sc = m.score;
        const ft = Array.isArray(sc) ? sc : (sc?.et ?? sc?.ft);
        if (!ft) continue;
        add({
          date: m.date, t1: cleanClub(m.team1), t2: cleanClub(m.team2), s1: ft[0], s2: ft[1], comp,
          round: m.round ?? '', pen: sc?.p ? `${sc.p[0]}-${sc.p[1]}` : '', city: m.ground?.split(',').pop()?.trim() ?? '', aet: !!sc?.et,
        });
        n++;
      }
    }
  }
  return n;
}

const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
function readFootballTxt(file, comp) {
  let n = 0;
  let year = 0;
  let month = 0;
  let date = '';
  let round = '';
  const header = fs.readFileSync(file, 'utf8');
  const y0 = header.match(/(\d{4})\/\d{2}/);
  if (y0) year = Number(y0[1]);
  for (const line of header.split(/\r?\n/)) {
    const st = line.match(/^▪\s*(.+)$/);
    if (st) {
      round = st[1].replace(/^Finals,\s*/, '').trim();
      continue;
    }
    const d = line.match(/^\s{1,3}(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Z][a-z]{2})\s+(\d{1,2})(?:\s+(\d{4}))?\s*$/);
    if (d) {
      const mo = MONTHS[d[1]];
      if (d[3]) year = Number(d[3]);
      else if (month && mo < month) year++;
      month = mo;
      date = `${year}-${String(mo).padStart(2, '0')}-${d[2].padStart(2, '0')}`;
      continue;
    }
    const m = line.match(/^\s+(?:\d{1,2}[:.]\d{2}\s+)?(.+?)\s+v\s+(.+?)\s{2,}(\d+-\d+.*)$/);
    if (!m || !date) continue;
    const res = m[3];
    const pen = res.match(/(\d+)-(\d+)\s+pen\./);
    const aet = res.match(/(\d+)-(\d+)\s+a\.e\.t\./);
    const ft = aet ?? res.match(/(\d+)-(\d+)/);
    add({ date, t1: cleanClub(m[1]), t2: cleanClub(m[2]), s1: Number(ft[1]), s2: Number(ft[2]), comp, round, pen: pen ? `${pen[1]}-${pen[2]}` : '', city: '', aet: !!aet });
    n++;
  }
  return n;
}

function readCsv(file) {
  const [head, ...rows] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const cols = head.split(',');
  return rows.map((r) => {
    // os campos não têm vírgula entre aspas nesse arquivo, exceto raros com aspas
    const vals = r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((v) => v.replace(/,$/, '').replace(/^"|"$/g, ''));
    return Object.fromEntries(cols.map((c, i) => [c, vals[i]]));
  });
}

function readInternational(dir) {
  const pens = new Map();
  for (const s of readCsv(path.join(dir, 'shootouts.csv'))) pens.set(`${s.date}|${s.home_team}|${s.away_team}`, s.winner);
  let n = 0;
  for (const r of readCsv(path.join(dir, 'results.csv'))) {
    const winner = pens.get(`${r.date}|${r.home_team}|${r.away_team}`);
    add({
      date: r.date, t1: nationName(r.home_team), t2: nationName(r.away_team), s1: Number(r.home_score), s2: Number(r.away_score),
      comp: INTL_COMPS[r.tournament] ?? r.tournament, round: '',
      // a fonte diz só quem ganhou nos pênaltis, não o placar
      pen: winner ? (winner === r.home_team ? 'V-' : '-V') : '', city: r.city, aet: false,
    });
    n++;
  }
  return n;
}

// ─── principal ───
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'matches-'));
try {
  const dirs = {};
  for (const [k, url] of Object.entries(SOURCES)) {
    console.log(`Baixando ${url}`);
    dirs[k] = download(url, path.join(tmp, k));
  }
  console.log('ligas (football.json):', readFootballJson(dirs.fj));
  let n = 0;
  for (const season of fs.readdirSync(dirs.cl)) {
    const sp = path.join(dirs.cl, season);
    if (!/^\d{4}-\d{2}$/.test(season)) continue;
    for (const f of fs.readdirSync(sp)) {
      const key = f.replace(/\.txt$/, '');
      if (TXT_COMPS[key]) n += readFootballTxt(path.join(sp, f), TXT_COMPS[key]);
    }
  }
  console.log('copas europeias:', n);
  n = 0;
  for (const season of fs.readdirSync(dirs.wc)) {
    const f = path.join(dirs.wc, season, 'clubworldcup.json');
    if (!fs.existsSync(f)) continue;
    for (const m of JSON.parse(fs.readFileSync(f, 'utf8')).matches) {
      const sc = m.score;
      const ft = sc?.et ?? sc?.ft;
      if (!ft) continue;
      add({ date: m.date, t1: cleanClub(m.team1), t2: cleanClub(m.team2), s1: ft[0], s2: ft[1], comp: 'Mundial de Clubes', round: m.round ?? '', pen: sc?.p ? sc.p.join('-') : '', city: m.ground?.split(',').pop()?.trim() ?? '', aet: !!sc?.et });
      n++;
    }
  }
  console.log('mundial de clubes:', n);
  console.log('seleções:', readInternational(dirs.intl));

  // sem repetição (mesma data + mesmos times)
  const seen = new Set();
  const uniq = all.filter((m) => {
    const k = `${m.date}|${m.t1}|${m.t2}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const byYear = new Map();
  for (const m of uniq) {
    const y = m.date.slice(0, 4);
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y).push(m);
  }
  const index = {};
  let bytes = 0;
  for (const [y, list] of [...byYear].sort()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    const dict = () => {
      const arr = [];
      const ids = new Map();
      return { arr, id: (s) => (ids.has(s) ? ids.get(s) : (ids.set(s, arr.length), arr.push(s), arr.length - 1)) };
    };
    const teams = dict();
    const comps = dict();
    const cities = dict();
    const rounds = dict();
    const m = list.map((x) => [
      Number(x.date.slice(5, 7)) * 100 + Number(x.date.slice(8, 10)),
      teams.id(x.t1), teams.id(x.t2), x.s1, x.s2, comps.id(x.comp), x.round ? rounds.id(x.round) : -1, x.pen, x.city ? cities.id(x.city) : -1, x.aet ? 1 : 0,
    ]);
    const json = JSON.stringify({ year: Number(y), teams: teams.arr, comps: comps.arr, rounds: rounds.arr, cities: cities.arr, m });
    fs.writeFileSync(path.join(OUT, `${y}.json`), json);
    index[y] = list.length;
    bytes += json.length;
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), years: index }));
  console.log(`\n${uniq.length} partidas em ${byYear.size} arquivos (${(bytes / 1048576).toFixed(1)} MB)`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
