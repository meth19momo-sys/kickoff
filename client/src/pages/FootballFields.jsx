import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import directory from '../data/football-fields.json';

const DAKAR_CENTER = { lat: 14.74, lon: -17.35 };
const RADII = [2, 5, 10, 20, 50];
const TILE_SIZE = 256;

function project({ lat, lon }, zoom) {
  const scale = TILE_SIZE * (2 ** zoom);
  const safeLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sin = Math.sin((safeLat * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

function distanceKm(a, b) {
  const radians = (value) => (value * Math.PI) / 180;
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const value = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function buildMap(center, zoom, size, fields, userLocation) {
  if (!size.width || !size.height) return { tiles: [], markers: [], userMarker: null };
  const world = project(center, zoom);
  const origin = { x: world.x - size.width / 2, y: world.y - size.height / 2 };
  const tileCount = 2 ** zoom;
  const tiles = [];
  for (let tileX = Math.floor(origin.x / TILE_SIZE); tileX <= Math.floor((origin.x + size.width) / TILE_SIZE); tileX += 1) {
    for (let tileY = Math.floor(origin.y / TILE_SIZE); tileY <= Math.floor((origin.y + size.height) / TILE_SIZE); tileY += 1) {
      if (tileY < 0 || tileY >= tileCount) continue;
      const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
      tiles.push({
        key: `${zoom}/${tileX}/${tileY}`,
        src: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${tileY}.png`,
        left: tileX * TILE_SIZE - origin.x,
        top: tileY * TILE_SIZE - origin.y,
      });
    }
  }

  const buckets = new Map();
  for (const field of fields) {
    const point = project({ lat: field.lat, lon: field.lon }, zoom);
    const x = point.x - origin.x;
    const y = point.y - origin.y;
    if (x < -24 || x > size.width + 24 || y < -24 || y > size.height + 24) continue;
    const bucket = `${Math.floor(x / 46)}:${Math.floor(y / 46)}`;
    if (!buckets.has(bucket)) buckets.set(bucket, []);
    buckets.get(bucket).push({ field, x, y });
  }
  const markers = [...buckets.entries()].map(([key, points]) => ({
    key,
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    fields: points.map((point) => point.field),
    lat: points.reduce((sum, point) => sum + point.field.lat, 0) / points.length,
    lon: points.reduce((sum, point) => sum + point.field.lon, 0) / points.length,
  }));
  const userPoint = userLocation ? project(userLocation, zoom) : null;
  const userMarker = userPoint ? { x: userPoint.x - origin.x, y: userPoint.y - origin.y } : null;
  return { tiles, markers, userMarker };
}

function osmUrl(field) {
  return `https://www.openstreetmap.org/${field.osmType}/${field.osmId}#map=17/${field.lat}/${field.lon}`;
}

function displayName(field) {
  return field.name || `Terrain de football sans nom (${field.osmId})`;
}

function externalUrl(value) {
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export default function FootballFields() {
  const [location, setLocation] = useState(null);
  const [center, setCenter] = useState(DAKAR_CENTER);
  const [radius, setRadius] = useState(10);
  const [zoom, setZoom] = useState(10);
  const [selectedId, setSelectedId] = useState('');
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [size, setSize] = useState({ width: 0, height: 480 });
  const mapRef = useRef(null);

  useEffect(() => {
    const element = mapRef.current;
    if (!element) return undefined;
    const updateSize = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    updateSize();
    if (window.ResizeObserver) {
      const observer = new window.ResizeObserver(updateSize);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const nearby = useMemo(() => {
    if (!location) return [];
    return directory.fields
      .map((field) => ({ ...field, distance: distanceKm(location, { lat: field.lat, lon: field.lon }) }))
      .filter((field) => field.distance <= radius)
      .sort((a, b) => a.distance - b.distance);
  }, [location, radius]);
  const map = useMemo(
    () => buildMap(center, zoom, size, nearby, location),
    [center, zoom, size, nearby, location],
  );
  function useMyLocation() {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: coords.latitude, lon: coords.longitude };
        setLocation(point);
        setCenter(point);
        setZoom(12);
        setSelectedId('');
        setGeoBusy(false);
      },
      (error) => {
        setGeoError(error.code === 1
          ? 'Autorise la localisation dans ton navigateur pour afficher uniquement les terrains proches.'
          : 'Impossible de déterminer ta position. Réessaie dans un instant.');
        setGeoBusy(false);
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
    );
  }

  function chooseField(field) {
    setSelectedId(`${field.osmType}/${field.osmId}`);
    setCenter({ lat: field.lat, lon: field.lon });
    setZoom((current) => Math.max(current, 13));
  }

  function expandCluster(marker) {
    setCenter({ lat: marker.lat, lon: marker.lon });
    setZoom((current) => Math.min(current + 1, 16));
  }

  return (
    <div className="fields-page">
      <header className="fields-hero">
        <span className="kicker">Terrains près de toi</span>
        <h1>Trouve ton <em>terrain.</em></h1>
        <p>Active ta localisation et la carte affichera seulement les terrains de football dans le rayon choisi.</p>
        <button type="button" className="btn btn-primary btn-lg" onClick={useMyLocation} disabled={geoBusy}>
          <Icon name="pin" size={18} /> {geoBusy ? 'Recherche de ta position…' : location ? 'Actualiser ma position' : 'Utiliser ma position'}
        </button>
        {geoError && <p className="error fields-location-error" role="alert">{geoError}</p>}
      </header>

      <section className="fields-toolbar">
        <div><span className="kicker">Dakar · OpenStreetMap</span><strong>{location ? `${nearby.length} terrain${nearby.length === 1 ? '' : 's'} dans ${radius} km` : 'Active la localisation pour voir les terrains proches'}</strong></div>
        <label>Rayon
          <select value={radius} onChange={(event) => setRadius(Number(event.target.value))}>
            {RADII.map((value) => <option key={value} value={value}>{value} km</option>)}
          </select>
        </label>
      </section>

      <div className="fields-layout">
        <section className="fields-map-column">
          <div className="fields-map" ref={mapRef} aria-label="Carte des terrains de football proches">
            <div className="fields-map-tiles" aria-hidden="true">
              {map.tiles.map((tile) => <img key={tile.key} src={tile.src} alt="" draggable="false" style={{ left: tile.left, top: tile.top }} />)}
            </div>
            {map.markers.map((marker) => {
              const isCluster = marker.fields.length > 1;
              const field = marker.fields[0];
              return (
                <button
                  type="button"
                  key={marker.key}
                  className={`field-map-marker ${isCluster ? 'is-cluster' : ''} ${selectedId === `${field.osmType}/${field.osmId}` ? 'is-selected' : ''}`}
                  style={{ left: marker.x, top: marker.y }}
                  onClick={() => (isCluster ? expandCluster(marker) : chooseField(field))}
                  title={isCluster ? `${marker.fields.length} terrains proches · zoomer` : displayName(field)}
                  aria-label={isCluster ? `Zoomer sur ${marker.fields.length} terrains regroupés` : displayName(field)}
                >
                  {isCluster ? marker.fields.length : <Icon name="ball" size={16} />}
                </button>
              );
            })}
            {map.userMarker && <span className="field-map-user" style={{ left: map.userMarker.x, top: map.userMarker.y }} title="Ta position" />}
            {!location && (
              <div className="fields-map-gate">
                <span className="field-map-pin"><Icon name="pin" size={22} /></span>
                <strong>Ta position reste privée</strong>
                <p>Autorise la localisation pour filtrer les terrains à proximité.</p>
                <button type="button" className="btn btn-primary btn-sm" onClick={useMyLocation}>Activer la localisation</button>
              </div>
            )}
            {location && nearby.length === 0 && (
              <div className="fields-map-gate">
                <strong>Aucun terrain recensé dans ce rayon</strong>
                <p>Augmente le rayon pour élargir la recherche autour de ta position.</p>
              </div>
            )}
            <div className="fields-map-zoom">
              <button type="button" onClick={() => setZoom((current) => Math.min(current + 1, 16))} aria-label="Zoom avant">+</button>
              <button type="button" onClick={() => setZoom((current) => Math.max(current - 1, 9))} aria-label="Zoom arrière">−</button>
              {location && <button type="button" onClick={() => { setCenter(location); setZoom(12); }} aria-label="Recentrer sur ma position"><Icon name="target" size={16} /></button>}
            </div>
            <a className="fields-map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
          </div>
          <p className="fields-privacy-note">Ta position est utilisée dans ton navigateur et n’est pas enregistrée par Kickoff. OpenStreetMap reçoit les requêtes des tuiles correspondant à la zone affichée.</p>
        </section>

        <section className="fields-results">
          <div className="fields-results-head">
            <div><span className="kicker">Autour de toi</span><h2>{location ? 'Terrains à proximité' : 'La liste apparaîtra ici'}</h2></div>
            {location && <span className="fields-count">{nearby.length}</span>}
          </div>
          {!location ? (
            <div className="fields-empty"><Icon name="pin" size={22} /><p>Active ta localisation pour ne voir que les terrains proches de toi.</p></div>
          ) : nearby.length === 0 ? (
            <div className="fields-empty"><Icon name="target" size={22} /><p>Aucun terrain de football recensé à moins de {radius} km.</p></div>
          ) : (
            <div className="fields-list">
              {nearby.map((field) => {
                const key = `${field.osmType}/${field.osmId}`;
                const phone = field.phone ? field.phone.split(/[;,/]/)[0].trim() : '';
                return (
                  <article className={`field-card ${selectedId === key ? 'is-selected' : ''}`} key={key}>
                    <button type="button" className="field-card-heading" onClick={() => chooseField(field)}>
                      <span className="field-type-icon"><Icon name="ball" size={18} /></span>
                      <div><h3>{displayName(field)}</h3><span>{field.distance < 1 ? `${Math.round(field.distance * 1000)} m` : `${field.distance.toFixed(1)} km`} · {field.sport || 'football'}</span></div>
                    </button>
                    {field.address && <p className="field-address"><Icon name="pin" size={14} /> {field.address}</p>}
                    {field.fee && <p className="field-detail">Tarif indiqué : {field.fee}</p>}
                    {field.openingHours && <p className="field-detail">Horaires : {field.openingHours}</p>}
                    {field.access === 'private' && <span className="field-access-note">Accès privé — confirmer l’accès avant le déplacement</span>}
                    <div className="field-card-actions">
                      {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} onClick={(event) => event.stopPropagation()}><Icon name="whistle" size={14} /> {phone}</a>}
                      {field.whatsapp && <a href={/^https?:\/\//i.test(field.whatsapp) ? field.whatsapp : `https://wa.me/${field.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}><Icon name="send" size={14} /> WhatsApp</a>}
                      {field.email && <a href={`mailto:${field.email}`} onClick={(event) => event.stopPropagation()}>{field.email}</a>}
                      {field.website && <a href={externalUrl(field.website)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>Site officiel</a>}
                      {!phone && !field.whatsapp && !field.email && !field.website && <span className="field-contact-missing">Contact ou tarif non publié dans OpenStreetMap</span>}
                      <a className="field-osm-link" href={osmUrl(field)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>Carte et fiche <Icon name="arrowUpRight" size={14} /></a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <footer className="fields-source-note">
        <p>{directory.fields.length} terrains et équipements sportifs marqués football recensés dans la région de Dakar sur OpenStreetMap le {directory.queriedAt}. Le recensement collaboratif peut être incomplet; appelle avant de te déplacer pour vérifier l’accès et les tarifs.</p>
        <a href={directory.sourceUrl} target="_blank" rel="noreferrer">Contribuer aux données OpenStreetMap <Icon name="arrowUpRight" size={14} /></a>
      </footer>
    </div>
  );
}
