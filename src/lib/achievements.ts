import type { IndexedStadium } from './data';
import type { Game, SaveData } from './types';
import { CONTINENTS } from './types';

export type Category = 'COLEÇÃO' | 'VIAGEM' | 'ESTÁDIOS' | 'JOGOS' | 'TORCIDA' | 'DIÁRIO';
export const CATEGORIES: Category[] = ['COLEÇÃO', 'VIAGEM', 'ESTÁDIOS', 'JOGOS', 'TORCIDA', 'DIÁRIO'];

export interface Achievement {
  id: string;
  cat: Category;
  icon: string;
  title: string;
  desc: string;
  /** progresso atual / alvo */
  progress: [number, number];
  done: boolean;
}

const hasScore = (g: Game) => g.homeScore != null && g.awayScore != null;
const outcome = (g: Game) => {
  if (!g.supported || !hasScore(g)) return null;
  const mine = g.supported === 'home' ? g.homeScore! : g.awayScore!;
  const theirs = g.supported === 'home' ? g.awayScore! : g.homeScore!;
  return mine > theirs ? 'V' : mine < theirs ? 'D' : 'E';
};
const norm = (s: string) => s.trim().toLowerCase();
const dayNum = (d: string) => Math.floor(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000);

const THIS_YEAR = new Date().getFullYear();

export function computeAchievements(save: SaveData, byId: Map<string, IndexedStadium>, all: IndexedStadium[]): Achievement[] {
  const visited = Object.keys(save.visits)
    .map((id) => byId.get(id))
    .filter((s): s is IndexedStadium => !!s);
  const n = visited.length;
  const countries = new Set(visited.map((s) => s.country));
  const continents = new Set(visited.map((s) => s.continent));
  const cities = new Set(visited.filter((s) => s.city).map((s) => s.city + '|' + s.country));
  const perCity = new Map<string, number>();
  visited.forEach((s) => s.city && perCity.set(s.city + '|' + s.country, (perCity.get(s.city + '|' + s.country) ?? 0) + 1));
  const maxCity = Math.max(0, ...perCity.values());

  const games = [...save.games].sort((a, b) => a.date.localeCompare(b.date));
  const g = games.length;
  const perStadium = new Map<string, number>();
  games.forEach((x) => perStadium.set(x.stadiumId, (perStadium.get(x.stadiumId) ?? 0) + 1));
  const maxSame = Math.max(0, ...perStadium.values());
  const scored = games.filter(hasScore);
  const goals = scored.map((x) => x.homeScore! + x.awayScore!);
  const totalGoals = goals.reduce((a, b) => a + b, 0);
  const maxGoals = Math.max(0, ...goals);
  const zeroZero = scored.some((x) => x.homeScore === 0 && x.awayScore === 0);
  const outs = games.map(outcome);
  const wins = outs.filter((o) => o === 'V').length;
  const losses = outs.filter((o) => o === 'D').length;
  const draws = outs.filter((o) => o === 'E').length;
  const bigWin = games.some((x) => outcome(x) === 'V' && Math.abs(x.homeScore! - x.awayScore!) >= 4);
  const awayWin = games.some((x) => x.supported === 'away' && outcome(x) === 'V');
  // invencibilidade: maior sequência sem derrota do seu time
  let run = 0;
  let unbeaten = 0;
  for (const o of outs) {
    if (!o) continue;
    run = o === 'D' ? 0 : run + 1;
    unbeaten = Math.max(unbeaten, run);
  }
  const years = new Set(games.map((x) => x.date.slice(0, 4)));
  const perYear = new Map<string, number>();
  games.forEach((x) => perYear.set(x.date.slice(0, 4), (perYear.get(x.date.slice(0, 4)) ?? 0) + 1));
  const maxYear = Math.max(0, ...perYear.values());
  const days = [...new Set(games.map((x) => dayNum(x.date)))].sort((a, b) => a - b);
  const sameDay = games.length > new Set(games.map((x) => x.date)).size;
  const backToBack = days.some((d, i) => i > 0 && d - days[i - 1] === 1);
  const matchups = new Map<string, number>();
  games.forEach((x) => {
    const k = [norm(x.home), norm(x.away)].sort().join('×');
    matchups.set(k, (matchups.get(k) ?? 0) + 1);
  });
  const classic = Math.max(0, ...matchups.values());
  const teamsSeen = new Set(games.flatMap((x) => [norm(x.home), norm(x.away)]));
  const comps = new Set(games.map((x) => x.competition && norm(x.competition)).filter(Boolean));
  const rated5 = games.some((x) => x.rating === 5);
  const notes = games.filter((x) => x.note && x.note.length > 3).length;
  const visitNotes = Object.values(save.visits).filter((v) => v.note && v.note.length > 3).length;
  const gameCountries = new Set(games.map((x) => byId.get(x.stadiumId)?.country).filter(Boolean));

  // estádios
  const top10 = [...all].sort((a, b) => b.capacity - a.capacity).slice(0, 10);
  const top10Visited = top10.filter((s) => save.visits[s.id]).length;
  const legendary = visited.filter((s) => s.capacity >= 80000).length;
  const rarities = new Set(visited.map((s) => (s.capacity >= 80000 ? 4 : s.capacity >= 50000 ? 3 : s.capacity >= 25000 ? 2 : 1)));
  const crowd = visited.reduce((a, s) => a + s.capacity, 0);
  const oldest = Math.min(9999, ...visited.map((s) => s.opened ?? 9999));
  const decades = new Set(visited.filter((s) => s.opened && s.opened <= THIS_YEAR).map((s) => Math.floor(s.opened! / 10)));

  // países completos (mín. 3 estádios)
  const perCountry = new Map<string, number>();
  all.forEach((s) => perCountry.set(s.country, (perCountry.get(s.country) ?? 0) + 1));
  const visitedPerCountry = new Map<string, number>();
  visited.forEach((s) => visitedPerCountry.set(s.country, (visitedPerCountry.get(s.country) ?? 0) + 1));
  const completed = [...visitedPerCountry].filter(([c, k]) => k >= 3 && k === perCountry.get(c)).length;
  const maxInCountry = Math.max(0, ...visitedPerCountry.values());

  const b = (v: boolean): [number, number] => [v ? 1 : 0, 1];
  const cont = (c: string) => visited.some((s) => s.continent === c);

  const list: Omit<Achievement, 'done'>[] = [
    // COLEÇÃO
    { id: 'first', cat: 'COLEÇÃO', icon: '⚽', title: 'ESTREIA', desc: 'Cole sua primeira figurinha', progress: [n, 1] },
    { id: 'ten', cat: 'COLEÇÃO', icon: '🎟️', title: 'TURISTA', desc: 'Visite 10 estádios', progress: [n, 10] },
    { id: 'quarter', cat: 'COLEÇÃO', icon: '🧳', title: 'PEREGRINO', desc: 'Visite 25 estádios', progress: [n, 25] },
    { id: 'fifty', cat: 'COLEÇÃO', icon: '📒', title: 'COLECIONADOR', desc: 'Visite 50 estádios', progress: [n, 50] },
    { id: 'hundred', cat: 'COLEÇÃO', icon: '👑', title: 'LENDA', desc: 'Visite 100 estádios', progress: [n, 100] },
    { id: 'twohundred', cat: 'COLEÇÃO', icon: '🏆', title: 'HALL DA FAMA', desc: 'Visite 250 estádios', progress: [n, 250] },
    { id: 'country', cat: 'COLEÇÃO', icon: '🏁', title: 'PAÍS ZERADO', desc: 'Complete todos os estádios de um país (mín. 3)', progress: [completed, 1] },
    { id: 'country3', cat: 'COLEÇÃO', icon: '🎖️', title: 'TRÍPLICE COROA', desc: 'Complete 3 países', progress: [completed, 3] },
    { id: 'manual', cat: 'COLEÇÃO', icon: '✏️', title: 'CARTÓGRAFO', desc: 'Cadastre um estádio que faltava no álbum', progress: [save.customStadiums.length, 1] },
    // VIAGEM
    { id: 'countries5', cat: 'VIAGEM', icon: '🗺️', title: 'MOCHILEIRO', desc: 'Estádios em 5 países', progress: [countries.size, 5] },
    { id: 'countries20', cat: 'VIAGEM', icon: '✈️', title: 'PASSAPORTE CHEIO', desc: 'Estádios em 20 países', progress: [countries.size, 20] },
    { id: 'countries50', cat: 'VIAGEM', icon: '🌐', title: 'EMBAIXADOR', desc: 'Estádios em 50 países', progress: [countries.size, 50] },
    { id: 'cont3', cat: 'VIAGEM', icon: '🌎', title: 'CIDADÃO DO MUNDO', desc: 'Estádios em 3 continentes', progress: [continents.size, 3] },
    { id: 'cont6', cat: 'VIAGEM', icon: '🌍', title: 'VOLTA AO MUNDO', desc: 'Estádios nos 6 continentes', progress: [continents.size, CONTINENTS.length] },
    { id: 'sa', cat: 'VIAGEM', icon: '🧉', title: 'HERMANO', desc: 'Um estádio na América do Sul', progress: b(cont('América do Sul')) },
    { id: 'na', cat: 'VIAGEM', icon: '🗽', title: 'NORTE-AMERICANO', desc: 'Um estádio na América do Norte', progress: b(cont('América do Norte')) },
    { id: 'eu', cat: 'VIAGEM', icon: '🏰', title: 'EUROTRIP', desc: 'Um estádio na Europa', progress: b(cont('Europa')) },
    { id: 'af', cat: 'VIAGEM', icon: '🦁', title: 'SAFÁRI', desc: 'Um estádio na África', progress: b(cont('África')) },
    { id: 'as', cat: 'VIAGEM', icon: '🏯', title: 'ORIENTE', desc: 'Um estádio na Ásia', progress: b(cont('Ásia')) },
    { id: 'oc', cat: 'VIAGEM', icon: '🦘', title: 'CANGURU', desc: 'Um estádio na Oceania', progress: b(cont('Oceania')) },
    { id: 'cities10', cat: 'VIAGEM', icon: '🏙️', title: 'NÔMADE', desc: 'Estádios em 10 cidades diferentes', progress: [cities.size, 10] },
    { id: 'samecity', cat: 'VIAGEM', icon: '📍', title: 'DONO DA CIDADE', desc: '3 estádios na mesma cidade', progress: [maxCity, 3] },
    { id: 'homeland', cat: 'VIAGEM', icon: '🏠', title: 'PRATA DA CASA', desc: '10 estádios no mesmo país', progress: [maxInCountry, 10] },
    // ESTÁDIOS
    { id: 'giant', cat: 'ESTÁDIOS', icon: '🏟️', title: 'GIGANTE', desc: 'Visite um estádio com 80 mil lugares ou mais', progress: [legendary, 1] },
    { id: 'legend5', cat: 'ESTÁDIOS', icon: '⭐', title: 'CAÇADOR DE LENDÁRIAS', desc: 'Visite 5 estádios lendários (80 mil+)', progress: [legendary, 5] },
    { id: 'top10', cat: 'ESTÁDIOS', icon: '🔟', title: 'TOP 10', desc: 'Visite 3 dos 10 maiores estádios do álbum', progress: [top10Visited, 3] },
    { id: 'rarities', cat: 'ESTÁDIOS', icon: '🌈', title: 'TODAS AS RARIDADES', desc: 'Tenha figurinhas comum, rara, épica e lendária', progress: [rarities.size, 4] },
    { id: 'small', cat: 'ESTÁDIOS', icon: '🏡', title: 'CAMPO DE BAIRRO', desc: 'Visite um estádio com menos de 10 mil lugares', progress: b(visited.some((s) => s.capacity < 10000)) },
    { id: 'old', cat: 'ESTÁDIOS', icon: '🏛️', title: 'CENTENÁRIO', desc: 'Visite um estádio inaugurado antes de 1925', progress: b(oldest < 1925) },
    { id: 'ancient', cat: 'ESTÁDIOS', icon: '📜', title: 'ARQUEÓLOGO', desc: 'Visite um estádio inaugurado antes de 1900', progress: b(oldest < 1900) },
    { id: 'new', cat: 'ESTÁDIOS', icon: '✨', title: 'CHEIRO DE NOVO', desc: 'Visite um estádio inaugurado em 2015 ou depois', progress: b(visited.some((s) => s.opened && s.opened >= 2015 && s.opened <= THIS_YEAR)) },
    { id: 'decades', cat: 'ESTÁDIOS', icon: '⏳', title: 'MÁQUINA DO TEMPO', desc: 'Estádios inaugurados em 5 décadas diferentes', progress: [decades.size, 5] },
    { id: 'works', cat: 'ESTÁDIOS', icon: '🚧', title: 'CAPACETE AMARELO', desc: 'Visite um estádio em obras', progress: b(visited.some((s) => s.works)) },
    { id: 'crowd', cat: 'ESTÁDIOS', icon: '👥', title: 'MULTIDÃO', desc: 'Some 1 milhão de lugares nos estádios visitados', progress: [crowd, 1_000_000] },
    // JOGOS
    { id: 'game1', cat: 'JOGOS', icon: '🎫', title: 'PRIMEIRO INGRESSO', desc: 'Registre seu primeiro jogo', progress: [g, 1] },
    { id: 'games10', cat: 'JOGOS', icon: '📣', title: 'ARQUIBANCADA', desc: 'Registre 10 jogos', progress: [g, 10] },
    { id: 'games50', cat: 'JOGOS', icon: '🎺', title: 'SÓCIO-TORCEDOR', desc: 'Registre 50 jogos', progress: [g, 50] },
    { id: 'games100', cat: 'JOGOS', icon: '💯', title: 'CENTENÁRIO DE JOGOS', desc: 'Registre 100 jogos', progress: [g, 100] },
    { id: 'goals', cat: 'JOGOS', icon: '🔥', title: 'CHUVA DE GOLS', desc: 'Veja um jogo com 6 gols ou mais', progress: [maxGoals, 6] },
    { id: 'goals100', cat: 'JOGOS', icon: '🥅', title: 'CEM GOLS', desc: 'Veja 100 gols ao vivo', progress: [totalGoals, 100] },
    { id: 'zero', cat: 'JOGOS', icon: '😴', title: 'ZERO A ZERO', desc: 'Sobreviva a um 0 a 0', progress: b(zeroZero) },
    { id: 'classic', cat: 'JOGOS', icon: '⚔️', title: 'CLÁSSICO', desc: 'Veja o mesmo confronto 3 vezes', progress: [classic, 3] },
    { id: 'teams', cat: 'JOGOS', icon: '🧢', title: 'ENCICLOPÉDIA', desc: 'Veja 30 times diferentes jogarem', progress: [teamsSeen.size, 30] },
    { id: 'comps', cat: 'JOGOS', icon: '🏅', title: 'MULTICAMPEONATO', desc: 'Jogos de 5 competições diferentes', progress: [comps.size, 5] },
    { id: 'gamecountries', cat: 'JOGOS', icon: '🛫', title: 'TORCEDOR INTERNACIONAL', desc: 'Veja jogos em 3 países', progress: [gameCountries.size, 3] },
    { id: 'loyal', cat: 'JOGOS', icon: '❤️', title: 'FIEL', desc: '5 jogos no mesmo estádio', progress: [maxSame, 5] },
    { id: 'season', cat: 'JOGOS', icon: '📅', title: 'TEMPORADA CHEIA', desc: '20 jogos no mesmo ano', progress: [maxYear, 20] },
    { id: 'veteran', cat: 'JOGOS', icon: '🧓', title: 'VETERANO', desc: 'Jogos em 5 anos diferentes', progress: [years.size, 5] },
    { id: 'marathon', cat: 'JOGOS', icon: '🏃', title: 'MARATONA', desc: 'Jogos em dias seguidos ou 2 no mesmo dia', progress: b(sameDay || backToBack) },
    // TORCIDA
    { id: 'lucky', cat: 'TORCIDA', icon: '🍀', title: 'PÉ QUENTE', desc: 'Veja seu time vencer 5 vezes', progress: [wins, 5] },
    { id: 'lucky25', cat: 'TORCIDA', icon: '🎉', title: 'TALISMÃ', desc: 'Veja seu time vencer 25 vezes', progress: [wins, 25] },
    { id: 'rout', cat: 'TORCIDA', icon: '💥', title: 'GOLEADA', desc: 'Veja seu time vencer por 4 gols ou mais', progress: b(bigWin) },
    { id: 'away', cat: 'TORCIDA', icon: '🚌', title: 'VISITANTE INDIGESTO', desc: 'Torça pelo visitante e saia com a vitória', progress: b(awayWin) },
    { id: 'unbeaten', cat: 'TORCIDA', icon: '🛡️', title: 'INVICTO', desc: '5 jogos seguidos sem ver seu time perder', progress: [unbeaten, 5] },
    { id: 'draws', cat: 'TORCIDA', icon: '🤝', title: 'EMPATE TÉCNICO', desc: 'Veja 3 empates do seu time', progress: [draws, 3] },
    { id: 'jinx', cat: 'TORCIDA', icon: '🐈‍⬛', title: 'PÉ FRIO', desc: 'Veja seu time perder 5 vezes (acontece!)', progress: [losses, 5] },
    // DIÁRIO
    { id: 'rated', cat: 'DIÁRIO', icon: '🌟', title: 'CRÍTICO', desc: 'Dê nota 5 a um jogo', progress: b(rated5) },
    { id: 'notes', cat: 'DIÁRIO', icon: '📝', title: 'CRONISTA', desc: 'Escreva anotações em 10 jogos', progress: [notes, 10] },
    { id: 'visitnotes', cat: 'DIÁRIO', icon: '📸', title: 'MEMÓRIAS', desc: 'Escreva anotações em 5 visitas a estádios', progress: [visitNotes, 5] },
  ];
  return list.map((a) => ({ ...a, done: a.progress[0] >= a.progress[1] }));
}
