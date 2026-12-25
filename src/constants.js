export const SCHOOLS = ['MU', 'VUT', 'MENDELU', 'VETUNI', 'JAMU', 'UNOB'];
export const NO_SCHOOL = 'Jiná nebo nestuduji';

// Orientační přiřazení škol ke čtvrtím podle adres fakult (portal.studyin.cz, 2026-12).
export const NEAR = {
  'Střed': ['MU', 'JAMU', 'VUT'],
  'Staré Brno': ['MU', 'VUT'],
  'Veveří': ['MU', 'VUT', 'UNOB'],
  'Ponava': ['MU', 'VUT', 'VETUNI'],
  'Královo Pole': ['VUT', 'VETUNI', 'MU'],
  'Žabovřesky': ['VUT', 'VETUNI', 'MU'],
  'Černá Pole': ['MENDELU', 'MU'],
  'Husovice': ['MENDELU'],
  'Lesná': ['MENDELU'],
  'Bohunice': ['MU'],
  'Starý Lískovec': ['MU'],
  'Nový Lískovec': ['MU'],
  'Bystrc': [],
  'Židenice': [],
  'Líšeň': [],
};
export const AREAS = Object.keys(NEAR);

// [název, váha ve shodě, tři možnosti]
export const HABITS = [
  ['Úklid', 25, ['Nepořádek neřeším', 'Úklid jednou týdně', 'Pořádek každý den']],
  ['Režim', 20, ['Vstávám brzy', 'Jak kdy', 'Ponocuji']],
  ['Návštěvy', 20, ['Raději bez návštěv', 'Občas', 'Často']],
  ['Kouření', 20, ['Nekuřácky', 'Jen na balkoně', 'Kouření nevadí']],
  ['Zvířata', 15, ['Bez zvířat', 'Zvíře nevadí', 'Se zvířetem']],
];
// Otázky v úvodu, ve stejném pořadí jako HABITS.
export const QUESTIONS = ['Jak to máš s úklidem?', 'Jaký máš režim?', 'Jak často chceš návštěvy?', 'Co kouření v bytě?', 'A co zvířata?'];
export const DEFAULT_HAB = [1, 1, 1, 0, 1];

export const REASONS = [['podvod', 'Vypadá to na podvod'], ['nevhodne', 'Nevhodný obsah'], ['neaktualni', 'Už neplatí']];

// Z odkazu, @jména nebo holého jména udělá jméno účtu. '' = prázdné, null = nejde poznat.
export const socialName = (net, text) => {
  let t = text.trim();
  if (!t) return '';
  const site = net === 'instagram' ? /^(https?:\/\/)?(www\.|m\.)?instagram\.com\//i : /^(https?:\/\/)?([a-z-]+\.)?(facebook|fb)\.com\//i;
  const isLink = site.test(t);
  t = t.replace(site, '').replace(/^@/, '');
  if (net === 'facebook' && isLink) {
    t = t.match(/^profile\.php\?(?:.*&)?id=(\d+)/)?.[1] ?? t.match(/^people\/[^/]+\/(\d+)/)?.[1] ?? t;
  }
  if (isLink) t = t.replace(/[?#].*$/, '').replace(/\/+$/, '');
  const valid = net === 'instagram' ? /^[A-Za-z0-9._]{1,30}$/ : /^(share\/)?[A-Za-z0-9.]{3,60}$/;
  return valid.test(t) ? t : null;
};
export const socialLink = (net, name) => (net === 'instagram' ? 'https://www.instagram.com/' : 'https://www.facebook.com/') + name;

// Shoda dvou lidí v procentech.
export const fit = (a, b) =>
  Math.round(100 - HABITS.reduce((sum, h, i) => sum + (h[1] * Math.abs(a[i] - b[i])) / 2, 0));
