import { lazy, Suspense } from 'react';
import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout, Loading } from './components/Layout';
import Album from './pages/Album';

const ContinentPage = lazy(() => import('./pages/ContinentPage'));
const CountryPage = lazy(() => import('./pages/CountryPage'));
const StadiumDetail = lazy(() => import('./pages/StadiumDetail'));
const GameForm = lazy(() => import('./pages/GameForm'));
const Games = lazy(() => import('./pages/Games'));
const ImportGames = lazy(() => import('./pages/ImportGames'));
const MapPage = lazy(() => import('./pages/MapPage'));
const Trophies = lazy(() => import('./pages/Trophies'));
const Menu = lazy(() => import('./pages/Menu'));
const AddStadium = lazy(() => import('./pages/AddStadium'));

// No modo "artifact" (iframe do Claude) as rotas ficam em memória, fora da URL.
const Router = import.meta.env.MODE === 'artifact' ? MemoryRouter : HashRouter;

export default function App() {
  return (
    <Router>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Album />} />
            <Route path="c/:continent" element={<ContinentPage />} />
            <Route path="c/:continent/:country" element={<CountryPage />} />
            <Route path="estadio/:id" element={<StadiumDetail />} />
            <Route path="jogo/novo" element={<GameForm />} />
            <Route path="jogo/:id" element={<GameForm />} />
            <Route path="jogos" element={<Games />} />
            <Route path="jogos/ler" element={<ImportGames />} />
            <Route path="mapa" element={<MapPage />} />
            <Route path="trofeus" element={<Trophies />} />
            <Route path="menu" element={<Menu />} />
            <Route path="novo-estadio" element={<AddStadium />} />
            <Route path="*" element={<Album />} />
          </Route>
        </Routes>
      </Suspense>
    </Router>
  );
}
