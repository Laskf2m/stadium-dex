import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/Layout';
import { useStadiums } from '../lib/data';
import { actions } from '../lib/store';
import { CONTINENTS, type Continent } from '../lib/types';

export default function AddStadium() {
  const nav = useNavigate();
  const { all } = useStadiums();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [continent, setContinent] = useState<Continent | ''>('');
  const [capacity, setCapacity] = useState('');
  const [opened, setOpened] = useState('');
  const [teams, setTeams] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [geoMsg, setGeoMsg] = useState('');

  // países conhecidos → preenche código e continente sozinho
  const known = useMemo(() => {
    const m = new Map<string, { code: string; continent: Continent }>();
    all.forEach((s) => !m.has(s.country) && m.set(s.country, { code: s.countryCode, continent: s.continent }));
    return m;
  }, [all]);

  const onCountry = (v: string) => {
    setCountry(v);
    const k = known.get(v);
    if (k) setContinent(k.continent);
  };

  const useLocation = () => {
    if (!navigator.geolocation) return setGeoMsg('Localização indisponível.');
    setGeoMsg('Buscando…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(p.coords.latitude.toFixed(5));
        setLng(p.coords.longitude.toFixed(5));
        setGeoMsg('');
      },
      () => setGeoMsg('Não foi possível obter a localização.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const latN = lat === '' ? null : Number(lat.replace(',', '.'));
  const lngN = lng === '' ? null : Number(lng.replace(',', '.'));
  const coordsOk =
    (latN == null && lngN == null) ||
    (latN != null && lngN != null && Math.abs(latN) <= 90 && Math.abs(lngN) <= 180 && !isNaN(latN) && !isNaN(lngN));
  const valid = name.trim() && country.trim() && continent && coordsOk;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const s = actions.addCustomStadium({
      name: name.trim(),
      city: city.trim(),
      country: country.trim(),
      countryCode: known.get(country.trim())?.code ?? '',
      continent: continent as Continent,
      capacity: Math.max(0, Number(capacity) || 0),
      opened: opened ? Number(opened) : null,
      teams: teams
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      lat: latN,
      lng: lngN,
    });
    nav(`/estadio/${s.id}`, { replace: true });
  };

  return (
    <div>
      <PageHeader title="NOVO ESTÁDIO" back />
      <form onSubmit={submit} className="p-4 space-y-4 max-w-lg mx-auto">
        <p className="text-silver text-lg leading-tight">
          Cadastre um estádio que não está no álbum. Ele vira uma figurinha extra no fim da coleção.
        </p>
        <label className="block">
          <span className="px-label">Nome *</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="px-input" placeholder="Estádio do Bairro" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="px-label">Cidade</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} className="px-input" />
          </label>
          <label className="block">
            <span className="px-label">País *</span>
            <input required list="countries" value={country} onChange={(e) => onCountry(e.target.value)} className="px-input" />
            <datalist id="countries">
              {[...known.keys()].sort().map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="block">
          <span className="px-label">Continente *</span>
          <select required value={continent} onChange={(e) => setContinent(e.target.value as Continent)} className="px-input">
            <option value="">Escolha…</option>
            {CONTINENTS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="px-label">Capacidade</span>
            <input inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value.replace(/\D/g, ''))} className="px-input" placeholder="12000" />
          </label>
          <label className="block">
            <span className="px-label">Inauguração</span>
            <input inputMode="numeric" maxLength={4} value={opened} onChange={(e) => setOpened(e.target.value.replace(/\D/g, ''))} className="px-input" placeholder="1950" />
          </label>
        </div>
        <label className="block">
          <span className="px-label">Times (separados por vírgula)</span>
          <input value={teams} onChange={(e) => setTeams(e.target.value)} className="px-input" />
        </label>
        <div>
          <span className="px-label">Localização (para aparecer no mapa)</span>
          <div className="grid grid-cols-2 gap-3">
            <input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} className="px-input" placeholder="Latitude" />
            <input inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} className="px-input" placeholder="Longitude" />
          </div>
          <button type="button" onClick={useLocation} className="text-sky underline text-lg mt-1">
            📍 usar minha localização atual
          </button>
          {geoMsg && <span className="text-silver text-lg ml-2">{geoMsg}</span>}
          {!coordsOk && <p className="text-brick text-lg">Coordenadas inválidas.</p>}
        </div>
        <button type="submit" disabled={!valid} className="px-btn-gold w-full !py-4">
          CRIAR FIGURINHA
        </button>
      </form>
    </div>
  );
}
