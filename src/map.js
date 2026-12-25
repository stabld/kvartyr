// Mapy. Leaflet se stahuje, až když je mapa na obrazovce potřeba.
import { hasPlace } from './geo.js';
import { areaCenter } from './constants.js';
import { tr } from './i18n.js';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const AREA = { radius: 120, color: '#a8380f', weight: 2, fillOpacity: 0.18 };
// Musí odpovídat zaokrouhlení v databázi, asi 100 metrů.
export const blur = (n) => Math.round(n * 1000) / 1000;

let L;
let map;
let turn = 0;
const open = async (el, center, zoom) => {
  const mine = ++turn;
  if (!L) {
    const [lib] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
    L = lib.default ?? lib;
  }
  if (mine !== turn || !el.isConnected) return null;
  map?.remove();
  map = L.map(el, { scrollWheelZoom: false, zoomControl: false }).setView(center, zoom);
  map.attributionControl.setPrefix(false);
  L.control.zoom({ zoomInTitle: tr('Přiblížit'), zoomOutTitle: tr('Oddálit') }).addTo(map);
  L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(map);
  return map;
};

export const showPlace = async (el, x) => {
  const m = await open(el, [x.lat, x.lng], 15);
  if (m) L.circle([x.lat, x.lng], AREA).addTo(m);
};

// Výběr místa. Přesný bod neopustí prohlížeč, dál jde jen zaokrouhlený.
export const pickPlace = async (el, button, d, onPick) => {
  const start = hasPlace(d) ? [d.lat, d.lng] : areaCenter(d.city, d.area);
  const m = await open(el, start, 15);
  if (!m) return;
  let circle = hasPlace(d) ? L.circle(start, AREA).addTo(m) : null;
  const pick = ({ lat, lng }) => {
    const at = [blur(lat), blur(lng)];
    circle?.remove();
    circle = L.circle(at, AREA).addTo(m);
    onPick(...at);
  };
  m.on('click', (e) => pick(e.latlng));
  button.onclick = () => pick(m.getCenter());
};

// Přehled pokojů. Pokoje na stejném zaokrouhleném místě se rozestoupí, aby šlo klepnout na každý.
export const showAll = async (el, city, rows, label, href) => {
  const m = await open(el, areaCenter(city, ''), 13);
  if (!m) return;
  const used = {};
  const points = rows.map((x) => {
    const n = (used[`${x.lat},${x.lng}`] = (used[`${x.lat},${x.lng}`] ?? -1) + 1);
    const at = [x.lat - n * 0.0006, x.lng];
    const icon = L.divIcon({ className: 'pin', html: `<span>${label(x)}</span>`, iconSize: [0, 0] });
    L.marker(at, { icon, title: x.title, alt: x.title, keyboard: true }).addTo(m).on('click', () => { location.hash = href(x); });
    return at;
  });
  if (points.length) m.fitBounds(points, { padding: [50, 50], maxZoom: 15 });
};
