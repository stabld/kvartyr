// Vzdálenosti od přibližné polohy pokoje. Data připravuje scripts/geo.py, nic se neodhaduje mimo čas chůze.
const cache = {};
const loaded = {};
export const loadGeo = (city) => (cache[city] ??= fetch(`/geo/${city.toLowerCase()}.json`)
  .then((r) => { if (!r.ok) throw new Error(`geo ${r.status}`); return r.json(); })
  .then((data) => (loaded[city] = data))
  .catch((e) => { delete cache[city]; throw e; }));

export const hasPlace = (x) => x.lat != null && x.lng != null;
const meters = (x, lat, lng) => {
  const k = Math.PI / 180;
  return 6371000 * Math.hypot((lat - x.lat) * k, (lng - x.lng) * k * Math.cos(x.lat * k));
};
const nearest = (x, points) => points
  .map((p) => ({ p, m: meters(x, p.at(-2), p.at(-1)) }))
  .reduce((a, b) => (b.m < a.m ? b : a), { m: Infinity });
// Ulice nevedou přímo, proto o třetinu delší cesta. Chůze 4,8 km/h.
export const walk = (m) => Math.max(1, Math.ceil((m * 1.33) / 80));

// Nejbližší zastávka, obchod a fakulta, nebo null, když chybí poloha či data.
export const around = (x, school) => {
  const g = loaded[x.city];
  if (!g || !hasPlace(x)) return null;
  const own = g.school.filter(([s]) => s === school);
  const point = (points, name) => { const { p, m } = nearest(x, points); return { name: name(p), m, min: walk(m) }; };
  return {
    tram: point(g.tram, (p) => p[0]),
    bus: point(g.bus, (p) => p[0]),
    shop: point(g.shop, (p) => p[0]),
    school: point(own.length ? own : g.school, (p) => `${p[0]}, ${p[1]}`),
  };
};
